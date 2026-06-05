from backend.config.db import db


def _limit(filters, default=500, maximum=2000):
    try:
        value = int(filters.get("limit") or default)
    except (TypeError, ValueError):
        value = default
    return max(1, min(value, maximum))


def _append_vehicle_filters(where, params, filters):
    if filters.get("true_name"):
        where.append("u.true_name LIKE %s")
        params.append(f"%{filters['true_name']}%")
    if filters.get("plate_no"):
        where.append("c.plate_no LIKE %s")
        params.append(f"%{filters['plate_no']}%")
    if filters.get("group_id") not in (None, ""):
        where.append(
            """
            EXISTS (
              SELECT 1 FROM user_info_group ug_filter
              WHERE ug_filter.user_id = c.user_id AND ug_filter.group_id = %s
            )
            """
        )
        params.append(int(filters["group_id"]))


def query_car_info(filters):
    where = ["c.plate_no IS NOT NULL", "c.plate_no <> ''"]
    params = []
    _append_vehicle_filters(where, params, filters)
    params.append(_limit(filters))
    query = f"""
      SELECT
        u.true_name,
        c.mobile,
        c.plate_no,
        k.begin_time,
        k.end_time,
        g.group_name
      FROM (
        SELECT c.id, c.user_id, c.mobile, c.plate_no
        FROM user_car c
        LEFT JOIN user_info u ON c.user_id = u.id
        WHERE {" AND ".join(where)}
        ORDER BY c.plate_no
        LIMIT %s
      ) c
      LEFT JOIN user_info u ON c.user_id = u.id
      LEFT JOIN user_info_kind k ON u.id = k.user_id
      LEFT JOIN user_info_group ug ON u.id = ug.user_id
      LEFT JOIN user_group g ON ug.group_id = g.id
      ORDER BY c.plate_no
    """
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, params)
            return cursor.fetchall()


def query_car_info_for_export(filters):
    query = """
      SELECT
        u.true_name,
        c.mobile,
        c.plate_no,
        k.begin_time,
        k.end_time,
        g.group_name
      FROM user_info u
      LEFT JOIN user_car c ON u.id = c.user_id
      LEFT JOIN user_info_kind k ON u.id = k.user_id
      LEFT JOIN user_info_group ug ON u.id = ug.user_id
      LEFT JOIN user_group g ON ug.group_id = g.id
    """
    where = ["c.plate_no IS NOT NULL", "c.plate_no <> ''"]
    params = []
    _append_vehicle_filters(where, params, filters)
    query += " WHERE " + " AND ".join(where)
    query += " ORDER BY c.plate_no"
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, params)
            return cursor.fetchall()


def list_kinds():
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id, kind_name FROM user_kind WHERE is_sync = 0 ORDER BY kind_name")
            return cursor.fetchall()


def find_user_id_by_mobile(conn, mobile):
    with conn.cursor() as cursor:
        cursor.execute("SELECT id FROM user_info WHERE mobile = %s", (mobile,))
        row = cursor.fetchone()
        return row["id"] if row else None


def update_user_name(conn, user_id, true_name):
    with conn.cursor() as cursor:
        cursor.execute("UPDATE user_info SET true_name = %s WHERE id = %s", (true_name, user_id))


def insert_user(conn, true_name, mobile):
    with conn.cursor() as cursor:
        cursor.execute("INSERT INTO user_info (true_name, mobile) VALUES (%s, %s)", (true_name, mobile))
        return cursor.lastrowid


def delete_user(conn, user_id):
    with conn.cursor() as cursor:
        cursor.execute("DELETE FROM user_info WHERE id = %s", (user_id,))


def has_group_assoc(conn, user_id):
    with conn.cursor() as cursor:
        cursor.execute("SELECT id FROM user_info_group WHERE user_id = %s", (user_id,))
        return cursor.fetchone() is not None


def update_group_assoc(conn, user_id, group_id):
    with conn.cursor() as cursor:
        cursor.execute("UPDATE user_info_group SET group_id = %s WHERE user_id = %s", (group_id, user_id))


def insert_group_assoc(conn, user_id, group_id):
    with conn.cursor() as cursor:
        cursor.execute("INSERT INTO user_info_group (user_id, group_id) VALUES (%s, %s)", (user_id, group_id))


def delete_group_assoc(conn, user_id):
    with conn.cursor() as cursor:
        cursor.execute("DELETE FROM user_info_group WHERE user_id = %s", (user_id,))


def get_group_id_by_plate(plate_no):
    sql = """
      SELECT ug.group_id
      FROM user_car uc
      JOIN user_info_group ug ON uc.user_id = ug.user_id
      WHERE uc.plate_no = %s
    """
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(sql, (plate_no,))
            row = cursor.fetchone()
            return row["group_id"] if row else ""


def find_car_id_by_plate(conn, plate_no):
    with conn.cursor() as cursor:
        cursor.execute("SELECT id FROM user_car WHERE plate_no = %s", (plate_no,))
        row = cursor.fetchone()
        return row["id"] if row else None


def get_user_id_by_plate(conn, plate_no):
    with conn.cursor() as cursor:
        cursor.execute("SELECT user_id FROM user_car WHERE plate_no = %s", (plate_no,))
        row = cursor.fetchone()
        return row["user_id"] if row else None


def update_car(conn, user_id, mobile, plate_no):
    with conn.cursor() as cursor:
        cursor.execute("UPDATE user_car SET user_id = %s, mobile = %s WHERE plate_no = %s", (user_id, mobile, plate_no))


def insert_car(conn, user_id, plate_no, mobile):
    with conn.cursor() as cursor:
        cursor.execute("INSERT INTO user_car (user_id, plate_no, mobile) VALUES (%s, %s, %s)", (user_id, plate_no, mobile))


def delete_car_by_plate(conn, plate_no):
    with conn.cursor() as cursor:
        cursor.execute("DELETE FROM user_car WHERE plate_no = %s", (plate_no,))


def count_cars_by_user(conn, user_id):
    with conn.cursor() as cursor:
        cursor.execute("SELECT COUNT(*) AS count FROM user_car WHERE user_id = %s", (user_id,))
        return cursor.fetchone()["count"]


def get_kind_name(conn, kind_id):
    with conn.cursor() as cursor:
        cursor.execute("SELECT kind_name FROM user_kind WHERE id = %s", (kind_id,))
        row = cursor.fetchone()
        return row["kind_name"] if row else ""


def has_user_kind(conn, user_id):
    with conn.cursor() as cursor:
        cursor.execute("SELECT id FROM user_info_kind WHERE user_id = %s", (user_id,))
        return cursor.fetchone() is not None


def update_user_kind(conn, user_id, kind_id, kind_name, begin_ts, end_ts):
    with conn.cursor() as cursor:
        cursor.execute(
            "UPDATE user_info_kind SET kind_id = %s, kind_name = %s, begin_time = %s, end_time = %s, region_ids = 1 WHERE user_id = %s",
            (kind_id, kind_name, begin_ts, end_ts, user_id),
        )


def insert_user_kind(conn, user_id, kind_id, kind_name, begin_ts, end_ts):
    with conn.cursor() as cursor:
        cursor.execute(
            "INSERT INTO user_info_kind (user_id, kind_id, kind_name, begin_time, end_time, region_ids) VALUES (%s, %s, %s, %s, %s, 1)",
            (user_id, kind_id, kind_name, begin_ts, end_ts),
        )


def delete_user_kind(conn, user_id):
    with conn.cursor() as cursor:
        cursor.execute("DELETE FROM user_info_kind WHERE user_id = %s", (user_id,))


def batch_extend_end_time(conn, plate_numbers, end_ts):
    placeholders = ",".join(["%s"] * len(plate_numbers))
    sql = f"""
      UPDATE user_info_kind uik
      JOIN user_car uc ON uik.user_id = uc.user_id
      SET uik.end_time = %s
      WHERE uc.plate_no IN ({placeholders})
    """
    with conn.cursor() as cursor:
        cursor.execute(sql, [end_ts, *plate_numbers])
        return cursor.rowcount


def update_car_time_by_plate(conn, plate_no, begin_ts, end_ts):
    sql = """
      UPDATE user_info_kind uik
      JOIN user_car uc ON uik.user_id = uc.user_id
      SET uik.begin_time = %s, uik.end_time = %s
      WHERE uc.plate_no = %s
    """
    with conn.cursor() as cursor:
        cursor.execute(sql, (begin_ts, end_ts, plate_no))
        return cursor.rowcount
