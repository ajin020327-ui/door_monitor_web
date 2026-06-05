from backend.config.db import db


def insert_snapshot(payload):
    sql = """
      INSERT INTO cam_snapshot (log_id, door_id, plate_no, capture_at, file_path, source)
      VALUES (%s, %s, %s, %s, %s, %s)
    """
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                sql,
                (
                    payload.get("log_id") or None,
                    payload.get("door_id") or None,
                    payload.get("plate_no") or None,
                    payload["capture_at"],
                    payload.get("file_path", ""),
                    payload.get("source", "manual"),
                ),
            )
            conn.commit()
            return cursor.lastrowid


def get_by_log_id(log_id):
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT * FROM cam_snapshot WHERE log_id = %s ORDER BY capture_at", (log_id,))
            return cursor.fetchall()


def get_recent_by_door(door_id, limit=5):
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT * FROM cam_snapshot WHERE door_id = %s ORDER BY capture_at DESC LIMIT %s",
                (door_id, limit),
            )
            return cursor.fetchall()


def get_by_door_and_time_range(door_id, from_ts, to_ts):
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT * FROM cam_snapshot WHERE door_id = %s AND capture_at BETWEEN %s AND %s ORDER BY capture_at",
                (door_id, from_ts, to_ts),
            )
            return cursor.fetchall()


def bind_log_id(snapshot_id, log_id):
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("UPDATE cam_snapshot SET log_id = %s WHERE id = %s", (log_id, snapshot_id))
            conn.commit()
