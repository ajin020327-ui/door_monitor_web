from __future__ import annotations

from pathlib import Path

from dotenv import load_dotenv
from flask import current_app

load_dotenv()


def read_settings() -> dict:
    return {
        "host": current_app.config.get("DB_HOST", ""),
        "port": current_app.config.get("DB_PORT", 3306),
        "username": current_app.config.get("DB_USER", ""),
        "database": current_app.config.get("DB_NAME", ""),
    }


def save_settings(payload: dict) -> dict:
    root = Path(current_app.config["ROOT_DIR"])
    env_path = root / ".env"
    existing = {}
    if env_path.exists():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                key, value = line.split("=", 1)
                existing[key] = value

    existing.update(
        {
            "DB_HOST": str(payload.get("host", "")),
            "DB_PORT": str(payload.get("port", 3306)),
            "DB_USER": str(payload.get("username", "")),
            "DB_PASSWORD": str(payload.get("password", "")),
            "DB_NAME": str(payload.get("database", "")),
        }
    )
    env_path.write_text("\n".join(f"{k}={v}" for k, v in existing.items()) + "\n", encoding="utf-8")

    current_app.config.update(
        DB_HOST=existing["DB_HOST"],
        DB_PORT=int(existing["DB_PORT"] or 3306),
        DB_USER=existing["DB_USER"],
        DB_PASSWORD=existing["DB_PASSWORD"],
        DB_NAME=existing["DB_NAME"],
    )
    return {"saved": True}


def test_connection(payload: dict) -> dict:
    import pymysql

    conn = pymysql.connect(
        host=payload.get("host"),
        port=int(payload.get("port", 3306)),
        user=payload.get("username"),
        password=payload.get("password"),
        database=payload.get("database"),
        charset="utf8mb4",
    )
    conn.close()
    return {"connected": True}
