from flask import Blueprint, request

from backend.services.settings_service import read_settings, save_settings, test_connection
from backend.utils.auth import login_required
from backend.utils.response import success

bp = Blueprint("settings", __name__)


@bp.get("/api/settings")
@login_required
def settings_data():
    return success(config=read_settings())


@bp.post("/save-config")
@login_required
def save_config():
    payload = request.get_json(silent=True) or request.form.to_dict()
    return success(**save_settings(payload))


@bp.post("/test-connection")
@login_required
def test_db_connection():
    payload = request.get_json(silent=True) or request.form.to_dict()
    return success(**test_connection(payload))
