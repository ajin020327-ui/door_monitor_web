from backend.repositories import record_repo
from backend.utils.datetime import beijing_to_timestamp, timestamp_to_beijing


def to_filters(input_data):
    return {
        "plate_no": input_data.get("plate_no"),
        "inout_flag": input_data.get("inout_flag"),
        "group_id": input_data.get("group_id"),
        "start_ts": beijing_to_timestamp(input_data.get("start_time")) if input_data.get("start_time") else None,
        "end_ts": beijing_to_timestamp(input_data.get("end_time")) if input_data.get("end_time") else None,
        "limit": input_data.get("limit"),
    }


def query_records(input_data):
    rows = record_repo.query_records(to_filters(input_data))
    return [
        {
            "plate_no": row["plate_no"],
            "in_out_time": timestamp_to_beijing(row["in_out_time"]),
            "inout_flag": "进" if row["inout_flag"] == 0 else "出",
            "door_name": row["door_name"],
            "is_open_door": "已开闸" if row["is_open_door"] == 1 else "未开闸",
            "true_name": row["true_name"],
            "mobile": row["mobile"],
            "group_name": row["group_name"],
        }
        for row in rows
    ]


def get_export_rows(input_data):
    rows = record_repo.query_records_for_export(to_filters(input_data))
    return [
        {
            "plate_no": row["plate_no"],
            "true_name": row.get("true_name") or "",
            "mobile": row.get("mobile") or "",
            "in_out_time": timestamp_to_beijing(row["in_out_time"]),
            "inout_flag": "进" if row["inout_flag"] == 0 else "出",
            "is_open_door": "已开闸" if row["is_open_door"] == 1 else "未开闸",
            "door_name": row["door_name"],
        }
        for row in rows
    ]
