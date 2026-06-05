from flask import Blueprint, request

from backend.services.group_service import list_doors, list_groups_simple, list_groups_with_doors, save_user_group
from backend.utils.auth import login_required
from backend.utils.response import failure, success

bp = Blueprint("groups", __name__)


@bp.get("/api/user-groups")
@login_required
def user_groups():
    return success(data=list_groups_with_doors())


@bp.post("/api/user-groups")
@login_required
def save_group():
    payload = request.get_json(silent=True) or request.form.to_dict()
    group_name = (payload.get("group_name") or "").strip()
    if not group_name:
        return failure("用户组名称不能为空")
    result = save_user_group(payload)
    return success(message="用户组新增成功" if result["created"] else "用户组更新成功")


@bp.get("/api/doors")
@login_required
def doors():
    return success(data=list_doors())


@bp.get("/get-user-groups")
@login_required
def simple_groups():
    return success(data=list_groups_simple())
