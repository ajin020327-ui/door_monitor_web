from flask import Blueprint, current_app, redirect, render_template_string, request, session

from backend.utils.password import verify_password
from backend.utils.response import failure

bp = Blueprint("auth", __name__)

LOGIN_TEMPLATE = """
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>登录 - Door Monitor</title>
    <style>
      :root {
        --bg: #0f172a;
        --surface: #ffffff;
        --text: #1f2937;
        --muted: #64748b;
        --primary: #2563eb;
        --line: #d9e2ec;
        font-family: Inter, "Segoe UI", "Microsoft YaHei", Arial, sans-serif;
      }
      * { box-sizing: border-box; }
      body {
        min-height: 100vh;
        margin: 0;
        display: grid;
        grid-template-columns: minmax(360px, 520px) 1fr;
        background:
          linear-gradient(140deg, rgba(15, 23, 42, 0.96), rgba(30, 41, 59, 0.92)),
          var(--bg);
      }
      .panel {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 48px;
        background: var(--surface);
      }
      .card {
        width: 100%;
        max-width: 380px;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 28px;
      }
      .mark {
        width: 34px;
        height: 34px;
        display: grid;
        place-items: center;
        border-radius: 8px;
        background: var(--primary);
        color: #ffffff;
        font-weight: 800;
      }
      .brand strong {
        display: block;
        color: var(--text);
        font-size: 15px;
        line-height: 20px;
      }
      .brand span {
        color: var(--muted);
        font-size: 12px;
      }
      h1 {
        margin: 0;
        color: var(--text);
        font-size: 28px;
        line-height: 1.2;
      }
      .subtitle {
        margin: 8px 0 22px;
        color: var(--muted);
        font-size: 14px;
      }
      label {
        display: block;
        margin-bottom: 8px;
        color: #334155;
        font-size: 13px;
        font-weight: 650;
      }
      input {
        width: 100%;
        height: 42px;
        margin-bottom: 16px;
        padding: 0 12px;
        border: 1px solid var(--line);
        border-radius: 8px;
        color: var(--text);
        font-size: 14px;
        outline: none;
      }
      input:focus {
        border-color: var(--primary);
        box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14);
      }
      button {
        width: 100%;
        height: 42px;
        border: 0;
        border-radius: 8px;
        background: var(--primary);
        color: #ffffff;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
      }
      button:hover {
        background: #1d4ed8;
      }
      .error {
        margin: 0 0 14px;
        padding: 10px 12px;
        border: 1px solid #fecaca;
        border-radius: 8px;
        background: #fef2f2;
        color: #b91c1c;
        font-size: 13px;
      }
      .visual {
        min-height: 100%;
        padding: 56px;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        color: #ffffff;
        background:
          linear-gradient(180deg, transparent, rgba(15, 23, 42, 0.72)),
          repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.08) 0 1px, transparent 1px 54px);
      }
      .visual h2 {
        max-width: 620px;
        margin: 0;
        font-size: 40px;
        line-height: 1.12;
      }
      .visual p {
        max-width: 560px;
        margin: 14px 0 0;
        color: #cbd5e1;
      }
      @media (max-width: 860px) {
        body { grid-template-columns: 1fr; }
        .visual { display: none; }
      }
    </style>
  </head>
  <body>
    <main class="panel">
      <section class="card">
        <div class="brand">
          <div class="mark">D</div>
          <div>
            <strong>Door Monitor</strong>
            <span>Vehicle Gate Platform</span>
          </div>
        </div>
        <h1>登录</h1>
        <p class="subtitle">进入车辆道闸管理后台。</p>
        {% if error %}<p class="error">{{ error }}</p>{% endif %}
        <form method="post">
          <label for="username">用户名</label>
          <input id="username" name="username" placeholder="请输入用户名" autocomplete="username">
          <label for="password">密码</label>
          <input id="password" name="password" placeholder="请输入密码" type="password" autocomplete="current-password">
          <button type="submit">登录</button>
        </form>
      </section>
    </main>
    <aside class="visual">
      <h2>车辆道闸监控与通行管理</h2>
      <p>统一查看摄像头预览、通行记录、车辆权限和报表数据。</p>
    </aside>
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
