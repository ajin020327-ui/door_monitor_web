from flask import Blueprint, request

from backend.services.dashboard_service import get_overview, get_traffic
from backend.utils.auth import login_required
from backend.utils.response import success

bp = Blueprint("dashboard", __name__)


@bp.get("/api/dashboard/overview")
@login_required
def overview():
    return success(**get_overview())


@bp.get("/api/dashboard/traffic")
@login_required
def traffic():
    days = request.args.get("days", 7)
    return success(**get_traffic(days))
