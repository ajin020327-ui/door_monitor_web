from functools import wraps

from flask import redirect, request, session

from backend.utils.response import failure


def wants_json_response():
    accept = request.headers.get("Accept", "")
    return (
        request.path.startswith("/api/")
        or request.headers.get("X-Requested-With") == "XMLHttpRequest"
        or "application/json" in accept
    )


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if session.get("authenticated"):
            return view(*args, **kwargs)
        if wants_json_response():
            return failure("未登录", status=401, error="UNAUTHORIZED")
        return redirect("/login")

    return wrapped
