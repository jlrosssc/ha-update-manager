# HA Update Manager

A Home Assistant custom integration that adds a native sidebar panel for managing integration updates. Select which integrations to update, run them individually or all at once, and automatically restart Home Assistant when required — all without leaving the HA UI.

![Home Assistant](https://img.shields.io/badge/Home%20Assistant-2025.5%2B-blue)
![HACS](https://img.shields.io/badge/HACS-Manual-orange)

---

## Features

- **Native sidebar panel** — shows up as "Update Manager" in the HA sidebar with an update icon
- **Select or skip** — check/uncheck individual integrations before running
- **Two modes:**
  - **Fully automated** — installs all selected updates, then restarts HA automatically if required
  - **Step-through** — installs one at a time, pauses after each for your acknowledgement before proceeding
- **Smart restart detection** — checks `restart_required` attributes after install and only restarts if needed
- **Live status** — per-item badges update in real time (Updating → Done / Error / Skip)
- **Progress bar and log** — see exactly what happened to each integration
- **No token required** — runs inside HA and uses your existing authenticated session

---

## Requirements

- Home Assistant 2024.1 or newer
- HACS (optional — manual install also supported)

---

## Installation

### Manual 

1. Download or clone this repository.

2. Copy the integration folder into your HA config directory:

```bash
cp -r custom_components/ha_update_manager /YOUR_HA_CONFIG/custom_components/
```

3. Copy the frontend JS to your HA `www` folder:

```bash
mkdir -p /YOUR_HA_CONFIG/www/ha_update_manager
cp custom_components/ha_update_manager/www/ha-update-manager-panel.js \
   /YOUR_HA_CONFIG/www/ha_update_manager/
```

4. Add the integration to your `configuration.yaml`:

```yaml
ha_update_manager:
```

5. Restart Home Assistant.

6. **Update Manager** will appear in your sidebar.

---


Replace `/YOUR_HA_CONFIG` with your actual config path (commonly `/config`, `/opt/homeassistant/config`, or `/PATH_TO_YOUR_CONFIG` depending on your install type).

---

## Usage

1. Click **Update Manager** in the HA sidebar.
2. The panel loads all pending `update.*` entities automatically.
3. Check or uncheck integrations using **Select all / Select none** or individually.
4. Choose your mode:
   - **Fully automated** — fires and forgets, restarts HA at the end if needed
   - **Step-through** — prompts you after each update before moving to the next
5. Click **Install selected**.
6. Watch the status badges and log update in real time.
7. If a restart is required, it happens automatically (auto mode) or prompts you (step-through).

---

## File Structure

```
custom_components/ha_update_manager/
├── __init__.py                  # Integration setup, service registration
├── const.py                     # Domain, panel title, icon constants
├── manifest.json                # HA integration manifest
├── services.yaml                # Service definitions
└── www/
    └── ha-update-manager-panel.js   # Frontend web component (sidebar panel)
```

---

## Troubleshooting

**Panel doesn't appear in sidebar**
- Confirm `ha_update_manager:` is in `configuration.yaml`
- Confirm the JS file is at `www/ha_update_manager/ha-update-manager-panel.js`
- Check HA logs for errors containing `ha_update_manager`
- Try a hard refresh in your browser (Ctrl+Shift+R)

**"loaded successfully" in logs but panel is blank**
- The JS file may not have copied correctly — re-copy and hard refresh

**Updates show but install fails**
- Check that `update.install` is available as a service in Developer Tools → Services
- HACS updates require HACS to be fully loaded before install will work

---

## Known Limitations

- Restart detection relies on `restart_required` attributes — some integrations may not set this flag, meaning a manual restart may occasionally still be needed
- HACS updates almost always require a restart regardless of the flag
- HA core updates manage their own restart process via the supervisor

---

## Contributing

Pull requests welcome. Please test against the latest stable HA release before submitting.

---

## License

GNU General Public License v3.0 or later (GPL-3.0-or-later). See [LICENSE](LICENSE).

## Background queue (2026-12-30)

*Fully automated* mode hands the selected updates to Home Assistant itself (`ha_update_manager.start_queue`), so installs keep running with the app/screen closed — useful for slow device firmware (Zigbee OTA). Progress is published as the `ha_update_manager.queue` entity; the panel just mirrors it when opened. Controls: **Pause** (finish the current device, don't start the next), **Resume**, **Stop**, per-row **Skip**. The queue is deliberately not persisted — restarting Home Assistant stops it. Device firmware is run last and never triggers a restart prompt. A device with no visible progress for 45 minutes is marked "Still running" and the queue moves on.
