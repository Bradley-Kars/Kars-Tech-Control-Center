# T1–T3 Backend Verification (live, :5173 + :8799)

Date: 2026-11-16 · Backend PID 1533040 (8799) · Frontend PID 1135904 (5173)
Method: one page load each (no screenshot loop), plus direct API probes.

## T1 — Real device data
- **Unraid (`GET /servers/unraid-server/system/stats`)** → `connected:true, source:graphql, hostname:Slayers-Server, unraid_version:7.4.0, cpu_usage:2.1, memory_usage_pct:35.8, memory_total_mb:15935, memory_used_mb:14637`
- **Unraid `/array`** → `array_state:STARTED, capacity {free_gb:568.0, used_gb:4187.3, total_gb:4769.3}`
- **Unraid `/docker/containers`** → 31 containers (first: shoko-server RUNNING)
- **Unraid `/disks`** → 7 disks
- **ROG Ally `/system/stats`** → `connected:false, source:ssh, error:TimeoutError: timed out` (device offline — honest)
- **Galaxy S24 `/system/stats`** → `connected:false, error:TimeoutError: timed out` (offline + adb not installed — honest)
- **Live UI /device/unraid** → CPU 3% · MEMORY 36% · Memory 14694/15935 MB · Uptime real · "Online"

## T2 — Alerts
- Root cause: `GET /alerts` returned HTTP 500 (`LookupError: 'dashboard-threshold' not in alert_source_enum` — model enum drift vs DB enum).
- Fix: model `Alert.source` enum + migration 006 (DB labels already present + added system/probe).
- **`GET /alerts` → HTTP 200**. `POST /alerts/evaluate` → `{created:2, devices_checked:3}`.
- **Live UI /alerts** → renders 14 alerts (12 critical, 2 warning); no "Failed to fetch".

## T3 — Fleet / Patch over SSH
- `POST /meshcentral/shell/fleet {serverIds:[unraid-server,rog-ally], command:"uptime"}` →
  - unraid-server: `success:true, exit_code:0, stdout:"up 2 days, 6:43, 1 user, load average: 1.02, 1.13, 1.44"`
  - rog-ally: `success:false, stderr:"TimeoutError: timed out"` (offline)
- **Live UI /fleet-command** → targets render (Unraid, ROG Ally shell-capable; Galaxy S24 ADB-only).

## Known gaps (frontend / not backend)
- Unraid Array tile shows "…"/"—": `/array` is a separate endpoint; DevicePage reads `stats.array_state` from `/system/stats`. Needs @web-dev mapping (or merge array into stats).
- Stale "… Offline" alerts from pre-GraphQL state + "Created: Invalid Date" (frontend date parse).
- Fleet badge still "MC-first transport" (frontend label → "SSH").
- ROG Ally & Galaxy S24 offline (last seen 28d / 52m); SSH/ADB transports verified only against the offline path.
- Galaxy S24 ADB: `adb` binary not installed on host (needs android-tools; not installable without sudo).
