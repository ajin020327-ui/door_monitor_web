from __future__ import annotations

from io import BytesIO

from openpyxl import Workbook, load_workbook

from backend.config.db import db
from backend.repositories import common_repo, vehicle_repo
from backend.utils.datetime import beijing_to_timestamp, timestamp_to_beijing


def format_car_row(row):
    return {
        "true_name": row.get("true_name") or "",
        "mobile": row.get("mobile") or "",
        "plate_no": row.get("plate_no") or "",
        "begin_time": timestamp_to_beijing(row.get("begin_time")) if row.get("begin_time") else "",
        "end_time": timestamp_to_beijing(row.get("end_time")) if row.get("end_time") else "",
        "group_name": row.get("group_name") or "",
    }


def query_car_info(payload):
    return [format_car_row(row) for row in vehicle_repo.query_car_info(payload)]


def get_export_rows(payload):
    return [format_car_row(row) for row in vehicle_repo.query_car_info_for_export(payload)]


def list_kinds():
    return vehicle_repo.list_kinds()


def get_car_group(plate_no):
    return vehicle_repo.get_group_id_by_plate(plate_no)


def upsert_car(conn, car_data):
    true_name = car_data["true_name"]
    mobile = car_data["mobile"]
    plate_no = car_data["plate_no"]
    group_id = car_data["group_id"]
    kind_id = car_data["kind_id"]
    begin_time = car_data["begin_time"]
    end_time = car_data["end_time"]

    user_id = vehicle_repo.find_user_id_by_mobile(conn, mobile)
    if user_id:
        vehicle_repo.update_user_name(conn, user_id, true_name)
    else:
        user_id = vehicle_repo.insert_user(conn, true_name, mobile)

    if vehicle_repo.has_group_assoc(conn, user_id):
        vehicle_repo.update_group_assoc(conn, user_id, group_id)
    else:
        vehicle_repo.insert_group_assoc(conn, user_id, group_id)

    if vehicle_repo.find_car_id_by_plate(conn, plate_no):
        vehicle_repo.update_car(conn, user_id, mobile, plate_no)
    else:
        vehicle_repo.insert_car(conn, user_id, plate_no, mobile)

    kind_name = vehicle_repo.get_kind_name(conn, kind_id)
    begin_ts = beijing_to_timestamp(begin_time)
    end_ts = beijing_to_timestamp(end_time)
    if vehicle_repo.has_user_kind(conn, user_id):
        vehicle_repo.update_user_kind(conn, user_id, kind_id, kind_name, begin_ts, end_ts)
    else:
        vehicle_repo.insert_user_kind(conn, user_id, kind_id, kind_name, begin_ts, end_ts)


def add_car(car_data):
    with db.transaction() as conn:
        upsert_car(conn, car_data)


def delete_batch(plate_numbers):
    deleted_count = 0
    with db.transaction() as conn:
        for plate_no in plate_numbers:
            if not plate_no:
                continue
            user_id = vehicle_repo.get_user_id_by_plate(conn, plate_no)
            if user_id is None:
                continue
            vehicle_repo.delete_group_assoc(conn, user_id)
            vehicle_repo.delete_user_kind(conn, user_id)
            vehicle_repo.delete_car_by_plate(conn, plate_no)
            if vehicle_repo.count_cars_by_user(conn, user_id) == 0:
                vehicle_repo.delete_user(conn, user_id)
            deleted_count += 1
    return deleted_count


def batch_extend(plate_numbers, end_time):
    end_ts = beijing_to_timestamp(end_time)
    with db.transaction() as conn:
        return vehicle_repo.batch_extend_end_time(conn, plate_numbers, end_ts)


def update_car_time(payload):
    with db.transaction() as conn:
        begin_ts = beijing_to_timestamp(payload["begin_time"])
        end_ts = beijing_to_timestamp(payload["end_time"])
        affected = vehicle_repo.update_car_time_by_plate(conn, payload["plate_no"], begin_ts, end_ts)
        group_id = payload.get("group_id")
        if group_id is not None:
            user_id = vehicle_repo.get_user_id_by_plate(conn, payload["plate_no"])
            if user_id is not None:
                if vehicle_repo.has_group_assoc(conn, user_id):
                    vehicle_repo.update_group_assoc(conn, user_id, group_id)
                elif group_id:
                    vehicle_repo.insert_group_assoc(conn, user_id, group_id)
        return affected


def get_template_buffer():
    wb = Workbook()
    ws = wb.active
    ws.title = "车辆信息"
    ws.append(["车主姓名", "手机号", "车牌号", "用户组", "收费类型", "开始时间", "结束时间"])
    ws.append(["张三", "13800138000", "京A12345", "默认用户组", "包年用户", "2024-01-01 00:00:00", "2024-12-31 23:59:59"])
    output = BytesIO()
    wb.save(output)
    return output.getvalue()


def to_date_string(value):
    if isinstance(value, str):
        return value
    if hasattr(value, "strftime"):
        return value.strftime("%Y-%m-%d %H:%M:%S")
    return str(value)


def batch_import(file_buffer):
    groups = {item["group_name"]: item["id"] for item in common_repo.list_groups()}
    kinds = {item["kind_name"]: item["id"] for item in vehicle_repo.list_kinds()}

    wb = load_workbook(filename=BytesIO(file_buffer), data_only=True)
    ws = wb[wb.sheetnames[0]]
    rows = list(ws.iter_rows(values_only=True))
    if len(rows) < 2:
        raise ValueError("文件内容为空或格式不正确")

    success_count = 0
    failure_count = 0
    failed_records = []
    for idx, record in enumerate(rows[1:], start=2):
        try:
            if not record or len(record) < 7 or any(item in (None, "") for item in record[:7]):
                raise ValueError("数据不完整")
            group_name = record[3]
            kind_name = record[4]
            if group_name not in groups:
                raise ValueError(f"未找到用户组: {group_name}")
            if kind_name not in kinds:
                raise ValueError(f"未找到收费类型: {kind_name}")
            add_car(
                {
                    "true_name": record[0],
                    "mobile": record[1],
                    "plate_no": record[2],
                    "group_id": groups[group_name],
                    "kind_id": kinds[kind_name],
                    "begin_time": to_date_string(record[5]),
                    "end_time": to_date_string(record[6]),
                }
            )
            success_count += 1
        except Exception as error:
            failure_count += 1
            failed_records.append({"row": idx, "error": str(error)})
    return {"successCount": success_count, "failureCount": failure_count, "failedRecords": failed_records}
