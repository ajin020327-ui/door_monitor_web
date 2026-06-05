from flask import Blueprint, request

from backend.services.vehicle_service import (
    add_car,
    batch_extend,
    batch_import,
    delete_batch,
    get_car_group,
    get_export_rows,
    get_template_buffer,
    list_kinds,
    query_car_info,
    update_car_time,
)
from backend.utils.auth import login_required
from backend.utils.export import csv_buffer
from backend.utils.response import failure, success

bp = Blueprint("vehicles", __name__)


@bp.post("/query-car-info")
@login_required
def query_car_info_route():
    payload = request.get_json(silent=True) or request.form.to_dict()
    payload.setdefault("limit", 500)
    return success(records=query_car_info(payload))


@bp.post("/export-car-info")
@login_required
def export_car_info_route():
    payload = request.get_json(silent=True) or request.form.to_dict()
    headers = [
        {"id": "true_name", "title": "车主姓名"},
        {"id": "mobile", "title": "手机号"},
        {"id": "plate_no", "title": "车牌号"},
        {"id": "begin_time", "title": "开始时间"},
        {"id": "end_time", "title": "结束时间"},
        {"id": "group_name", "title": "用户组"},
    ]
    csv_data = csv_buffer(get_export_rows(payload), headers)
    return csv_data, 200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=vehicles.csv",
    }


@bp.get("/get-kinds")
@login_required
def kinds():
    return success(kinds=list_kinds())


@bp.post("/add-car")
@login_required
def add_car_route():
    payload = request.get_json(silent=True) or request.form.to_dict()
    add_car(payload)
    return success(message="车辆添加成功")


@bp.post("/deleteBatch")
@login_required
def delete_batch_route():
    payload = request.get_json(silent=True) or request.form.to_dict(flat=False)
    plate_numbers = payload.get("plateNumbers") or payload.get("plate_numbers") or []
    if not isinstance(plate_numbers, list) or not plate_numbers:
        return failure("请提供有效的车牌号数组")
    deleted_count = delete_batch(plate_numbers)
    return success(message=f"成功删除{deleted_count}条记录", deletedCount=deleted_count)


@bp.post("/batch-extend-cars")
@login_required
def batch_extend_route():
    payload = request.get_json(silent=True) or request.form.to_dict(flat=False)
    plate_numbers = payload.get("plateNumbers") or payload.get("plate_numbers") or []
    end_time = payload.get("endTime") or payload.get("end_time")
    if not isinstance(plate_numbers, list) or not plate_numbers:
        return failure("请提供有效的车牌号列表")
    if not end_time:
        return failure("请提供有效的结束时间")
    valid = [item for item in plate_numbers if item is not None and str(item).strip()]
    if not valid:
        return failure("车牌号列表中没有有效的车牌号")
    count = batch_extend(valid, end_time)
    return success(message="批量延期成功", count=count)


@bp.post("/get-car-group")
@login_required
def get_car_group_route():
    payload = request.get_json(silent=True) or request.form.to_dict()
    plate_no = payload.get("plate_no") or payload.get("plateNo")
    if not plate_no:
        return failure("车牌号不能为空")
    return success(group_id=get_car_group(plate_no))


@bp.post("/update-car-time")
@login_required
def update_car_time_route():
    payload = request.get_json(silent=True) or request.form.to_dict()
    if not payload.get("plate_no"):
        return failure("车牌号不能为空")
    if not payload.get("begin_time") or not payload.get("end_time"):
        return failure("开始时间和结束时间都不能为空")
    count = update_car_time(payload)
    return success(message="车辆信息更新成功", count=count)


@bp.get("/download-car-template")
@login_required
def download_template_route():
    return get_template_buffer(), 200, {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": "attachment; filename=car-template.xlsx",
    }


@bp.post("/batch-import-cars")
@login_required
def batch_import_route():
    uploaded = request.files.get("file")
    if not uploaded:
        return failure("没有文件上传")
    return success(**batch_import(uploaded.read()))
