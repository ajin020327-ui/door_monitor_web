from backend.config.db import db
from backend.repositories import group_repo


def list_groups_with_doors():
    groups = group_repo.list_groups()
    doors = group_repo.list_doors()
    ctrl_doors = group_repo.list_ctrl_doors()
    results = []
    for group in groups:
        allowed_ids = []
        allowed_codes = []
        allowed_names = []
        for ctrl_door in ctrl_doors:
            if not ctrl_door.get("group_ids"):
                continue
            ids = [int(item.strip()) for item in ctrl_door["group_ids"].split(",") if item.strip()]
            if group["id"] in ids:
                allowed_ids.append(ctrl_door["door_id"])
                door = next((item for item in doors if item["id"] == ctrl_door["door_id"]), None)
                if door:
                    allowed_codes.append(door["door_code"])
                    allowed_names.append(door["door_name"])
        results.append(
            {
                "id": group["id"],
                "group_name": group["group_name"],
                "allowed_door_ids": ",".join(map(str, allowed_ids)),
                "allowed_door_codes": ",".join(allowed_codes),
                "allowed_doors": ", ".join(allowed_names),
            }
        )
    return results


def list_doors():
    return group_repo.list_doors()


def list_groups_simple():
    return group_repo.list_groups_by_name()


def resolve_allowed_door_ids(payload, door_code_to_id):
    raw = payload.get("allowed_door_codes") if payload.get("allowed_door_codes") is not None else payload.get("allowed_door_ids")
    if raw in (None, ""):
        return []
    return [door_code_to_id[code.strip()] for code in str(raw).split(",") if code.strip() in door_code_to_id]


def save_user_group(payload):
    group_id = payload.get("id")
    group_name = (payload.get("group_name") or "").strip()
    with db.transaction() as conn:
        doors = group_repo.list_door_id_code(conn)
        door_code_to_id = {item["door_code"]: item["id"] for item in doors}
        allowed_door_ids = resolve_allowed_door_ids(payload, door_code_to_id)
        if group_id:
            group_repo.update_group_name(conn, int(group_id), group_name)
            target_group_id = int(group_id)
        else:
            target_group_id = group_repo.insert_group(conn, group_name)
        ctrl_doors = group_repo.list_ctrl_doors(conn)
        allowed_set = set(allowed_door_ids)
        for ctrl_door in ctrl_doors:
            current = []
            if ctrl_door.get("group_ids"):
                current = [int(item.strip()) for item in ctrl_door["group_ids"].split(",") if item.strip().isdigit()]
            should_include = ctrl_door["door_id"] in allowed_set
            has_group = target_group_id in current
            next_groups = current
            if should_include and not has_group:
                next_groups = [*current, target_group_id]
            elif not should_include and has_group:
                next_groups = [item for item in current if item != target_group_id]
            new_group_ids = ",".join(map(str, next_groups))
            if new_group_ids != (ctrl_door.get("group_ids") or ""):
                group_repo.update_ctrl_door_group_ids(conn, ctrl_door["door_id"], new_group_ids)
    return {"created": not bool(group_id)}
