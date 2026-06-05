from backend.config.db import db


def list_groups():
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id, group_name FROM user_group ORDER BY group_name")
            return cursor.fetchall()
