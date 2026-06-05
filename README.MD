# Door Monitor Web - Vehicle Gate Platform

This branch adds a vehicle gate monitoring platform to `door_monitor_web`.
It provides a Flask backend, a Vue 3 frontend, camera preview support, vehicle
records, gate control, reports, and system settings for a parking or access
control scenario.

## Features

- Dashboard with gate/camera preview cards
- Vehicle entry and exit records
- Manual gate control, capture, and camera status checks
- Vehicle and group management
- Report views and export-oriented data screens
- Authenticated Flask API with session-based access control
- MySQL persistence for vehicle, group, camera snapshot, and event data
- Camera preview through WebRTC, MJPEG, and snapshot fallback paths
- MediaMTX config generation from local camera settings

## Tech Stack

- Backend: Python, Flask, Flask-Sock, Waitress, PyMySQL
- Frontend: Vue 3, Vite, Element Plus, Pinia, Vue Router
- Database: MySQL
- Camera tooling: FFmpeg and MediaMTX
- Target runtime: Windows single-machine deployment

## Repository Layout

```text
backend/                 Flask app, API routes, services, repositories, WebSocket handlers
frontend/                Vue 3 application
data/                    Runtime data location, including snapshots
docs/                    Deployment notes
legacy/                  Old Node/Express reference implementation
migrations/              Database migration assets
.env.example             Template for local environment variables
start_server.bat         Windows startup script for build, setup, MediaMTX, and backend
start_server_silent.vbs  Silent Windows launcher
```

## Local Configuration

Create local configuration files in the repository root. Do not commit these
files because they contain machine-specific paths, database credentials, and
camera addresses.

Required local files:

- `.env`
- `cameras.json`

Generated local files:

- `mediamtx.yml`
- `frontend/dist/`
- `.venv/`
- `data/snapshots/`

Start by copying the environment template:

```powershell
Copy-Item .env.example .env
```

Then edit `.env` for your machine:

```env
SECRET_KEY=change-me-to-a-random-string
SESSION_COOKIE_SECURE=false

ADMIN_USERNAME=admin
ADMIN_PASSWORD_HASH=

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=pk_box

CAMERA_USER=admin
CAMERA_PASS=change-me
SNAPSHOT_POLL_MS=2000
FFMPEG_PATH=ffmpeg
MEDIAMTX_PATH=mediamtx
MEDIAMTX_CONFIG=mediamtx.yml
MEDIAMTX_WEBRTC_BASE=http://localhost:8889
MEDIAMTX_HLS_BASE=http://localhost:8888

BIND_HOST=0.0.0.0
BIND_PORT=3001
WAITRESS_THREADS=8
```

Generate an admin password hash before production use:

```powershell
py -c "from werkzeug.security import generate_password_hash;print(generate_password_hash('your-password'))"
```

## Camera Configuration

Create `cameras.json` in the repository root. Use real camera IP addresses only
in this local file.

```json
{
  "webPort": 8000,
  "onvifPort": 8080,
  "videoWsPort": 9999,
  "plateWsPort": 9998,
  "rtspTemplate": "rtsp://{user}:{pass}@{ip}:{port}/stream_main",
  "gates": [
    {
      "gate": "North Gate",
      "cameras": [
        {
          "door_id": 1,
          "name": "North Gate Entry",
          "direction": "in",
          "ip": "192.0.2.10",
          "user": "admin",
          "pass": "change-me",
          "rtspPort": 554
        },
        {
          "door_id": 2,
          "name": "North Gate Exit",
          "direction": "out",
          "ip": "192.0.2.11",
          "user": "admin",
          "pass": "change-me",
          "rtspPort": 554
        }
      ]
    }
  ]
}
```

The backend exposes preview URLs from `/api/camera/streams`. The frontend tries
WebRTC when MediaMTX provides a URL, can use MJPEG, and falls back to snapshots
when the stream cannot be displayed.

## Run on Windows

Install prerequisites:

- Python 3.11 or newer
- Node.js LTS
- MySQL
- FFmpeg available in `PATH` or configured through `FFMPEG_PATH`
- MediaMTX available in `PATH` or configured through `MEDIAMTX_PATH`

Then run:

```powershell
.\start_server.bat
```

The script performs the main setup:

- Builds `frontend/dist/` when it is missing
- Creates or repairs `.venv/`
- Installs Python dependencies from `backend/requirements.txt`
- Generates `mediamtx.yml` from `cameras.json`
- Starts MediaMTX when available
- Starts the Flask app with Waitress on port `3001`

Open the app:

```text
http://localhost:3001
```

## Manual Development Commands

Frontend:

```powershell
cd frontend
npm install
npm run dev
```

Production frontend build:

```powershell
cd frontend
npm install
npm run build
```

Backend:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe -m backend.serve
```

Generate MediaMTX configuration:

```powershell
.\.venv\Scripts\python.exe -m backend.tools.generate_mediamtx_config
```

## Security Notes

- Do not commit `.env`, `cameras.json`, `db-config.json`, or `mediamtx.yml`.
- Do not commit real camera IP addresses, RTSP URLs, passwords, or database
  credentials.
- Keep API routes authenticated.
- Use `SESSION_COOKIE_SECURE=true` when serving the app over HTTPS.
- Prefer a normal Windows user account for deployment instead of elevated
  system-level service accounts.

## Troubleshooting

- If the app cannot start, confirm that `.env` and `cameras.json` exist.
- If MySQL calls fail, test the connection from the Settings page and check the
  `DB_*` values in `.env`.
- If WebRTC preview is blank, confirm MediaMTX is running and that
  `MEDIAMTX_WEBRTC_BASE` points to the reachable MediaMTX WebRTC address.
- If MJPEG preview is blank, confirm FFmpeg can open the camera RTSP URL.
- If snapshots are blank, verify camera CGI/RTSP access and camera credentials.
- If `/api/*` returns `401`, log in again and check browser cookie settings.
