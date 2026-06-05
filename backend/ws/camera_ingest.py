from __future__ import annotations

import json
import threading
import time

from websocket import WebSocketApp

from backend.config.cameras import load_cameras
from backend.ws.event_bus import event_bus

RESTART_DELAY = 5
_clients = {}
_camera_configs = {}


def _connect(door_id: int):
    cfg = _camera_configs.get(door_id)
    if not cfg or not cfg["enabled"]:
        return
    client = _clients.setdefault(door_id, {"ws": None, "restart": None})
    if client.get("ws"):
        return
    url = f"ws://{cfg['ip']}:{cfg['plateWsPort']}"

    def on_message(ws, message):
        try:
            payload = json.loads(message)
        except Exception:
            return
        if payload.get("plate_num"):
            event_bus.publish(
                json.dumps(
                    {
                        "type": "vehicle_arrival",
                        "door_id": door_id,
                        "gate": cfg["gate"],
                        "plate_no": payload.get("plate_num"),
                        "plate_color": payload.get("plate_color", ""),
                        "ts": int(time.time()),
                        "raw": payload,
                    },
                    ensure_ascii=False,
                )
            )
        if payload.get("relay") is not None or payload.get("gate_status") is not None:
            door_open = payload.get("gate_status") == "open" or str(payload.get("relay")) == "1"
            event_bus.publish(
                json.dumps(
                    {
                        "type": "door_state",
                        "door_id": door_id,
                        "gate": cfg["gate"],
                        "door_open": door_open,
                        "ts": int(time.time()),
                    },
                    ensure_ascii=False,
                )
            )

    def on_close(ws, *_):
        client["ws"] = None
        _schedule_reconnect(door_id)

    def on_error(ws, *_):
        client["ws"] = None

    ws = WebSocketApp(url, on_message=on_message, on_close=on_close, on_error=on_error)
    client["ws"] = ws
    threading.Thread(target=ws.run_forever, daemon=True).start()


def _schedule_reconnect(door_id: int):
    client = _clients.get(door_id)
    if not client or client.get("restart"):
        return

    def retry():
        client["restart"] = None
        _connect(door_id)

    timer = threading.Timer(RESTART_DELAY, retry)
    timer.daemon = True
    client["restart"] = timer
    timer.start()


def start_all():
    cfg = load_cameras()
    _camera_configs.clear()
    _camera_configs.update({int(door_id): item for door_id, item in cfg["by_door"].items()})
    for door_id, item in _camera_configs.items():
        if item["enabled"]:
            _connect(door_id)


def stop(door_id: int):
    client = _clients.get(door_id)
    if not client:
        return
    timer = client.get("restart")
    if timer:
        timer.cancel()
        client["restart"] = None
    ws = client.get("ws")
    if ws:
        try:
            ws.close()
        except Exception:
            pass
        client["ws"] = None
