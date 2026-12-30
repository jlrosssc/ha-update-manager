// SPDX-License-Identifier: GPL-3.0-or-later
// HA Update Manager — Copyright (C) HA Update Manager contributors
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU General Public License as published by the Free Software
// Foundation, either version 3 of the License, or (at your option) any later version.
// See the LICENSE file in the repository root.
/**
 * HA Update Manager Panel
 * A native Home Assistant sidebar panel for managing integration updates.
 * Uses HA's WebSocket connection directly — no token or URL needed.
 */

const tpl = document.createElement("template");
tpl.innerHTML = `
<style>
  :host {
    display: block;
    height: 100%;
    background: var(--primary-background-color);
    font-family: var(--paper-font-body1_-_font-family, sans-serif);
    color: var(--primary-text-color);
  }
  .header {
    background: var(--app-header-background-color, var(--primary-color));
    color: var(--app-header-text-color, #fff);
    padding: 16px 24px;
    padding-top: max(16px, env(safe-area-inset-top));
    display: flex;
    align-items: center;
    gap: 12px;
    box-shadow: 0 2px 4px rgba(0,0,0,0.15);
    position: sticky;
    top: 0;
    z-index: 5;
  }
  .menu-btn {
    display: none;
    align-items: center;
    justify-content: center;
    width: 40px; height: 40px;
    margin: -8px 0 -8px -12px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: inherit;
    cursor: pointer;
    flex-shrink: 0;
    --mdc-icon-size: 24px;
  }
  .menu-btn:active { background: rgba(255,255,255,0.2); }
  .menu-btn.show { display: inline-flex; }
  @media (max-width: 600px) {
    .header { padding-left: 16px; padding-right: 16px; }
    .content { padding: 14px; }
    .stats-row { grid-template-columns: repeat(2, 1fr); }
    .update-item { padding: 10px 12px; gap: 10px; }
  }
  .header h1 {
    font-size: 20px;
    font-weight: 400;
    margin: 0;
    flex: 1;
  }
  .header-badge {
    background: rgba(255,255,255,0.25);
    border-radius: 12px;
    padding: 2px 10px;
    font-size: 12px;
    font-weight: 500;
  }
  .content {
    padding: 24px;
    max-width: 860px;
    margin: 0 auto;
  }
  .mode-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 20px;
    flex-wrap: wrap;
  }
  .mode-label {
    font-size: 13px;
    color: var(--secondary-text-color);
    font-weight: 500;
  }
  .mode-btn {
    padding: 6px 16px;
    border-radius: 20px;
    border: 1px solid var(--divider-color);
    background: transparent;
    color: var(--secondary-text-color);
    cursor: pointer;
    font-size: 13px;
    font-weight: 500;
    transition: all 0.15s;
  }
  .mode-btn.active {
    background: var(--primary-color);
    color: #fff;
    border-color: var(--primary-color);
  }
  .toolbar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 16px;
    flex-wrap: wrap;
  }
  .toolbar-left { display: flex; gap: 6px; flex: 1; }
  .text-btn {
    padding: 6px 14px;
    border-radius: 6px;
    border: 1px solid var(--divider-color);
    background: transparent;
    color: var(--secondary-text-color);
    cursor: pointer;
    font-size: 13px;
  }
  .text-btn:hover { background: var(--secondary-background-color); }
  .primary-btn {
    padding: 8px 20px;
    border-radius: 6px;
    border: none;
    background: var(--primary-color);
    color: #fff;
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .primary-btn:disabled { opacity: 0.4; cursor: default; }
  .primary-btn:hover:not(:disabled) { opacity: 0.88; }
  .stats-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin-bottom: 20px;
  }
  .stat-card {
    background: var(--card-background-color, var(--secondary-background-color));
    border-radius: 10px;
    padding: 12px 14px;
    text-align: center;
    border: 1px solid var(--divider-color);
  }
  .stat-n { font-size: 24px; font-weight: 500; }
  .stat-l { font-size: 12px; color: var(--secondary-text-color); margin-top: 2px; }
  .progress-wrap {
    height: 4px;
    background: var(--divider-color);
    border-radius: 2px;
    margin-bottom: 16px;
    overflow: hidden;
    display: none;
  }
  .progress-fill {
    height: 100%;
    background: var(--primary-color);
    border-radius: 2px;
    transition: width 0.4s ease;
    width: 0%;
  }
  .update-list {
    border: 1px solid var(--divider-color);
    border-radius: 10px;
    overflow: hidden;
    background: var(--card-background-color, #fff);
  }
  .update-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--divider-color);
    transition: background 0.2s;
  }
  .update-item:last-child { border-bottom: none; }
  .update-item.active-row { background: rgba(var(--rgb-primary-color, 33,150,243), 0.07); }
  .update-item.dimmed { opacity: 0.4; }
  .update-item input[type=checkbox] {
    width: 16px; height: 16px;
    cursor: pointer;
    accent-color: var(--primary-color);
    flex-shrink: 0;
  }
  .item-icon {
    width: 36px; height: 36px;
    border-radius: 8px;
    background: var(--secondary-background-color);
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
    overflow: hidden;
  }
  .item-icon img { width: 28px; height: 28px; border-radius: 4px; }
  .item-icon ha-icon { --mdi-icon-size: 22px; color: var(--secondary-text-color); }
  .item-info { flex: 1; min-width: 0; }
  .item-name {
    font-size: 14px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .item-ver { font-size: 12px; color: var(--secondary-text-color); margin-top: 2px; }
  .badge {
    font-size: 11px;
    padding: 3px 10px;
    border-radius: 20px;
    font-weight: 500;
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .b-hacs { background: #fff3e0; color: #e65100; }
  .b-core { background: #e3f2fd; color: #0d47a1; }
  .b-skip { background: var(--secondary-background-color); color: var(--secondary-text-color); border: 1px solid var(--divider-color); }
  .b-done { background: #e8f5e9; color: #1b5e20; }
  .b-err  { background: #ffebee; color: #b71c1c; }
  .b-upd  { background: #e3f2fd; color: #0d47a1; }
  .b-fw   { background: #ede7f6; color: #4527a0; }
  .b-wait { background: #fff8e1; color: #8d6e00; }
  .skip-now {
    margin-left: 6px;
    padding: 2px 8px;
    border-radius: 10px;
    border: 1px solid var(--divider-color);
    background: transparent;
    color: var(--secondary-text-color);
    font-size: 11px;
    cursor: pointer;
  }
  .status-card {
    display: none;
    margin-bottom: 16px;
    padding: 14px 16px;
    border-radius: 10px;
    border: 1px solid var(--primary-color);
    background: rgba(var(--rgb-primary-color, 33,150,243), 0.08);
  }
  .status-card.show { display: block; }
  .status-card.paused { border-color: var(--warning-color, #ff9800); background: rgba(255,152,0,0.10); }
  .status-card.fin { border-color: #2e7d32; background: rgba(46,125,50,0.08); }
  .st-title { font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
  .st-sub { font-size: 12px; color: var(--secondary-text-color); margin-top: 4px; line-height: 1.5; }
  .st-bar { height: 8px; background: var(--divider-color); border-radius: 4px; margin-top: 10px; overflow: hidden; }
  .st-bar > div { height: 100%; background: var(--primary-color); transition: width .5s; }
  .item-sub { font-size: 11px; color: var(--secondary-text-color); margin-top: 2px; }
  .row-bar { height: 3px; background: var(--divider-color); border-radius: 2px; margin-top: 5px; overflow: hidden; }
  .row-bar > div { height: 100%; background: var(--primary-color); transition: width .5s; }
  .spinner {
    display: inline-block;
    width: 10px; height: 10px;
    border: 1.5px solid currentColor;
    border-top-color: transparent;
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  .prompt-bar {
    margin-top: 16px;
    padding: 14px 18px;
    border-radius: 10px;
    background: var(--warning-color, #ff9800);
    color: #fff;
    display: none;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .prompt-bar.show { display: flex; }
  .prompt-msg { flex: 1; font-size: 14px; font-weight: 500; }
  .prompt-actions { display: flex; gap: 8px; }
  .prompt-btn {
    padding: 7px 18px;
    border-radius: 6px;
    border: 1px solid rgba(255,255,255,0.6);
    background: rgba(255,255,255,0.2);
    color: #fff;
    cursor: pointer;
    font-size: 13px;
    font-weight: 500;
  }
  .prompt-btn:hover { background: rgba(255,255,255,0.35); }
  .prompt-btn.confirm { background: #fff; color: var(--primary-color); border-color: #fff; }
  .log-wrap {
    margin-top: 16px;
    background: var(--secondary-background-color);
    border-radius: 10px;
    padding: 12px 14px;
    font-size: 11px;
    font-family: monospace;
    color: var(--secondary-text-color);
    max-height: 160px;
    overflow-y: auto;
    display: none;
    border: 1px solid var(--divider-color);
  }
  .ll { margin-bottom: 3px; line-height: 1.5; }
  .ll.ok  { color: #2e7d32; }
  .ll.err { color: #c62828; }
  .ll.inf { color: var(--primary-color); }
  .empty-state {
    text-align: center;
    padding: 60px 24px;
    color: var(--secondary-text-color);
  }
  .empty-state ha-icon {
    --mdi-icon-size: 48px;
    display: block;
    margin: 0 auto 16px;
    color: var(--secondary-text-color);
  }
  .empty-state p { font-size: 15px; margin: 0; }
  .loading { text-align: center; padding: 60px 24px; color: var(--secondary-text-color); }
  .refresh-btn {
    padding: 6px 14px;
    border-radius: 6px;
    border: 1px solid var(--divider-color);
    background: transparent;
    color: var(--secondary-text-color);
    cursor: pointer;
    font-size: 13px;
  }
  .refresh-btn:hover { background: var(--secondary-background-color); }
</style>

<div class="header">
  <button class="menu-btn" id="menu-btn" aria-label="Open sidebar menu"
    onclick="this.getRootNode().host._toggleMenu()">
    <ha-icon icon="mdi:menu"></ha-icon>
  </button>
  <ha-icon icon="mdi:update"></ha-icon>
  <h1>Update Manager</h1>
  <span class="header-badge" id="hdr-badge" style="display:none"></span>
  <button class="refresh-btn" id="refresh-btn" onclick="this.getRootNode().host.refreshAll()">Check for updates</button>
</div>

<div class="content">
  <div class="mode-row" id="mode-row" style="display:none">
    <span class="mode-label">Mode:</span>
    <button class="mode-btn active" id="mode-auto" onclick="this.getRootNode().host.setMode('auto')">
      Fully automated
    </button>
    <button class="mode-btn" id="mode-step" onclick="this.getRootNode().host.setMode('step')">
      Step-through
    </button>
  </div>

  <div class="status-card" id="status-card"></div>

  <div class="stats-row" id="stats-row" style="display:none">
    <div class="stat-card">
      <div class="stat-n" id="s-sel">0</div>
      <div class="stat-l">selected</div>
    </div>
    <div class="stat-card">
      <div class="stat-n" id="s-done" style="color:#2e7d32">0</div>
      <div class="stat-l">updated</div>
    </div>
    <div class="stat-card">
      <div class="stat-n" id="s-skip" style="color:var(--secondary-text-color)">0</div>
      <div class="stat-l">skipped</div>
    </div>
    <div class="stat-card">
      <div class="stat-n" id="s-err" style="color:#c62828">0</div>
      <div class="stat-l">errors</div>
    </div>
  </div>

  <div class="progress-wrap" id="prog-wrap">
    <div class="progress-fill" id="prog-fill"></div>
  </div>

  <div class="toolbar" id="toolbar" style="display:none">
    <div class="toolbar-left">
      <button class="text-btn" onclick="this.getRootNode().host.selAll()">Select all</button>
      <button class="text-btn" onclick="this.getRootNode().host.selNone()">Select none</button>
    </div>
    <button class="text-btn" id="pause-btn" style="display:none" onclick="this.getRootNode().host.togglePause()">Pause</button>
    <button class="text-btn" id="retry-btn" style="display:none" onclick="this.getRootNode().host.retryFailed()">Retry failed</button>
    <button class="text-btn" id="stop-btn" style="display:none;color:#c62828" onclick="this.getRootNode().host.stopQueue()">Stop</button>
    <button class="primary-btn" id="run-btn" onclick="this.getRootNode().host.startRun()">
      <span id="run-icon">&#9660;</span>
      <span id="run-label">Install selected</span>
    </button>
  </div>

  <div id="main-area">
    <div class="loading">
      <div class="spinner" style="width:24px;height:24px;border-width:2px;margin:0 auto 12px"></div>
      Loading updates…
    </div>
  </div>

  <div class="prompt-bar" id="prompt-bar">
    <div class="prompt-msg" id="prompt-msg"></div>
    <div class="prompt-actions" id="prompt-actions"></div>
  </div>

  <div class="log-wrap" id="log-wrap"></div>
</div>
`;

class HaUpdateManagerPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.appendChild(tpl.content.cloneNode(true));
    this._updates = [];
    this._mode = "auto";
    this._running = false;
    this._hass = null;
    this._stepResolve = null;
  }

  set narrow(v) {
    this._narrow = !!v;
    this._updateMenuBtn();
  }

  set panel(_v) {}
  set route(_v) {}

  _updateMenuBtn() {
    const b = this.shadowRoot && this.shadowRoot.getElementById("menu-btn");
    if (!b) return;
    const hidden = this._hass && this._hass.dockedSidebar === "always_hidden";
    b.classList.toggle("show", !!(this._narrow || hidden));
  }

  _toggleMenu() {
    this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true }));
  }

  set hass(hass) {
    this._hass = hass;
    this._updateMenuBtn();
    if (!this._loaded) {
      this._loaded = true;
      this.loadUpdates();
    }
    this._syncQueue();
    if (this._loaded && !this._following && !this._running && this._updates.some((u) => u.busy)) {
      const now = Date.now();
      if (!this._lastLive || now - this._lastLive > 5000) {
        this._lastLive = now;
        this.loadUpdates(true);
      }
    }
    if (!this._autoChecked && this._loaded) {
      // Like refreshing an app store: once per open, ask every entity to re-check.
      this._autoChecked = true;
      setTimeout(() => this.refreshAll(), 1500);
    }
  }

  setMode(m) {
    this._mode = m;
    this.shadowRoot.getElementById("mode-auto").classList.toggle("active", m === "auto");
    this.shadowRoot.getElementById("mode-step").classList.toggle("active", m === "step");
    this.shadowRoot.getElementById("run-label").textContent =
      m === "auto" ? "Install selected" : "Start step-through";
  }

  /**
   * Ask every update entity to re-check for a new version, then reload the
   * list. If a background queue is running, newly found updates are appended
   * to it so everything finishes in one run with a single restart prompt.
   */
  async refreshAll() {
    if (!this._hass) return;
    const btn = this.shadowRoot.getElementById("refresh-btn");
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = "Checking…";
    try {
      if (this._hass.services && this._hass.services.ha_update_manager && this._hass.services.ha_update_manager.check_updates) {
        await this._hass.callService("ha_update_manager", "check_updates", {});
      }
      await this._delay(2500);
      const q = this._hass.states["ha_update_manager.queue"];
      if (q && (q.state === "running" || q.state === "paused")) {
        const inQ = new Set((q.attributes.items || []).map((i) => i.entity_id));
        const fresh = Object.values(this._hass.states)
          .filter((s) => s.entity_id.startsWith("update.") && s.state === "on" &&
            !s.attributes.in_progress && !inQ.has(s.entity_id))
          .map((s) => s.entity_id);
        if (fresh.length) {
          await this._hass.callService("ha_update_manager", "add_to_queue", { entity_ids: fresh });
        }
      } else {
        await this.loadUpdates();
      }
    } catch (e) {
      this._log("✗ Check for updates: " + (e.message || e), "err");
    }
    btn.disabled = false;
    btn.textContent = "Check for updates";
  }

  async loadUpdates(silent = false) {
    if (!this._hass) return;
    if (this._following) return;
    const area = this.shadowRoot.getElementById("main-area");
    if (!silent) {
      area.innerHTML = `<div class="loading"><div class="spinner" style="width:24px;height:24px;border-width:2px;margin:0 auto 12px"></div>Loading updates…</div>`;
    }
    const prevChecked = new Map((this._updates || []).map((u) => [u.entity_id, u.checked]));

    const states = Object.values(this._hass.states);
    const pending = states
      .filter((s) => s.entity_id.startsWith("update.") &&
        (s.state === "on" || s.attributes.in_progress))
      .map((s) => this._mk(s))
      // Fast software updates first, slow device-firmware (Zigbee OTA etc.) last.
      .sort((a, b) => (a.is_firmware ? 1 : 0) - (b.is_firmware ? 1 : 0));
    if (silent) pending.forEach((u) => { if (!u.busy && prevChecked.has(u.entity_id)) u.checked = prevChecked.get(u.entity_id); });
    this._applyList(pending);
    this._busyBanner();
  }

  /** Big, always-visible status: what is updating right now and how far along. */
  _renderStatus(state, a) {
    const card = this.shadowRoot.getElementById("status-card");
    const sp = `<span class="spinner" style="width:14px;height:14px;border-width:2px"></span>`;
    let html = "", cls = "";
    if (state === "running" || state === "paused") {
      const items = this._updates;
      const total = items.length;
      const done = items.filter((u) => u.status === "done").length;
      const issues = items.filter((u) => u.status === "error" || u.status === "timeout").length;
      const cur = items.find((u) => u.status === "updating");
      const pct = cur && cur.pct != null ? Math.round(cur.pct) : null;
      const paused = state === "paused";
      cls = paused ? "paused" : "";
      const idx = cur ? items.indexOf(cur) + 1 : done + 1;
      html = `<div class="st-title">${paused ? "&#9208; Paused" : sp + " Updating " + (cur ? cur.name : "…")}${pct != null && !paused ? " — " + pct + "%" : ""}</div>
        <div class="st-sub">${cur ? cur.note || "" : ""}<br>
        Device ${Math.min(idx, total)} of ${total} &middot; ${done} done${issues ? " &middot; " + issues + " need attention" : ""}${a && a.pause_requested && !paused ? " &middot; pausing after this one" : ""}<br>
        Running in Home Assistant — safe to leave this screen or close the app.</div>
        <div class="st-bar"><div style="width:${Math.round(((done + (pct || 0) / 100) / Math.max(1, total)) * 100)}%"></div></div>`;
    } else if (state === "finished") {
      const done = this._updates.filter((u) => u.status === "done").length;
      const bad = this._updates.filter((u) => u.status === "error" || u.status === "timeout").length;
      cls = "fin";
      html = `<div class="st-title">&#10003; Finished — ${done} installed${bad ? ", " + bad + " need attention" : ""}</div>`;
    } else if (state === "busy") {
      const busy = this._updates.filter((u) => u.busy);
      html = busy.map((u) => `<div class="st-title">${sp} ${u.name}${u.pct != null ? " — " + Math.round(u.pct) + "%" : ""}</div>`).join("") +
        `<div class="st-sub">Update in progress in Home Assistant — safe to leave this screen.</div>`;
    }
    card.className = "status-card" + (html ? " show " : " ") + cls;
    card.innerHTML = html;
  }

  /** Banner for updates already running in Home Assistant outside this panel's queue. */
  _busyBanner() {
    if (this._following || this._running) return;
    const busy = this._updates.filter((u) => u.busy);
    this._renderStatus(busy.length ? "busy" : "idle", null);
    if (busy.length) {
      const parts = busy.map((u) => u.name + (u.pct != null ? " " + Math.round(u.pct) + "%" : ""));
      this._showPromptMsg(`${busy.length} update(s) already running in Home Assistant — you can leave this screen: ${parts.join(", ")}`);
      this._busyMsg = true;
    } else if (this._busyMsg) {
      this._busyMsg = false;
      this._hidePrompt();
    }
  }

  _mk(s) {
    return ({
        entity_id: s.entity_id,
        name: s.attributes.friendly_name || s.entity_id,
        current:
          s.attributes.installed_version ||
          s.attributes.current_version ||
          "?",
        latest: s.attributes.latest_version || "?",
        entity_picture: s.attributes.entity_picture || "",
        is_hacs: this._stateLooksHacs(s),
        is_core_update: this._stateLooksCoreManaged(s),
        restart_required: this._stateNeedsRestart(s),
        restart_not_required: this._stateSkipsRestart(s),
        is_firmware: this._isFirmware(s),
        busy: !!s.attributes.in_progress,
        pct: typeof s.attributes.update_percentage === "number" ? s.attributes.update_percentage : null,
        note: s.attributes.in_progress ? "Transferring in Home Assistant…" : "",
        checked: !s.attributes.in_progress,
        status: "pending",
    });
  }

  _applyList(pending) {
    this._updates = pending;

    const badge = this.shadowRoot.getElementById("hdr-badge");
    if (pending.length) {
      badge.textContent = pending.length + " available";
      badge.style.display = "";
    } else {
      badge.style.display = "none";
    }

    this.shadowRoot.getElementById("mode-row").style.display = pending.length ? "flex" : "none";
    this.shadowRoot.getElementById("stats-row").style.display = pending.length ? "grid" : "none";
    this.shadowRoot.getElementById("toolbar").style.display = pending.length ? "flex" : "none";

    this._render();
    this._updateStats();
  }

  _render() {
    const area = this.shadowRoot.getElementById("main-area");
    const runBtn = this.shadowRoot.getElementById("run-btn");
    const checked = this._updates.filter((u) => u.checked && u.status === "pending").length;
    if (runBtn) runBtn.disabled = checked === 0 || this._running;

    if (!this._updates.length) {
      area.innerHTML = `
        <div class="empty-state">
          <ha-icon icon="mdi:check-circle-outline"></ha-icon>
          <p>All integrations are up to date.</p>
        </div>`;
      return;
    }

    area.innerHTML = `<div class="update-list">${this._updates
      .map((u, i) => this._itemHtml(u, i))
      .join("")}</div>`;
  }

  _itemHtml(u, i) {
    const dimmed =
      (!u.checked && u.status === "pending") || u.status === "skipped"
        ? " dimmed"
        : "";
    const active = u.status === "updating" ? " active-row" : "";
    const icon = u.entity_picture
      ? `<img src="${u.entity_picture}" alt="" />`
      : `<ha-icon icon="mdi:package-variant"></ha-icon>`;
    const disabled =
      u.status !== "pending" || this._running || u.busy ? "disabled" : "";
    const chk = u.checked ? "checked" : "";
    return `
      <div class="update-item${dimmed}${active}" id="row-${i}">
        <input type="checkbox" ${chk} ${disabled}
          onchange="this.getRootNode().host.toggle(${i})"
          aria-label="Update ${u.name}" />
        <div class="item-icon">${icon}</div>
        <div class="item-info">
          <div class="item-name">${u.name}</div>
          <div class="item-ver">${u.current} &rarr; <strong>${u.latest}</strong></div>
          ${(u.status === "updating" || u.busy) && u.is_firmware ? `<div class="item-sub">${u.note || "Waiting for device…"}</div><div class="row-bar"><div style="width:${u.pct || 0}%"></div></div>` : ""}
        </div>
        ${this._badge(u)}
      </div>`;
  }

  _badge(u) {
    if (u.status === "updating") {
      const pct = u.pct != null ? ` ${Math.round(u.pct)}%` : "";
      const skip = u.is_firmware
        ? `<button class="skip-now" onclick="this.getRootNode().host.skipCurrent(${this._updates.indexOf(u)})">Skip</button>`
        : "";
      return `<span class="badge b-upd"><span class="spinner"></span> Updating${pct}</span>${skip}`;
    }
    if (u.status === "timeout")
      return `<span class="badge b-wait">&#9203; Still running</span>`;
    if (this._following && u.status === "pending")
      return `<span class="badge b-wait">Queued</span>`;
    if (u.busy && u.status === "pending")
      return `<span class="badge b-upd"><span class="spinner"></span> In progress${u.pct != null ? " " + Math.round(u.pct) + "%" : ""}</span>`;
    if (u.status === "done")
      return `<span class="badge b-done">&#10003; Done</span>`;
    if (u.status === "error")
      return `<span class="badge b-err">&#10007; Error</span>`;
    if (!u.checked || u.status === "skipped")
      return `<span class="badge b-skip">Skip</span>`;
    if (u.is_firmware)
      return `<span class="badge b-fw">Firmware</span>`;
    if (u.restart_required || !u.restart_not_required)
      return `<span class="badge b-hacs">Restart</span>`;
    return u.is_hacs
      ? `<span class="badge b-hacs">HACS</span>`
      : `<span class="badge b-core">Core</span>`;
  }

  toggle(i) {
    this._updates[i].checked = !this._updates[i].checked;
    this._render();
    this._updateStats();
  }

  selAll() {
    this._updates.forEach((u) => { if (u.status === "pending") u.checked = true; });
    this._render();
    this._updateStats();
  }

  selNone() {
    this._updates.forEach((u) => { if (u.status === "pending") u.checked = false; });
    this._render();
    this._updateStats();
  }

  _updateStats() {
    const sel = this._updates.filter((u) => u.checked && u.status === "pending").length;
    const done = this._updates.filter((u) => u.status === "done").length;
    const skip = this._updates.filter((u) => !u.checked || u.status === "skipped").length;
    const err = this._updates.filter((u) => u.status === "error").length;
    this.shadowRoot.getElementById("s-sel").textContent = sel;
    this.shadowRoot.getElementById("s-done").textContent = done;
    this.shadowRoot.getElementById("s-skip").textContent = skip;
    this.shadowRoot.getElementById("s-err").textContent = err;
  }

  _setProgress(n, total) {
    const wrap = this.shadowRoot.getElementById("prog-wrap");
    const fill = this.shadowRoot.getElementById("prog-fill");
    wrap.style.display = "block";
    fill.style.width = Math.round((n / total) * 100) + "%";
  }

  _hasQueueSvc() {
    return !!(this._hass && this._hass.services && this._hass.services.ha_update_manager &&
      this._hass.services.ha_update_manager.start_queue);
  }

  async _startServerQueue() {
    const toRun = this._updates.filter((u) => u.checked && u.status === "pending" && !u.busy);
    if (!toRun.length) return;
    try {
      await this._hass.callService("ha_update_manager", "start_queue", {
        entity_ids: toRun.map((u) => u.entity_id),
      });
    } catch (e) {
      this._log("✗ Could not start background queue: " + (e.message || e), "err");
    }
  }

  async _svc(name) {
    try { await this._hass.callService("ha_update_manager", name, {}); }
    catch (e) { this._log("✗ " + name + ": " + (e.message || e), "err"); }
  }

  togglePause() {
    const st = this._hass.states["ha_update_manager.queue"];
    if (!st) return;
    const paused = st.state === "paused" || st.attributes.pause_requested;
    this._svc(paused ? "resume_queue" : "pause_queue");
  }

  async retryFailed() {
    const ids = this._updates.filter((u) => u.status === "error" || u.status === "timeout").map((u) => u.entity_id);
    if (!ids.length) return;
    try { await this._hass.callService("ha_update_manager", "start_queue", { entity_ids: ids }); }
    catch (e) { this._log("✗ Retry: " + (e.message || e), "err"); }
  }

  stopQueue() { this._svc("cancel_queue"); }

  _setFollowUi(on) {
    const $ = (id) => this.shadowRoot.getElementById(id);
    $("mode-row").style.display = on ? "none" : (this._updates.length ? "flex" : "none");
    $("stop-btn").style.display = on ? "" : "none";
    $("pause-btn").style.display = on ? "" : "none";
    if (!on) $("retry-btn").style.display = "none";
  }

  /** Mirror the server-side queue (ha_update_manager.queue) into the panel. */
  _syncQueue() {
    const st = this._hass && this._hass.states["ha_update_manager.queue"];
    if (st === this._lastQ) return;
    this._lastQ = st;
    const state = st ? st.state : "idle";
    if (!st || state === "idle") {
      if (this._following) {
        this._following = false;
        this._running = false;
        this._setFollowUi(false);
        this._renderStatus("idle", null);
        const rb = this.shadowRoot.getElementById("run-btn");
        rb.innerHTML = `&#9660; <span id="run-label">Install selected</span>`;
        this.loadUpdates();
      }
      return;
    }
    const a = st.attributes;
    this._following = true;
    this._running = state === "running" || state === "paused";
    const list = (a.items || []).map((it) => {
      const s = this._hass.states[it.entity_id];
      const base = s ? this._mk(s) : { entity_id: it.entity_id, is_hacs: false, is_core_update: false, restart_required: false, restart_not_required: false };
      return Object.assign(base, {
        name: it.name, current: it.current, latest: it.latest,
        entity_picture: it.picture || base.entity_picture || "",
        is_firmware: it.is_firmware, status: it.status,
        pct: it.pct, note: it.note, checked: true, busy: false,
      });
    });
    this._applyList(list);
    this._setFollowUi(true);
    this._renderStatus(state, a);

    const done = list.filter((u) => u.status === "done").length;
    const fin = list.filter((u) => u.status !== "pending" && u.status !== "updating").length;
    this._setProgress(fin, Math.max(1, list.length));
    const wrap = this.shadowRoot.getElementById("log-wrap");
    wrap.style.display = "block";
    wrap.innerHTML = "";
    (a.log || []).forEach((l) => {
      const d = document.createElement("div");
      d.className = "ll" + (l.c ? " " + l.c : "");
      d.textContent = "[" + l.t + "] " + l.m;
      wrap.appendChild(d);
    });
    wrap.scrollTop = wrap.scrollHeight;

    const rb = this.shadowRoot.getElementById("run-btn");
    const pb = this.shadowRoot.getElementById("pause-btn");
    const sb = this.shadowRoot.getElementById("stop-btn");
    if (state === "running" || state === "paused") {
      const paused = state === "paused";
      rb.disabled = true;
      rb.innerHTML = paused
        ? "Paused"
        : `<span class="spinner" style="width:12px;height:12px;border-width:2px"></span> Running in Home Assistant…`;
      pb.textContent = paused || a.pause_requested ? "Resume" : "Pause";
      if (a.pause_requested && !paused) pb.textContent = "Resume (pausing after current)";
      sb.disabled = false;
      this.shadowRoot.getElementById("retry-btn").style.display = "none";
      this._showPromptMsg(paused
        ? "Paused. The device in progress keeps going; nothing new starts until you press Resume. Closing the app is fine."
        : "Running in Home Assistant — you can close this app. Restarting Home Assistant stops the queue.");
    } else if (state === "finished" && !this._posting) {
      this._hidePrompt();
      rb.disabled = true;
      rb.innerHTML = "Finished";
      pb.style.display = "none";
      sb.style.display = "none";
      const nbad = list.filter((u) => u.status === "error" || u.status === "timeout").length;
      const rtb = this.shadowRoot.getElementById("retry-btn");
      rtb.style.display = nbad ? "" : "none";
      rtb.textContent = "Retry failed (" + nbad + ")";
      this._posting = true;
      this._postQueue(done)
        .catch(() => {})
        .finally(async () => {
          try { await this._hass.callService("ha_update_manager", "ack_queue", {}); } catch (e) { /* HA may be restarting */ }
          this._posting = false;
        });
    }
  }

  async _postQueue(doneCount) {
    if (!doneCount) {
      this._showPromptMsg("Queue finished. Nothing was installed.");
      return;
    }
    const info = await this._checkRestartRequired();
    if (info.required) {
      const go = await this._stepPrompt(`${doneCount} update(s) installed. ${info.message}`, "Restart now", "Not now");
      if (go) {
        await this._restart();
        this._showPromptMsg("Home Assistant is restarting. It will be back in ~30 seconds.");
      } else {
        this._showPromptMsg("Updates installed. Restart was skipped; restart Home Assistant when convenient.");
      }
    } else {
      this._showPromptMsg(`All done! ${doneCount} update(s) installed. No restart needed.`);
    }
  }

  async startRun() {
    if (this._running) return;
    if (this._mode === "auto" && this._hasQueueSvc()) return this._startServerQueue();
    this._running = true;

    const toRun = this._updates.filter((u) => u.checked && u.status === "pending");
    const toSkip = this._updates.filter((u) => !u.checked && u.status === "pending");
    toSkip.forEach((u) => (u.status = "skipped"));

    const runBtn = this.shadowRoot.getElementById("run-btn");
    runBtn.disabled = true;
    runBtn.innerHTML = `<span class="spinner" style="width:12px;height:12px;border-width:2px"></span> Running…`;

    this._showLog();
    if (toSkip.length)
      this._log("Skipping: " + toSkip.map((u) => u.name).join(", "), "inf");

    let doneCount = 0, errCount = 0;

    for (let i = 0; i < toRun.length; i++) {
      const u = toRun[i];

      if (this._mode === "step" && i > 0) {
        const proceed = await this._stepPrompt(
          `✓ ${toRun[i - 1].name} updated. Proceed to ${u.name}?`,
          "Next",
          "Skip remaining"
        );
        if (!proceed) break;
      }

      u.status = "updating";
      this._render();
      this._updateStats();
      this._log("Installing " + u.name + "…", "inf");
      this._setProgress(i, toRun.length);

      try {
        const res = await this._installAndWatch(u);
        if (res === "timeout") {
          u.status = "timeout";
          this._log("⏳ " + u.name + ": no progress for " + this._stallMin + " min — moving on. The device may still finish in the background; press Refresh later.", "inf");
        } else if (res === "skipped") {
          u.status = "timeout";
          this._log("⏭ " + u.name + ": skipped. The device may still finish in the background.", "inf");
        } else {
          u.status = "done";
          doneCount++;
          this._log("✓ " + u.name, "ok");
        }
      } catch (e) {
        u.status = "error";
        errCount++;
        this._log("✗ " + u.name + ": " + (e.message || e), "err");
      }

      this._render();
      this._updateStats();
      this._setProgress(i + 1, toRun.length);
      await this._delay(800);
    }

    this._hidePrompt();
    this._running = false;
    runBtn.innerHTML = `&#9660; <span id="run-label">Install selected</span>`;
    runBtn.disabled = false;

    if (doneCount > 0) {
      this._log("Checking if restart is required…", "inf");
      await this._delay(2000);
      const restartInfo = await this._checkRestartRequired();
      const needsRestart = restartInfo.required;

      if (this._mode === "step") {
        const msg = `${doneCount} update(s) installed.${needsRestart ? ` ${restartInfo.message}` : " No restart needed."}`;
        const go = await this._stepPrompt(
          msg,
          needsRestart ? "Restart now" : "Done",
          needsRestart ? "Skip restart" : null
        );
        if (needsRestart && go) {
          await this._restart();
        }
      } else {
        if (needsRestart) {
          this._log(restartInfo.message, "inf");
          const go = await this._stepPrompt(
            `${doneCount} update(s) installed. ${restartInfo.message}`,
            "Restart now",
            "Not now"
          );
          if (go) {
            await this._restart();
            this._showPromptMsg("Home Assistant is restarting. It will be back in ~30 seconds.");
          } else {
            this._showPromptMsg("Updates installed. Restart was skipped; restart Home Assistant when convenient.");
          }
        } else {
          this._log("No restart required.", "ok");
          this._showPromptMsg(`All done! ${doneCount} update(s) installed. No restart needed.`);
        }
      }
    }

    this._render();
    this._updateStats();
  }

  // Minutes without any visible change before a firmware install is abandoned.
  get _stallMin() { return 45; }

  skipCurrent(i) {
    const u = this._updates[i];
    if (this._following) { this._svc("skip_current"); return; }
    if (u) u._skip = true;
  }

  /**
   * Start an install WITHOUT holding the websocket call open for the whole
   * transfer (Zigbee/ZHA OTA can take an hour and the call hangs when the
   * socket drops or the phone sleeps). We fire the service, then follow the
   * entity's own state/progress attributes.
   * Resolves "done" | "timeout" | "skipped"; throws on a real service error.
   */
  _installAndWatch(u) {
    return new Promise((resolve, reject) => {
      let finished = false;
      let started = false;
      let callDone = false;
      let lastSig = "";
      let lastChange = Date.now();
      const startVer = (this._hass.states[u.entity_id] || { attributes: {} }).attributes.installed_version;
      const finish = (fn, v) => {
        if (finished) return;
        finished = true;
        clearInterval(timer);
        fn(v);
      };

      this._hass
        .callService("update", "install", { entity_id: u.entity_id })
        .then(() => { callDone = true; })
        .catch((e) => {
          // A dropped socket / timeout is not an install failure; only trust
          // the error if the entity never started.
          const msg = String((e && e.message) || e || "");
          const st = this._hass.states[u.entity_id];
          if (started || (st && st.attributes.in_progress)) {
            this._log("(" + u.name + ": service call ended early — " + msg + " — watching device state)", "inf");
          } else {
            finish(reject, e);
          }
        });

      const timer = setInterval(() => {
        const st = this._hass.states[u.entity_id];
        if (!st) return;
        const a = st.attributes;
        if (a.in_progress) started = true;
        const pct = typeof a.update_percentage === "number" ? a.update_percentage : (a.in_progress && a.in_progress !== true ? Number(a.in_progress) : null);
        if (pct != null && !isNaN(pct)) u.pct = pct;
        u.note = a.in_progress
          ? (pct != null ? "Transferring firmware… " + Math.round(pct) + "%" : "Updating…")
          : "Waiting for device to accept the update…";

        const sig = [st.state, a.in_progress, a.update_percentage, a.installed_version].join("|");
        if (sig !== lastSig) { lastSig = sig; lastChange = Date.now(); }

        const versionChanged = a.installed_version !== startVer && a.installed_version === a.latest_version;
        if (st.state === "off" && (started || versionChanged || callDone)) return finish(resolve, "done");
        if (callDone && !a.in_progress) return finish(resolve, "done");
        if (u._skip) return finish(resolve, "skipped");
        if (Date.now() - lastChange > this._stallMin * 60000) return finish(resolve, "timeout");
        this._render();
      }, 3000);
    });
  }

  async _checkRestartRequired() {
    // Device firmware (Zigbee OTA, routers, cameras…) never needs an HA restart.
    const installed = this._updates.filter((u) => u.status === "done" && !u.is_firmware);
    if (!installed.length) {
      return { required: false, source: "none", message: "No restart needed." };
    }
    if (installed.some((u) => u.restart_required || u.is_hacs || !u.is_core_update)) {
      return { required: true, source: "updates", message: "A Home Assistant restart is required for one or more installed updates." };
    }

    if (installed.some((u) => {
      const state = this._hass.states[u.entity_id];
      if (this._stateNeedsRestart(state)) return true;
      return !(u.restart_not_required || this._stateSkipsRestart(state));
    })) {
      return { required: true, source: "updates", message: "A Home Assistant restart is required for one or more installed updates." };
    }

    await this._delay(3000);
    const repairInfo = await this._repairsNeedRestart();
    if (repairInfo.required) return repairInfo;
    return { required: false, source: "none", message: "No restart needed." };
  }

  _isFirmware(state) {
    return !!(state && state.attributes &&
      String(state.attributes.device_class || "").toLowerCase() === "firmware");
  }

  _stateNeedsRestart(state) {
    if (!state || !state.attributes) return false;
    if (this._isFirmware(state)) return false;
    const attrs = state.attributes;
    const keys = [
      "restart_required",
      "requires_restart",
      "needs_restart",
      "reboot_required",
      "ha_restart_required",
      "homeassistant_restart_required",
    ];
    if (keys.some((key) => this._truthy(attrs[key]))) return true;

    if (this._stateLooksHacs(state)) {
      return true;
    }

    const category = String(attrs.update_category || attrs.category || "").toLowerCase();
    if (category.includes("custom") || category.includes("integration")) return true;

    const releaseUrl = String(attrs.release_url || "").toLowerCase();
    return releaseUrl.includes("github.com") && !this._stateLooksCoreManaged(state);
  }

  _stateSkipsRestart(state) {
    if (!state || !state.attributes) return false;
    const attrs = state.attributes;
    const keys = [
      "restart_not_required",
      "restart_required",
      "requires_restart",
      "needs_restart",
      "reboot_required",
      "ha_restart_required",
      "homeassistant_restart_required",
    ];
    return keys.some((key) => this._falsey(attrs[key]));
  }

  _stateLooksHacs(state) {
    if (!state || !state.attributes) return false;
    if (this._isFirmware(state)) return false;
    const attrs = state.attributes;
    const text = [
      state.entity_id,
      attrs.friendly_name,
      attrs.title,
      attrs.release_url,
      attrs.entity_picture,
      attrs.repository,
      attrs.installed_version,
      attrs.latest_version,
    ].map((value) => String(value || "").toLowerCase()).join(" ");
    return text.includes("hacs") || text.includes("/hacsfiles/") || text.includes("github.com");
  }

  _stateLooksCoreManaged(state) {
    if (!state || !state.attributes) return false;
    const text = [
      state.entity_id,
      state.attributes.friendly_name,
      state.attributes.title,
      state.attributes.device_class,
      state.attributes.update_category,
      state.attributes.release_url,
    ].map((value) => String(value || "").toLowerCase()).join(" ");
    return text.includes("home_assistant_core") ||
      text.includes("home assistant core") ||
      text.includes("home_assistant_supervisor") ||
      text.includes("home assistant supervisor") ||
      text.includes("home_assistant_operating_system") ||
      text.includes("home assistant operating system") ||
      text.includes("addons") ||
      text.includes("add-ons") ||
      text.includes("supervisor");
  }

  async _repairsNeedRestart() {
    if (!this._hass?.callWS) return { required: false, source: "repairs", message: "No restart repair found." };
    try {
      const result = await this._hass.callWS({ type: "repairs/list_issues" });
      const issues = this._extractRepairIssues(result);
      const restartIssues = issues.filter((issue) => this._repairIssueNeedsRestart(issue));
      if (!restartIssues.length) {
        return { required: false, source: "repairs", message: "No restart repair found." };
      }
      const names = restartIssues
        .map((issue) => this._repairIssueLabel(issue))
        .filter(Boolean)
        .slice(0, 3);
      const detail = names.length ? ` Active repair${restartIssues.length === 1 ? "" : "s"}: ${names.join(", ")}.` : "";
      return {
        required: true,
        source: "repairs",
        issues: restartIssues,
        message: `Home Assistant reports an active restart/reboot repair.${detail}`,
      };
    } catch (e) {
      this._log("Could not check repairs for restart requirement: " + (e.message || e), "inf");
      return { required: false, source: "repairs", message: "Could not check repairs." };
    }
  }

  _extractRepairIssues(result) {
    if (!result) return [];
    if (Array.isArray(result)) return result;
    if (Array.isArray(result.issues)) return result.issues;
    if (result.issues && typeof result.issues === "object") return Object.values(result.issues);
    return Object.values(result).filter((value) => value && typeof value === "object");
  }

  _repairIssueNeedsRestart(issue) {
    if (!issue || typeof issue !== "object") return false;
    const ignored = issue.ignored || issue.is_ignored || issue.dismissed || issue.dismissed_version;
    if (ignored) return false;
    const text = JSON.stringify(issue).toLowerCase();
    const mentionsRestart = text.includes("restart") || text.includes("reboot");
    const active = !text.includes('"active":false') && !text.includes('"status":"fixed"') && !text.includes('"status":"ignored"');
    return mentionsRestart && active && (
      text.includes("required") ||
      text.includes("requires") ||
      text.includes("needed") ||
      text.includes("pending") ||
      text.includes("repair")
    );
  }

  _repairIssueLabel(issue) {
    return String(
      issue.translation_key ||
      issue.issue_id ||
      issue.domain ||
      issue.breaks_in_ha_version ||
      "restart required"
    ).replaceAll("_", " ");
  }

  _truthy(value) {
    if (value === true || value === 1) return true;
    if (typeof value === "string") {
      const truthy = ["1", "true", "yes", "on", "required"];
      return truthy.includes(value.trim().toLowerCase());
    }
    return false;
  }

  _falsey(value) {
    if (value === false || value === 0) return true;
    if (typeof value === "string") {
      const falsey = ["0", "false", "no", "off", "not_required", "none"];
      return falsey.includes(value.trim().toLowerCase());
    }
    return false;
  }
  async _restart() {
    try {
      await this._hass.callService("homeassistant", "restart", {});
      this._log("Restart command sent.", "ok");
    } catch (e) {
      this._log("Restart error: " + (e.message || e), "err");
    }
  }

  _stepPrompt(msg, btnYes, btnNo) {
    return new Promise((resolve) => {
      this._stepResolve = resolve;
      const bar = this.shadowRoot.getElementById("prompt-bar");
      this.shadowRoot.getElementById("prompt-msg").textContent = msg;
      const acts = this.shadowRoot.getElementById("prompt-actions");
      acts.innerHTML = "";

      const y = document.createElement("button");
      y.className = "prompt-btn confirm";
      y.textContent = btnYes;
      y.onclick = () => { this._hidePrompt(); resolve(true); };
      acts.appendChild(y);

      if (btnNo) {
        const n = document.createElement("button");
        n.className = "prompt-btn";
        n.textContent = btnNo;
        n.onclick = () => { this._hidePrompt(); resolve(false); };
        acts.appendChild(n);
      }

      bar.classList.add("show");
    });
  }

  _showPromptMsg(msg) {
    const bar = this.shadowRoot.getElementById("prompt-bar");
    this.shadowRoot.getElementById("prompt-msg").textContent = msg;
    this.shadowRoot.getElementById("prompt-actions").innerHTML = "";
    bar.classList.add("show");
  }

  _hidePrompt() {
    this.shadowRoot.getElementById("prompt-bar").classList.remove("show");
  }

  _showLog() {
    this.shadowRoot.getElementById("log-wrap").style.display = "block";
  }

  _log(msg, cls) {
    const wrap = this.shadowRoot.getElementById("log-wrap");
    wrap.style.display = "block";
    const d = document.createElement("div");
    d.className = "ll" + (cls ? " " + cls : "");
    d.textContent = "[" + new Date().toLocaleTimeString() + "] " + msg;
    wrap.appendChild(d);
    wrap.scrollTop = wrap.scrollHeight;
  }

  _delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }
}

customElements.define("ha-update-manager-panel", HaUpdateManagerPanel);
