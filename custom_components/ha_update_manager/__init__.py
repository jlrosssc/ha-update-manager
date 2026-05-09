"""HA Update Manager custom integration."""
from __future__ import annotations

import logging

from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers.typing import ConfigType
from homeassistant.components.frontend import async_register_built_in_panel
from homeassistant.helpers import entity_registry as er

from .const import DOMAIN, PANEL_TITLE, PANEL_ICON, PANEL_URL

_LOGGER = logging.getLogger(__name__)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up the HA Update Manager integration."""

    # Register the sidebar panel
    hass.components.frontend.async_register_built_in_panel(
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
                "js_url": f"/local/ha_update_manager/ha-update-manager-panel.js",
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

    _LOGGER.info("HA Update Manager loaded successfully")
    return True
