from backend.config.db import db


def count_vehicles():
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) AS c FROM user_car")
            return cursor.fetchone()["c"]


def count_doors():
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) AS c FROM pk_door")
            return cursor.fetchone()["c"]


def count_groups():
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) AS c FROM user_group")
            return cursor.fetchone()["c"]


def flow_rows(start_ts, end_ts):
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT in_out_time, inout_flag FROM pk_inout_log WHERE in_out_time >= %s AND in_out_time <= %s",
                (start_ts, end_ts),
            )
            return cursor.fetchall()


def current_in_count(since_ts, max_ms=2500):
    sql = f"""
    SELECT /*+ MAX_EXECUTION_TIME({int(max_ms)}) */ COUNT(*) AS c FROM (
      SELECT p.plate_no
      FROM pk_inout_log p
      JOIN (
        SELECT plate_no, MAX(in_out_time) AS mt
        FROM pk_inout_log
        WHERE in_out_time >= %s
        GROUP BY plate_no
      ) latest ON p.plate_no = latest.plate_no AND p.in_out_time = latest.mt
      WHERE p.inout_flag = 0 AND p.in_out_time >= %s
      GROUP BY p.plate_no
    ) t
    """
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(sql, (since_ts, since_ts))
            return cursor.fetchone()["c"]


def recent_records(limit=8):
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT plate_no, in_out_time, inout_flag, door_name FROM pk_inout_log ORDER BY id DESC LIMIT %s",
                (limit,),
            )
            return cursor.fetchall()
