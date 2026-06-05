from __future__ import annotations

import json
import time
from urllib.request import Request, urlopen

from backend.config.cameras import load_cameras
from backend.services.camera_cgi import get_jpeg_snapshot
from backend.services.rtsp_snapshot import grab, subscribe
from backend.ws.event_bus import event_bus

_devices = {}


def _camera(door_id: int):
    return load_cameras()["by_door"].get(door_id)


def mark_status(door_id: int, status: str):
    _devices[door_id] = status


def get_status(door_id: int):
    cfg = _camera(door_id)
    if door_id not in _devices:
        return "unknown" if cfg and cfg["enabled"] else "disabled"
    return _devices[door_id]


def _basic_fetch(url: str, user: str, password: str, timeout: int = 8):
    req = Request(url)
    req.add_header("Authorization", "Basic " + __import__("base64").b64encode(f"{user}:{password}".encode()).decode())
    with urlopen(req, timeout=timeout) as response:
        return response.read()


def fetch_snapshot(door_id: int):
    cfg = _camera(door_id)
    if not cfg or not cfg["enabled"]:
        return None
    if cfg.get("rtsp"):
        try:
            buf = grab(door_id, cfg["rtsp"])
            if buf:
                mark_status(door_id, "online")
                return buf
        except Exception:
            pass
    try:
        buf = get_jpeg_snapshot(door_id)
        if buf:
            mark_status(door_id, "online")
            return buf
    except Exception:
        pass
    mark_status(door_id, "offline")
    return None


def subscribe_frames(door_id: int, on_frame):
    cfg = _camera(door_id)
    if not cfg or not cfg["enabled"] or not cfg.get("rtsp"):
        return None

    def handle_frame(frame):
        mark_status(door_id, "online")
        on_frame(frame)

    unsub = subscribe(door_id, cfg["rtsp"], handle_frame)
    if not unsub:
        mark_status(door_id, "offline")
        return None
    return unsub


def get_replay_uri(door_id: int, ts: int):
    return {"supported": False, "reason": "Python 版本回放待接入"}


def debug_emit(event_type: str, door_id: int, extra=None):
    extra = extra or {}
    cfg = _camera(door_id)
    payload = {
        "type": event_type,
        "door_id": door_id,
        "gate": cfg["gate"] if cfg else "",
        "ts": int(time.time()),
        **extra,
    }
    event_bus.publish(json.dumps(payload, ensure_ascii=False))
    return payload


def init_event_polling():
    return None
