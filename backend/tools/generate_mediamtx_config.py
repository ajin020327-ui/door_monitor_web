from __future__ import annotations

import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CAMERAS_FILE = ROOT / "cameras.json"
OUTPUT_FILE = ROOT / "mediamtx.yml"


def build_rtsp(template: str, camera: dict) -> str:
    return (
        template.replace("{ip}", str(camera.get("ip", "")).strip())
        .replace("{user}", str(camera.get("user", "")))
        .replace("{pass}", str(camera.get("pass", "")))
        .replace("{port}", str(camera.get("rtspPort", 554)))
    )


def yaml_quote(value: str) -> str:
    return json.dumps(value, ensure_ascii=False)


def read_env() -> dict:
    path = ROOT / ".env"
    values = {}
    if not path.exists():
        return values
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip()
    return values


def main() -> None:
    raw = json.loads(CAMERAS_FILE.read_text(encoding="utf-8"))
    env = read_env()
    ffmpeg_path = (env.get("FFMPEG_PATH") or os.getenv("FFMPEG_PATH") or "ffmpeg").replace("\\", "/")
    rtsp_template = raw.get("rtspTemplate", "rtsp://{ip}/stream_main")

    lines = [
        "logLevel: info",
        "",
        "rtsp: true",
        "rtspTransports: [tcp]",
        "rtspAddress: :8554",
        "rtmp: false",
        "hls: true",
        "hlsAddress: :8888",
        'hlsAllowOrigins: ["*"]',
        "hlsVariant: lowLatency",
        "hlsSegmentDuration: 1s",
        "hlsPartDuration: 200ms",
        "",
        "webrtc: true",
        "webrtcAddress: :8889",
        'webrtcAllowOrigins: ["*"]',
        "webrtcLocalUDPAddress: :8189",
        "webrtcLocalTCPAddress: :8189",
        "webrtcIPsFromInterfaces: true",
        "",
        "paths:",
    ]

    found = False
    for gate in raw.get("gates", []):
        for camera in gate.get("cameras", []):
            door_id = camera.get("door_id")
            ip = str(camera.get("ip", "")).strip()
            if not door_id or not ip:
                continue
            rtsp = camera.get("rtsp") or build_rtsp(rtsp_template, camera)
            path_name = f"cam{door_id}"
            publish_url = f"rtsp://127.0.0.1:8554/{path_name}"
            command = (
                f"{ffmpeg_path} -hide_banner -loglevel error -rtsp_transport tcp "
                f"-i {rtsp} -an -c:v libx264 -preset ultrafast -tune zerolatency "
                f"-f rtsp {publish_url}"
            )
            found = True
            lines.extend(
                [
                    f"  {path_name}:",
                    "    source: publisher",
                    f"    runOnDemand: {yaml_quote(command)}",
                    "    runOnDemandRestart: true",
                    "    runOnDemandStartTimeout: 20s",
                    "    runOnDemandCloseAfter: 10s",
                ]
            )

    if not found:
        lines.append("  all_others:")
        lines.append("    source: publisher")

    OUTPUT_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
