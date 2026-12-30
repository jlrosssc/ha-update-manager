# SPDX-License-Identifier: GPL-3.0-or-later
# HA Update Manager — Copyright (C) HA Update Manager contributors
# This program is free software: you can redistribute it and/or modify it under
# the terms of the GNU General Public License as published by the Free Software
# Foundation, either version 3 of the License, or (at your option) any later version.
# See the LICENSE file in the repository root.
"""HA Update Manager custom integration."""
from __future__ import annotations

import asyncio
import logging
import time

from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import dt as dt_util
from homeassistant.components.frontend import async_register_built_in_panel

from .const import DOMAIN, PANEL_TITLE, PANEL_ICON, PANEL_URL

_LOGGER = logging.getLogger(__name__)

QUEUE_ENTITY = "ha_update_manager.queue"
POLL_SECONDS = 3
STALL_SECONDS = 45 * 60  # no visible change for this long -> move on


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up the HA Update Manager integration."""
    async_register_built_in_panel(
        hass,
        component_name="custom",
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        frontend_url_path=PANEL_URL,
        config={
            "_panel_custom": {
                "name": "ha-update-manager-panel",
                "url_path": PANEL_URL,
                "embed_iframe": False,
                "trust_external": False,
                "js_url": f"/local/ha_update_manager/ha-update-manager-panel.js?v=20261230-retry",
            }
        },
        require_admin=False,
    )

    # Service: fetch_updates — returns list of pending update entities
    async def handle_fetch_updates(call: ServiceCall) -> None:
        states = hass.states.async_all()
        pending = [
            {
                "entity_id": s.entity_id,
                "name": s.attributes.get("friendly_name", s.entity_id),
                "installed_version": s.attributes.get("installed_version")
                    or s.attributes.get("current_version", "?"),
                "latest_version": s.attributes.get("latest_version", "?"),
                "title": s.attributes.get("title", ""),
                "release_notes": s.attributes.get("release_notes", ""),
                "entity_picture": s.attributes.get("entity_picture", ""),
            }
            for s in states
            if s.entity_id.startswith("update.") and s.state == "on"
        ]
        _LOGGER.debug("fetch_updates: found %d pending updates", len(pending))

    hass.services.async_register(DOMAIN, "fetch_updates", handle_fetch_updates)

    # Service: install_updates — installs a list of entity_ids one by one
    async def handle_install_updates(call: ServiceCall) -> None:
        entity_ids = call.data.get("entity_ids", [])
        _LOGGER.info("install_updates: installing %s", entity_ids)
        for entity_id in entity_ids:
            try:
                await hass.services.async_call(
                    "update",
                    "install",
                    {"entity_id": entity_id},
                    blocking=True,
                )
                _LOGGER.info("install_updates: installed %s", entity_id)
            except Exception as exc:
                _LOGGER.error("install_updates: failed %s — %s", entity_id, exc)

    hass.services.async_register(DOMAIN, "install_updates", handle_install_updates)

    # Service: restart_homeassistant
    async def handle_restart(call: ServiceCall) -> None:
        _LOGGER.info("restart_homeassistant: triggering restart")
        await hass.services.async_call(
            "homeassistant", "restart", blocking=False
        )

    hass.services.async_register(DOMAIN, "restart_homeassistant", handle_restart)


    # ------------------------------------------------------------------
    # Server-side install queue. Runs inside Home Assistant, so it keeps
    # going with the browser/app closed. It is intentionally NOT persisted:
    # restarting Home Assistant stops the run.
    # State is published as ha_update_manager.queue (idle/running/paused/finished).
    # ------------------------------------------------------------------
    q = {"state": "idle", "items": [], "log": [], "skip": False,
         "cancel": False, "paused": False, "task": None,
         "passes": 0, "known": set()}
    bg_tasks: set = set()

    def publish() -> None:
        hass.states.async_set(
            QUEUE_ENTITY,
            q["state"],
            {
                "friendly_name": "Update Manager queue",
                "icon": "mdi:update",
                "items": [dict(i) for i in q["items"]],
                "log": list(q["log"][-80:]),
                "pause_requested": bool(q["paused"]),
            },
        )

    def qlog(msg: str, cls: str = "") -> None:
        q["log"].append({"t": dt_util.now().strftime("%H:%M:%S"), "m": msg, "c": cls})
        _LOGGER.info("update queue: %s", msg)

    def spawn(coro, name):
        task = hass.async_create_background_task(coro, name)
        bg_tasks.add(task)
        task.add_done_callback(bg_tasks.discard)
        return task

    def build_item(eid: str):
        st = hass.states.get(eid)
        if st is None or not eid.startswith("update."):
            return None
        a = st.attributes
        low = (eid + " " + str(a.get("title") or "")).lower()
        is_fw = str(a.get("device_class") or "").lower() == "firmware"
        is_core = any(k in low for k in (
            "home_assistant_core", "home_assistant_supervisor",
            "home_assistant_operating_system", "home assistant core",
            "home assistant supervisor", "home assistant operating system"))
        return {
            "entity_id": eid,
            "name": a.get("friendly_name", eid),
            "current": a.get("installed_version") or a.get("current_version") or "?",
            "latest": a.get("latest_version") or "?",
            "picture": a.get("entity_picture") or "",
            "is_firmware": is_fw,
            "is_core": is_core,
            "status": "pending",
            "pct": None,
            "note": "",
        }

    def rank(item: dict) -> int:
        # normal updates, then slow device firmware, then Core/OS (they restart HA)
        return 2 if item.get("is_core") else 1 if item.get("is_firmware") else 0

    async def install_one(item: dict) -> str:
        """Start one install and follow the entity until done/stalled/skipped."""
        eid = item["entity_id"]
        st = hass.states.get(eid)
        start_ver = st.attributes.get("installed_version") if st else None
        result = {"done": False, "exc": None}

        async def call() -> None:
            try:
                await hass.services.async_call(
                    "update", "install", {"entity_id": eid}, blocking=True
                )
                result["done"] = True
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # noqa: BLE001
                result["exc"] = exc

        spawn(call(), f"ha_update_manager install {eid}")
        started = False
        last_sig = None
        last_change = time.monotonic()
        while True:
            await asyncio.sleep(POLL_SECONDS)
            st = hass.states.get(eid)
            if st is not None:
                a = st.attributes
                prog = a.get("in_progress")
                if prog:
                    started = True
                pct = a.get("update_percentage")
                if not isinstance(pct, (int, float)) or isinstance(pct, bool):
                    pct = prog if isinstance(prog, (int, float)) and not isinstance(prog, bool) else None
                note = (
                    f"Transferring firmware… {round(pct)}%" if (prog and pct is not None)
                    else "Updating…" if prog
                    else "Waiting for device to accept the update…"
                )
                if (item.get("pct"), item.get("note")) != (pct, note):
                    item["pct"], item["note"] = pct, note
                    publish()
                sig = (st.state, str(prog), str(a.get("update_percentage")), a.get("installed_version"))
                if sig != last_sig:
                    last_sig, last_change = sig, time.monotonic()
                version_changed = (
                    a.get("installed_version") != start_ver
                    and a.get("installed_version") == a.get("latest_version")
                )
                if result["exc"] and not started and not prog:
                    raise result["exc"]
                if st.state == "off" and (started or version_changed or result["done"]):
                    return "done"
                if result["done"] and not prog:
                    return "done"
            elif result["exc"]:
                raise result["exc"]
            if q["skip"] or q["cancel"]:
                return "skipped"
            if time.monotonic() - last_change > STALL_SECONDS:
                return "timeout"

    async def run_queue() -> None:
        try:
            while True:
                pending = [(rank(i), n, i) for n, i in enumerate(q["items"]) if i["status"] == "pending"]
                if not pending:
                    # One automatic retry for anything that errored or stalled
                    # (sleepy Zigbee devices often miss the first attempt).
                    if not q["cancel"]:
                        failed = [i for i in q["items"]
                                  if i["status"] in ("error", "timeout") and i.get("attempts", 1) < 2]
                        if failed:
                            qlog(f"Retrying {len(failed)} that did not finish: {', '.join(i['name'] for i in failed)} (in 30 s)", "inf")
                            publish()
                            await asyncio.sleep(30)
                            for i in failed:
                                i["status"] = "pending"
                                i["note"] = "Retrying…"
                                i["pct"] = None
                            publish()
                            continue
                    # Before finishing, re-check everything: finishing one update
                    # often reveals the next (dependencies, firmware chains, HACS).
                    # Pull those in now so only ONE restart is needed at the end.
                    if q["cancel"] or q["passes"] >= 3:
                        break
                    q["passes"] += 1
                    qlog(f"Checking for newly available updates (pass {q['passes']}/3)…", "inf")
                    publish()
                    await do_check()
                    await asyncio.sleep(10)
                    have = {i["entity_id"] for i in q["items"]}
                    fresh = [
                        st.entity_id for st in hass.states.async_all("update")
                        if st.state == "on" and not st.attributes.get("in_progress")
                        and st.entity_id not in have and st.entity_id not in q["known"]
                    ]
                    added = []
                    for eid in fresh:
                        b = build_item(eid)
                        if b:
                            q["items"].append(b)
                            added.append(b["name"])
                    if not added:
                        break
                    qlog(f"Found {len(added)} more: {', '.join(added)}", "inf")
                    publish()
                    continue
                item = min(pending, key=lambda t: (t[0], t[1]))[2]
                # pause gate (between devices only)
                while q["paused"] and not q["cancel"]:
                    if q["state"] != "paused":
                        q["state"] = "paused"
                        qlog("Paused — the device in progress keeps going; nothing new will start.", "inf")
                        publish()
                    await asyncio.sleep(1)
                if q["state"] == "paused":
                    q["state"] = "running"
                    qlog("Resumed.", "inf")
                    publish()
                if q["cancel"]:
                    break
                q["skip"] = False
                item["attempts"] = item.get("attempts", 0) + 1
                item["status"] = "updating"
                item["pct"], item["note"] = None, "Waiting for device to accept the update…"
                qlog(f"Installing {item['name']}…", "inf")
                publish()
                try:
                    res = await install_one(item)
                except asyncio.CancelledError:
                    raise
                except Exception as exc:  # noqa: BLE001
                    item["status"] = "error"
                    qlog(f"✗ {item['name']}: {exc}", "err")
                else:
                    if res == "done":
                        item["status"] = "done"
                        item["pct"] = None
                        qlog(f"✓ {item['name']}", "ok")
                    elif res == "timeout":
                        item["status"] = "timeout"
                        qlog(f"⏳ {item['name']}: no progress for {STALL_SECONDS // 60} min — moving on. It may still finish in the background.", "inf")
                    else:
                        item["status"] = "skipped"
                        qlog(f"⏭ {item['name']}: skipped. It may still finish in the background.", "inf")
                publish()
                await asyncio.sleep(1)
            if q["cancel"]:
                for item in q["items"]:
                    if item["status"] == "pending":
                        item["status"] = "skipped"
                qlog("Stopped. Remaining updates were not started.", "inf")
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001
            _LOGGER.exception("update queue crashed")
            qlog(f"Queue error: {exc}", "err")
        finally:
            q["state"] = "finished"
            q["paused"] = False
            qlog("Queue finished.", "ok")
            publish()
            try:
                n_ok = sum(1 for i in q["items"] if i["status"] == "done")
                bad = [i["name"] for i in q["items"] if i["status"] in ("error", "timeout")]
                msg = f"{n_ok} of {len(q['items'])} update(s) installed."
                if bad:
                    msg += " Needs attention: " + ", ".join(bad) + "."
                if bad:
                    msg += " (each was retried once.)"
                msg += " Open Update Manager to review / restart if needed."
                await hass.services.async_call(
                    "persistent_notification", "create",
                    {"title": "Update Manager finished", "message": msg,
                     "notification_id": "ha_update_manager_done"},
                )
            except Exception:  # noqa: BLE001
                pass

    async def handle_start_queue(call: ServiceCall) -> None:
        if q["state"] in ("running", "paused"):
            qlog("A queue is already running; ignoring new request.", "err")
            publish()
            return
        items = [b for b in (build_item(e) for e in call.data.get("entity_ids", [])) if b]
        items.sort(key=rank)
        # everything the user could see as pending right now; the end-of-queue
        # re-check only adds entities that were NOT already visible (so items the
        # user deliberately unticked are never pulled in).
        known = {st.entity_id for st in hass.states.async_all("update") if st.state == "on"}
        q.update(state="running", items=items, log=[], skip=False, cancel=False,
                 paused=False, passes=0, known=known)
        qlog(f"Queue started: {len(items)} update(s). Runs in Home Assistant — you can close the app.", "inf")
        publish()
        q["task"] = spawn(run_queue(), "ha_update_manager queue")

    async def handle_add_to_queue(call: ServiceCall) -> None:
        """Append newly found updates to a running/paused queue (single restart at the end)."""
        if q["state"] not in ("running", "paused"):
            return
        have = {i["entity_id"] for i in q["items"]}
        added = []
        for eid in call.data.get("entity_ids", []):
            if eid in have:
                continue
            b = build_item(eid)
            if b:
                q["items"].append(b)
                added.append(b["name"])
        if added:
            qlog(f"Added to queue: {', '.join(added)}", "inf")
            publish()

    async def do_check() -> None:
        """Ask every update entity to re-check for a new version now."""
        ids = [
            s.entity_id for s in hass.states.async_all("update")
            if s.state not in ("unavailable",) and not s.attributes.get("in_progress")
        ]
        if not ids:
            return
        try:
            await asyncio.wait_for(
                hass.services.async_call(
                    "homeassistant", "update_entity", {"entity_id": ids}, blocking=True
                ),
                timeout=120,
            )
        except asyncio.TimeoutError:
            _LOGGER.warning("check_updates: some entities did not answer within 120 s")
        except Exception as exc:  # noqa: BLE001
            _LOGGER.warning("check_updates: %s", exc)

    async def handle_check_updates(call: ServiceCall) -> None:
        await do_check()

    async def handle_skip_current(call: ServiceCall) -> None:
        q["skip"] = True

    async def handle_pause_queue(call: ServiceCall) -> None:
        if q["state"] == "running":
            q["paused"] = True
            publish()

    async def handle_resume_queue(call: ServiceCall) -> None:
        q["paused"] = False
        publish()

    async def handle_cancel_queue(call: ServiceCall) -> None:
        if q["state"] in ("running", "paused"):
            q["cancel"] = True
            q["paused"] = False

    async def handle_ack_queue(call: ServiceCall) -> None:
        if q["state"] == "finished":
            q.update(state="idle", items=[], log=[])
            publish()

    for name, fn in (
        ("start_queue", handle_start_queue),
        ("skip_current", handle_skip_current),
        ("add_to_queue", handle_add_to_queue),
        ("check_updates", handle_check_updates),
        ("pause_queue", handle_pause_queue),
        ("resume_queue", handle_resume_queue),
        ("cancel_queue", handle_cancel_queue),
        ("ack_queue", handle_ack_queue),
    ):
        hass.services.async_register(DOMAIN, name, fn)

    _LOGGER.info("HA Update Manager loaded successfully")
    return True
