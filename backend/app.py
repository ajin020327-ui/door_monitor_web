from __future__ import annotations

from pathlib import Path

from flask import Flask, send_from_directory

from backend.api.auth import bp as auth_bp
from backend.api.camera import bp as camera_bp
from backend.api.dashboard import bp as dashboard_bp
from backend.api.groups import bp as groups_bp
from backend.api.records import bp as records_bp
from backend.api.settings import bp as settings_bp
from backend.api.vehicles import bp as vehicles_bp
from backend.config import Settings
from backend.config.db import DatabaseConfigError, db
from backend.utils.errors import AppError
from backend.utils.response import failure
from backend.ws.extensions import sock


def create_app():
    app = Flask(__name__)
    app.config.from_object(Settings)

    app.config["DATA_DIR"].mkdir(parents=True, exist_ok=True)
    app.config["SNAPSHOT_DIR"].mkdir(parents=True, exist_ok=True)
    app.config["EXPORT_DIR"].mkdir(parents=True, exist_ok=True)

    db.init_app(app)
    sock.init_app(app)

    app.register_blueprint(auth_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(records_bp)
    app.register_blueprint(vehicles_bp)
    app.register_blueprint(groups_bp)
    app.register_blueprint(settings_bp)
    app.register_blueprint(camera_bp)

    frontend_dist = Path(Settings.ROOT_DIR) / "frontend" / "dist"

    @app.get("/snapshots/<path:filename>")
    def snapshots(filename: str):
        return send_from_directory(app.config["SNAPSHOT_DIR"], filename)

    @app.get("/assets/<path:filename>")
    def frontend_assets(filename: str):
        return send_from_directory(frontend_dist / "assets", filename)

    def _serve_spa():
        index_file = frontend_dist / "index.html"
        if index_file.exists():
            return send_from_directory(frontend_dist, "index.html")
        return {"success": True, "message": "parking-system flask backend", "frontend": "not-built"}

    @app.get("/")
    def index():
        return _serve_spa()

    @app.get("/dashboard")
    @app.get("/records")
    @app.get("/gate-control")
    @app.get("/reports")
    @app.get("/vehicles")
    @app.get("/groups")
    @app.get("/settings")
    def spa_routes():
        return _serve_spa()

    @app.errorhandler(AppError)
    def handle_app_error(error):
        return failure(error.message, status=error.status_code, **error.payload)

    @app.errorhandler(DatabaseConfigError)
    def handle_db_config_error(error):
        return failure(str(error), status=500, error="NO_DB_CONFIG")

    @app.errorhandler(Exception)
    def handle_unexpected_error(error):
        return failure("服务器内部错误", status=500, error=type(error).__name__)

    return app
