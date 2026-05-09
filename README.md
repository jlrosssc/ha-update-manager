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

### Option A — Manual (recommended)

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

### Option B — Remote install via SCP (e.g. from another server)

```bash
# Copy integration
scp -r custom_components/ha_update_manager/ \
    user@your-ha-host:/YOUR_HA_CONFIG/custom_components/

# Copy frontend JS
ssh user@your-ha-host "mkdir -p /YOUR_HA_CONFIG/www/ha_update_manager"
scp custom_components/ha_update_manager/www/ha-update-manager-panel.js \
    user@your-ha-host:/YOUR_HA_CONFIG/www/ha_update_manager/

# Add to configuration.yaml and restart
ssh user@your-ha-host "
    grep -q 'ha_update_manager' /YOUR_HA_CONFIG/configuration.yaml || \
    echo 'ha_update_manager:' | sudo tee -a /YOUR_HA_CONFIG/configuration.yaml
    sudo systemctl restart homeassistant
"
```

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

MIT
