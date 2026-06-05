from backend.config.db import db


def _limit(filters, default=500, maximum=2000):
    try:
        value = int(filters.get("limit") or default)
    except (TypeError, ValueError):
        value = default
    return max(1, min(value, maximum))


def _append_record_filters(where, params, filters, alias="p"):
    if filters.get("plate_no"):
        where.append(f"{alias}.plate_no LIKE %s")
        params.append(f"%{filters['plate_no']}%")
    if filters.get("start_ts") is not None:
        where.append(f"{alias}.in_out_time >= %s")
        params.append(filters["start_ts"])
    if filters.get("end_ts") is not None:
        where.append(f"{alias}.in_out_time <= %s")
        params.append(filters["end_ts"])
    if filters.get("inout_flag") not in (None, ""):
        where.append(f"{alias}.inout_flag = %s")
        params.append(int(filters["inout_flag"]))
    if filters.get("group_id") not in (None, ""):
        where.append(
            f"""
            EXISTS (
              SELECT 1 FROM user_info_group ug_filter
              WHERE ug_filter.user_id = {alias}.user_id AND ug_filter.group_id = %s
            )
            """
        )
        params.append(int(filters["group_id"]))


def query_records(filters):
    where = []
    params = []
    _append_record_filters(where, params, filters, "p")
    where_sql = " AND ".join(where) if where else "1=1"
    params.append(_limit(filters))
    query = f"""
        SELECT
          p.id as log_id,
          p.plate_no,
          p.in_out_time,
          p.inout_flag,
          p.door_id,
          p.door_name,
          p.is_open_door,
          p.in_out_pic_path,
          COALESCE(u.true_name, '') as true_name,
          COALESCE(u.mobile, '') as mobile,
          COALESCE(g.group_name, '') as group_name
        FROM (
          SELECT id, plate_no, in_out_time, inout_flag, door_id, door_name, is_open_door, in_out_pic_path, user_id
          FROM pk_inout_log p
          WHERE {where_sql}
          ORDER BY p.in_out_time DESC
          LIMIT %s
        ) p
        LEFT JOIN user_info u ON p.user_id = u.id
        LEFT JOIN user_info_group ug ON u.id = ug.user_id
        LEFT JOIN user_group g ON ug.group_id = g.id
        ORDER BY p.in_out_time DESC
    """
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, params)
            return cursor.fetchall()


def query_records_for_export(filters):
    query = """
      SELECT p.plate_no, p.in_out_time, p.inout_flag, p.door_name, p.is_open_door, u.true_name, u.mobile
      FROM pk_inout_log p LEFT JOIN user_info u ON p.user_id = u.id
    """
    where = []
    params = []
    _append_record_filters(where, params, filters, "p")
    query += " WHERE " + (" AND ".join(where) if where else "1=1")
    query += " ORDER BY p.in_out_time DESC"
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, params)
            return cursor.fetchall()
