from __future__ import annotations

import subprocess
import threading
import time
from pathlib import Path

from backend.config.cameras import load_cameras

SOI = b"\xff\xd8"
EOI = b"\xff\xd9"
OUTPUT_FPS = 12
IDLE_TIMEOUT = 30
RESTART_DELAY = 3
_workers = {}
_lock = threading.Lock()


class Worker:
    def __init__(self, door_id: int, rtsp_url: str, ffmpeg_path: str):
        self.door_id = door_id
        self.rtsp_url = rtsp_url
        self.ffmpeg_path = ffmpeg_path
        self.proc = None
        self.latest = None
        self.last_access = time.time()
        self.buf = b""
        self.subscribers = set()
        self.restart_timer = None
        self.idle_checker = None


def _extract_frames(worker: Worker):
    buf = worker.buf
    while True:
        start = buf.find(SOI)
        if start == -1:
            if len(buf) > 5 * 1024 * 1024:
                buf = b""
            break
        end = buf.find(EOI, start + 2)
        if end == -1:
            if start > 0:
                buf = buf[start:]
            break
        frame = buf[start : end + 2]
        worker.latest = frame
        for callback in list(worker.subscribers):
            try:
                callback(frame)
            except Exception:
                pass
        buf = buf[end + 2 :]
    worker.buf = buf


def _start_reader(worker: Worker):
    def run():
        while worker.proc and worker.proc.stdout:
            chunk = worker.proc.stdout.read(4096)
            if not chunk:
                break
            worker.buf += chunk
            _extract_frames(worker)
        _on_exit(worker)

    threading.Thread(target=run, daemon=True).start()


def _on_exit(worker: Worker):
    if worker.proc is not None:
        worker.proc = None
        worker.buf = b""
        if worker.subscribers or time.time() - worker.last_access < IDLE_TIMEOUT:
            if worker.restart_timer:
                worker.restart_timer.cancel()
            worker.restart_timer = threading.Timer(RESTART_DELAY, lambda: start_worker(worker.door_id, worker.rtsp_url))
            worker.restart_timer.daemon = True
            worker.restart_timer.start()


def _ensure_idle_checker(worker: Worker):
    if worker.idle_checker:
        return

    def run():
        while True:
            time.sleep(10)
            if not worker.subscribers and time.time() - worker.last_access > IDLE_TIMEOUT and worker.proc:
                try:
                    worker.proc.kill()
                except Exception:
                    pass
                worker.proc = None
                break

    worker.idle_checker = threading.Thread(target=run, daemon=True)
    worker.idle_checker.start()


def start_worker(door_id: int, rtsp_url: str):
    cfg = load_cameras()
    ffmpeg_path = cfg["ffmpeg_path"]
    if "\\" in ffmpeg_path or "/" in ffmpeg_path:
        if not Path(ffmpeg_path).exists():
            return None
    with _lock:
        worker = _workers.get(door_id)
        if not worker:
            worker = Worker(door_id, rtsp_url, ffmpeg_path)
            _workers[door_id] = worker
        worker.rtsp_url = rtsp_url
        worker.last_access = time.time()
        if worker.proc:
            return worker
        try:
            worker.proc = subprocess.Popen(
                [
                    ffmpeg_path,
                    "-rtsp_transport",
                    "tcp",
                    "-i",
                    rtsp_url,
                    "-an",
                    "-r",
                    str(OUTPUT_FPS),
                    "-q:v",
                    "5",
                    "-f",
                    "image2pipe",
                    "-vcodec",
                    "mjpeg",
                    "pipe:1",
                ],
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
            )
        except Exception:
            worker.proc = None
            return None
        _start_reader(worker)
        _ensure_idle_checker(worker)
        return worker


def grab(door_id: int, rtsp_url: str):
    worker = start_worker(door_id, rtsp_url)
    if not worker:
        return None
    worker.last_access = time.time()
    if worker.latest:
        return worker.latest
    deadline = time.time() + 8
    while time.time() < deadline:
        if worker.latest:
            return worker.latest
        time.sleep(0.15)
    return None


def subscribe(door_id: int, rtsp_url: str, callback):
    worker = start_worker(door_id, rtsp_url)
    if not worker:
        return None
    worker.last_access = time.time()
    worker.subscribers.add(callback)
    if worker.latest:
        callback(worker.latest)

    def unsubscribe():
        worker.subscribers.discard(callback)

    return unsubscribe


def stop(door_id: int):
    worker = _workers.get(door_id)
    if not worker:
        return
    if worker.proc:
        try:
            worker.proc.kill()
        except Exception:
            pass
        worker.proc = None
    worker.subscribers.clear()
