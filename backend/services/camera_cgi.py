from __future__ import annotations

import base64
import hashlib
import json
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from backend.config.cameras import load_cameras

SESSION_TTL = 600
_sessions = {}


def _cfg(door_id: int):
    return load_cameras()["by_door"].get(door_id)


def _md5(value: str) -> str:
    return hashlib.md5(value.encode("utf-8")).hexdigest()


def _request(door_id: int, method: str, path: str, body: bytes | None = None, timeout: int = 8):
    cfg = _cfg(door_id)
    if not cfg or not cfg["enabled"]:
        raise RuntimeError("摄像头未配置")
    url = f"http://{cfg['ip']}:{cfg['webPort']}{path}"
    req = Request(url=url, data=body, method=method)
    if body:
        req.add_header("Content-Type", "application/x-www-form-urlencoded")
    session = _sessions.get(door_id)
    if session and session["expires_at"] > time.time():
        req.add_header("Cookie", session["cookie"])
    with urlopen(req, timeout=timeout) as response:
        cookie = response.headers.get("Set-Cookie")
        if cookie:
            _sessions[door_id] = {"cookie": cookie.split(";", 1)[0], "expires_at": time.time() + SESSION_TTL}
        return response.status, response.read(), response.headers


def ensure_login(door_id: int):
    session = _sessions.get(door_id)
    if session and session["expires_at"] > time.time():
        return True
    cfg = _cfg(door_id)
    if not cfg or not cfg["enabled"]:
        raise RuntimeError("摄像头未配置")
    body = urlencode({"username": cfg["user"], "passwd": _md5(cfg["pass"])})
    status, raw, _ = _request(door_id, "POST", "/cgi-bin/login.cgi", body.encode("utf-8"))
    if status != 200 or raw.decode("utf-8", errors="ignore").strip() != "0":
        raise RuntimeError("登录失败")
    return True


def get_config(door_id: int, key: str):
    ensure_login(door_id)
    status, raw, _ = _request(door_id, "GET", f"/cgi-bin/get.cgi?key={key}")
    if status != 200:
        raise RuntimeError(f"HTTP {status}")
    text = raw.decode("utf-8", errors="ignore").strip()
    try:
        return json.loads(text)
    except Exception:
        return text


def _set_config(door_id: int, params: dict):
    ensure_login(door_id)
    body = urlencode(params).encode("utf-8")
    _, raw, _ = _request(door_id, "POST", "/cgi-bin/set.cgi", body)
    return raw.decode("utf-8", errors="ignore").strip()


def capture(door_id: int):
    return _set_config(door_id, {"key": "capture"})


def open_gate(door_id: int):
    return _set_config(door_id, {"key": "opengate"})


def query_capture_images(door_id: int, start: str, end: str, plate: str = ""):
    ensure_login(door_id)
    body = urlencode({"plate_number": plate, "start_time": start, "end_time": end}).encode("utf-8")
    _, raw, _ = _request(door_id, "POST", "/cgi-bin/queryLocalPic.cgi", body)
    text = raw.decode("utf-8", errors="ignore").strip()
    try:
        data = json.loads(text)
    except Exception:
        return text
    cfg = _cfg(door_id)
    host = f"{cfg['ip']}:80"

    def attach_urls(value):
        if isinstance(value, list):
            return [attach_urls(item) for item in value]
        if isinstance(value, dict):
            out = {}
            for key, item in value.items():
                if isinstance(item, str) and item.startswith("/root/disk/picture/"):
                    out[key] = item
                    out[f"{key}_url"] = f"http://{host}{item}"
                else:
                    out[key] = attach_urls(item)
            return out
        return value

    return attach_urls(data)


def get_jpeg_snapshot(door_id: int):
    ensure_login(door_id)
    for path in ("/cgi-bin/get.cgi?key=snap", "/capture.jpg", "/snap.jpg"):
        try:
            _, raw, _ = _request(door_id, "GET", path, timeout=5)
            if raw and len(raw) > 100 and raw[:2] == b"\xff\xd8":
                return raw
        except Exception:
            continue
    return None


def get_device_info(door_id: int):
    result = {}
    for key in ("device_param", "camera_info", "serial_param", "network_param"):
        try:
            result[key] = get_config(door_id, key)
        except Exception:
            result[key] = None
    return result
