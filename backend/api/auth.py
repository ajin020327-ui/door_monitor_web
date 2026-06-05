from flask import Blueprint, redirect, render_template_string, request, session

from backend.utils.password import verify_password
from backend.utils.response import failure

bp = Blueprint("auth", __name__)

LOGIN_TEMPLATE = """
<!doctype html>
<html lang=\"zh-CN\">
  <head><meta charset=\"utf-8\"><title>登录</title></head>
  <body>
    <form method=\"post\">
      <input name=\"username\" placeholder=\"用户名\" />
      <input name=\"password\" placeholder=\"密码\" type=\"password\" />
      {% if error %}<p>{{ error }}</p>{% endif %}
      <button type=\"submit\">登录</button>
    </form>
  </body>
</html>
"""


@bp.get("/login")
def login_page():
    return render_template_string(LOGIN_TEMPLATE, error=None)


@bp.post("/login")
def login_submit():
    username = request.form.get("username", "")
    password = request.form.get("password", "")
    from flask import current_app

    if username != current_app.config["ADMIN_USERNAME"]:
        return render_template_string(LOGIN_TEMPLATE, error="用户名或密码错误")

    password_hash = current_app.config.get("ADMIN_PASSWORD_HASH", "")
    if not verify_password(password_hash, password):
        return render_template_string(LOGIN_TEMPLATE, error="用户名或密码错误")

    session["authenticated"] = True
    session["username"] = username
    return redirect("/")


@bp.get("/logout")
def logout():
    session.clear()
    return redirect("/login")


@bp.get("/api/health")
def health():
    return {"success": True, "status": "ok"}


@bp.get("/api/login")
def login_not_supported():
    return failure("请使用表单登录", status=405)
