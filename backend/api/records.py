from flask import Blueprint, request

from backend.services.record_service import get_export_rows, query_records
from backend.utils.auth import login_required
from backend.utils.export import csv_buffer
from backend.utils.response import success

bp = Blueprint("records", __name__)


@bp.post("/query-records")
@login_required
def query_records_route():
    payload = request.get_json(silent=True) or request.form.to_dict()
    payload.setdefault("limit", 500)
    return success(data=query_records(payload))


@bp.post("/export-records")
@login_required
def export_records_route():
    payload = request.get_json(silent=True) or request.form.to_dict()
    headers = [
        {"id": "plate_no", "title": "车牌号"},
        {"id": "true_name", "title": "用户姓名"},
        {"id": "mobile", "title": "手机号"},
        {"id": "in_out_time", "title": "进出时间"},
        {"id": "inout_flag", "title": "进出状态"},
        {"id": "is_open_door", "title": "是否开闸"},
        {"id": "door_name", "title": "通道"},
    ]
    csv_data = csv_buffer(get_export_rows(payload), headers)
    return csv_data, 200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=records.csv",
    }
