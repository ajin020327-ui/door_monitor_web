from backend.config.db import db


def list_groups():
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id, group_name FROM user_group ORDER BY id")
            return cursor.fetchall()


def list_groups_by_name():
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id, group_name FROM user_group ORDER BY group_name")
            return cursor.fetchall()


def list_doors():
    with db.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id, door_code, door_name FROM pk_door ORDER BY id")
            return cursor.fetchall()


def list_door_id_code(conn):
    with conn.cursor() as cursor:
        cursor.execute("SELECT id, door_code FROM pk_door")
        return cursor.fetchall()


def list_ctrl_doors(conn=None):
    if conn is None:
        with db.connection() as local:
            with local.cursor() as cursor:
                cursor.execute("SELECT door_id, group_ids FROM ctrl_door")
                return cursor.fetchall()
    with conn.cursor() as cursor:
        cursor.execute("SELECT door_id, group_ids FROM ctrl_door")
        return cursor.fetchall()


def insert_group(conn, group_name):
    with conn.cursor() as cursor:
        cursor.execute("INSERT INTO user_group (group_name) VALUES (%s)", (group_name,))
        return cursor.lastrowid


def update_group_name(conn, group_id, group_name):
    with conn.cursor() as cursor:
        cursor.execute("UPDATE user_group SET group_name = %s WHERE id = %s", (group_name, group_id))


def update_ctrl_door_group_ids(conn, door_id, group_ids_str):
    with conn.cursor() as cursor:
        cursor.execute("UPDATE ctrl_door SET group_ids = %s WHERE door_id = %s", (group_ids_str, door_id))
