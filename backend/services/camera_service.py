from __future__ import annotations

import time
from pathlib import Path

from backend.config.cameras import load_cameras
from backend.repositories import camera_repo
from backend.services.onvif_service import fetch_snapshot, get_status


def _public_snapshot_path(relative_path: str) -> str:
    normalized = relative_path.replace("\\", "/").lstrip("/")
    return f"/snapshots/{normalized}"


def get_streams():
    cfg = load_cameras()
    streams = [
        {
            "id": item["id"],
            "name": item["name"],
            "gate": item["gate"],
            "direction": item["direction"],
            "status": get_status(item["id"]) if item["enabled"] else "disabled",
            "snapshotUrl": f"/api/camera/{item['id']}/snapshot" if item["enabled"] else None,
            "mjpegUrl": f"/api/camera/{item['id']}/stream.mjpeg" if item["enabled"] else None,
            "webrtcUrl": f"{cfg['mediamtx_webrtc_base']}/{item['streamPath']}" if item["enabled"] else None,
            "hlsUrl": f"{cfg['mediamtx_hls_base']}/{item['streamPath']}/index.m3u8" if item["enabled"] else None,
            "streamPath": item["streamPath"],
        }
        for item in cfg["list"]
    ]
    return {"streams": streams, "gates": cfg["gates"]}


def _placeholder_bytes(door_id, name=None):
    label = name or f"摄像头 {door_id}"
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
    <rect width="640" height="360" fill="#111a2e"/>
    <text x="320" y="160" text-anchor="middle" fill="#6b7892" font-size="24" font-family="sans-serif">{label}</text>
    <text x="320" y="200" text-anchor="middle" fill="#4f8cf7" font-size="16" font-family="sans-serif">摄像头离线 / 未配置 IP</text>
    </svg>'''
    return svg.encode("utf-8")


def get_snapshot(door_id: int):
    cfg = load_cameras()
    camera = cfg["by_door"].get(door_id)
    if not camera or not camera["enabled"]:
        return {"data": _placeholder_bytes(door_id, camera["name"] if camera else None), "mime": "image/svg+xml", "offline": True}
    buf = fetch_snapshot(door_id)
    if not buf:
        return {"data": _placeholder_bytes(door_id, camera["name"]), "mime": "image/svg+xml", "offline": True}
    return {"data": buf, "mime": "image/jpeg", "offline": False}


def save_uploaded_snapshot(request):
    payload = request.form.to_dict() or request.get_json(silent=True) or {}
    from flask import current_app

    snapshot_dir = Path(current_app.config["SNAPSHOT_DIR"])

    file_path = ""
    uploaded = request.files.get("snapshot") if request.files else None
    if uploaded:
        date_dir = time.strftime("%Y%m%d")
        target_dir = snapshot_dir / date_dir
        target_dir.mkdir(parents=True, exist_ok=True)
        suffix = Path(uploaded.filename or "snapshot.jpg").suffix or ".jpg"
        filename = f"cam{payload.get('door_id', 0)}_{int(time.time() * 1000)}{suffix}"
        dest = target_dir / filename
        uploaded.save(dest)
        file_path = f"{date_dir}/{filename}"
    elif payload.get("base64"):
        import base64

        date_dir = time.strftime("%Y%m%d")
        target_dir = snapshot_dir / date_dir
        target_dir.mkdir(parents=True, exist_ok=True)
        filename = f"cam{payload.get('door_id', 0)}_{int(time.time() * 1000)}.jpg"
        dest = target_dir / filename
        dest.write_bytes(base64.b64decode(payload["base64"]))
        file_path = f"{date_dir}/{filename}"

    record_id = camera_repo.insert_snapshot(
        {
            "log_id": payload.get("log_id"),
            "door_id": payload.get("door_id"),
            "plate_no": payload.get("plate_no"),
            "capture_at": int(payload.get("capture_at") or time.time()),
            "file_path": file_path,
            "source": payload.get("source", "manual"),
        }
    )
    return {"id": record_id, "file_path": _public_snapshot_path(file_path) if file_path else ""}


def get_record_snapshots(log_id: int):
    rows = camera_repo.get_by_log_id(log_id)
    for row in rows:
        if row.get("file_path"):
            row["file_url"] = _public_snapshot_path(row["file_path"])
    return rows


def get_recent_plate_by_door(door_id: int):
    rows = camera_repo.get_recent_by_door(door_id, 1)
    if rows and rows[0].get("plate_no"):
        return rows[0]["plate_no"]
    return None
