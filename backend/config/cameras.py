from __future__ import annotations

import json
from pathlib import Path

from flask import current_app


def _build_rtsp(template: str, camera: dict) -> str:
    return (
        template.replace("{ip}", camera.get("ip", ""))
        .replace("{user}", camera.get("user", ""))
        .replace("{pass}", camera.get("pass", ""))
        .replace("{port}", str(camera.get("rtspPort", 554)))
    )


def load_cameras() -> dict:
    root = Path(current_app.config["ROOT_DIR"])
    path = root / "cameras.json"
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        raw = {"gates": []}

    web_port = raw.get("webPort", 8000)
    onvif_port = raw.get("onvifPort", 8080)
    video_ws_port = raw.get("videoWsPort", 9999)
    plate_ws_port = raw.get("plateWsPort", 9998)
    rtsp_template = raw.get("rtspTemplate", "rtsp://{ip}/stream_main")

    flat = []
    by_door = {}
    gates = []
    for gate in raw.get("gates", []):
        items = []
        for camera in gate.get("cameras", []):
            ip = (camera.get("ip") or "").strip()
            item = {
                "id": camera.get("door_id"),
                "name": camera.get("name"),
                "ip": ip,
                "gate": gate.get("gate"),
                "direction": camera.get("direction", "in"),
                "user": current_app.config["CAMERA_USER"],
                "pass": current_app.config["CAMERA_PASS"],
                "webPort": camera.get("webPort", web_port),
                "onvifPort": camera.get("onvifPort", onvif_port),
                "videoWsPort": camera.get("videoWsPort", video_ws_port),
                "plateWsPort": camera.get("plateWsPort", plate_ws_port),
                "rtsp": "",
                "streamPath": f"cam{camera.get('door_id')}",
                "enabled": bool(ip),
            }
            item["rtsp"] = camera.get("rtsp") or (_build_rtsp(rtsp_template, item) if ip else "")
            flat.append(item)
            by_door[item["id"]] = item
            items.append(item)
        gates.append({"gate": gate.get("gate"), "cameras": items})

    return {
        "list": flat,
        "by_door": by_door,
        "gates": gates,
        "snapshot_poll_ms": current_app.config["SNAPSHOT_POLL_MS"],
        "ffmpeg_path": current_app.config["FFMPEG_PATH"],
        "mediamtx_webrtc_base": current_app.config["MEDIAMTX_WEBRTC_BASE"].rstrip("/"),
        "mediamtx_hls_base": current_app.config["MEDIAMTX_HLS_BASE"].rstrip("/"),
    }
