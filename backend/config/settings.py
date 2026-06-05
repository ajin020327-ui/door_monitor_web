import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent
DATA_DIR = ROOT_DIR / "data"
SNAPSHOT_DIR = DATA_DIR / "snapshots"
EXPORT_DIR = DATA_DIR / "exports"

load_dotenv(ROOT_DIR / ".env")


class Settings:
    SECRET_KEY = os.getenv("SECRET_KEY", "change-me")
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true"

    ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
    ADMIN_PASSWORD_HASH = os.getenv("ADMIN_PASSWORD_HASH", "")

    DB_HOST = os.getenv("DB_HOST", "")
    DB_PORT = int(os.getenv("DB_PORT", "3306"))
    DB_USER = os.getenv("DB_USER", "")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "")
    DB_NAME = os.getenv("DB_NAME", "")
    DB_CONNECT_TIMEOUT = int(os.getenv("DB_CONNECT_TIMEOUT", "5"))
    DB_READ_TIMEOUT = int(os.getenv("DB_READ_TIMEOUT", "30"))
    DB_WRITE_TIMEOUT = int(os.getenv("DB_WRITE_TIMEOUT", "30"))

    CAMERA_USER = os.getenv("CAMERA_USER", "admin")
    CAMERA_PASS = os.getenv("CAMERA_PASS", "123456")
    FFMPEG_PATH = os.getenv("FFMPEG_PATH", "ffmpeg")
    SNAPSHOT_POLL_MS = int(os.getenv("SNAPSHOT_POLL_MS", "2000"))
    MEDIAMTX_PATH = os.getenv("MEDIAMTX_PATH", "mediamtx")
    MEDIAMTX_CONFIG = os.getenv("MEDIAMTX_CONFIG", "mediamtx.yml")
    MEDIAMTX_WEBRTC_BASE = os.getenv("MEDIAMTX_WEBRTC_BASE", "http://localhost:8889")
    MEDIAMTX_HLS_BASE = os.getenv("MEDIAMTX_HLS_BASE", "http://localhost:8888")

    ROOT_DIR = ROOT_DIR
    DATA_DIR = DATA_DIR
    SNAPSHOT_DIR = SNAPSHOT_DIR
    EXPORT_DIR = EXPORT_DIR
