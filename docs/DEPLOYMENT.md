# 部署指南（Deployment）

目标：Windows + Python Flask + Vue 3 单端口部署，waitress 作为生产 WSGI，开机自启用 .bat / .vbs 链路。

> 旧 Node/Express + PM2 方案见 `legacy/`，仅作对照参考，不再使用。

---

## 0. 前置依赖

1. Python 3.11 或以上（`py -3 --version` 能输出版本）。
2. Node.js（LTS），用于一次性 build 前端产物。
3. ffmpeg，必须能在命令行执行 `ffmpeg -version`。可写绝对路径到 `.env` 的 `FFMPEG_PATH`。
4. MySQL：现有 `pk_box` 库可访问。

---

## 1. 配置文件

项目根目录创建：

### 1.1 `.env`

参考 `.env.example`：

```env
SECRET_KEY=用 python -c "import secrets;print(secrets.token_hex(32))" 生成
SESSION_COOKIE_SECURE=false           # 上 HTTPS 后改为 true

ADMIN_USERNAME=admin
ADMIN_PASSWORD_HASH=                  # 见下方生成命令

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=...
DB_NAME=pk_box

CAMERA_USER=admin
CAMERA_PASS=change-me
FFMPEG_PATH=ffmpeg
SNAPSHOT_POLL_MS=2000

BIND_HOST=0.0.0.0
BIND_PORT=3001
WAITRESS_THREADS=8
```

生成新的管理员密码哈希（任选其一）：

```powershell
py -c "from werkzeug.security import generate_password_hash;print(generate_password_hash('你的密码'))"
py -c "import bcrypt;print(bcrypt.hashpw(b'你的密码', bcrypt.gensalt()).decode())"
```

旧版（Node bcryptjs）生成的 `$2a$/$2b$/$2y$` 哈希可直接沿用，登录时自动识别。

### 1.2 `cameras.json`

放在项目根目录，示例结构：

```json
{
  "webPort": 8000,
  "onvifPort": 8080,
  "videoWsPort": 9999,
  "plateWsPort": 9998,
  "rtspTemplate": "rtsp://{ip}/stream_main",
  "gates": [
    {
      "gate": "北门",
      "cameras": [
        { "door_id": 1, "name": "北门入口", "direction": "in",  "ip": "192.168.1.10" },
        { "door_id": 2, "name": "北门出口", "direction": "out", "ip": "192.168.1.11" }
      ]
    }
  ]
}
```

`ip` 为空的相机会被标记为 `disabled`，不会发起 RTSP/WS。

---

## 2. 一次性安装与构建

第一次部署或拉取代码后，运行根目录的 `start_server.bat`，它会：

1. 如果 `frontend/dist/index.html` 不存在，自动 `npm install` + `npm run build`。
2. 创建 `.venv` 虚拟环境。
3. 安装 `backend/requirements.txt` 依赖。
4. 启动 waitress 监听 `0.0.0.0:3001`。

也可以手动执行：

```powershell
cd frontend
npm install
npm run build
cd ..

py -3 -m venv .venv
.venv\Scripts\activate
py -3 -m pip install -r backend\requirements.txt

py -3 -m backend.serve
```

---

## 3. 开机自启（Windows）

将 `start_server_silent.vbs` 放入 `任务计划程序` 或 `shell:startup`：

1. Win+R 输入 `shell:startup`，把 `start_server_silent.vbs` 的快捷方式拖进去。
2. 双击 .vbs 也可立即启动，不会弹黑窗。
3. 进程崩溃时不会自动拉起；若需要强保活，建议用 nssm 把 `py -3 -m backend.serve` 注册成 Windows 服务（运行账户使用普通用户，遵循最小权限）。

---

## 4. 升级流程

```powershell
git pull
cd frontend && npm install && npm run build && cd ..
.venv\Scripts\activate
py -3 -m pip install -r backend\requirements.txt
# 然后重启 start_server.bat 进程
```

waitress 是同步 WSGI，没有热重载；升级必须重启。

---

## 5. 日常运维

| 任务 | 命令 |
|---|---|
| 查看进程 | `tasklist /fi "imagename eq python.exe"` |
| 停止 | `taskkill /im python.exe /f`（仅一个 Python 进程时） |
| 端口占用 | `netstat -ano | findstr :3001` |
| 数据库连接测试 | 登录后到 `/settings`，「测试连接」 |
| 摄像头快照测试 | 登录后到 `/gate-control`，看 MJPEG/snapshot |
| 实时事件测试 | `/gate-control` 右上角「事件总线」状态 |

后端日志直接走 stdout：`start_server.bat` 在前台时可以直接看，挂后台时可以把 `py -3 -m backend.serve` 输出重定向到 `logs/app.log`。

---

## 6. 反向代理（可选）

如果要上 HTTPS，建议在前面挂一层 Nginx/Caddy/IIS：

- WebSocket：`/api/camera/events` 需要 `Upgrade` 透传。
- 静态资源：`/`、`/assets/...` 都让 Flask 处理即可（也可让 Nginx 直接服务 `frontend/dist`）。
- MJPEG：`/api/camera/<id>/stream.mjpeg` 长连接，关闭代理 buffer：`proxy_buffering off;`。

---

## 7. 不要做的事

- 不要再用 SYSTEM 高权运行进程，普通用户即可。
- 不要把 `.env`、`cameras.json`、`db-config.json` 入库。
- 不要禁用 `login_required`，所有 `/api/*` 必须保留鉴权。
- 不要直接修改 `legacy/` 内的 Node 代码作为线上来源。

---

## 8. 故障排查速查

| 现象 | 检查项 |
|---|---|
| 启动报 `ModuleNotFoundError: backend` | 必须从项目根目录运行：`py -3 -m backend.serve`，不要 `cd backend && python serve.py` |
| 启动报 `Working outside of application context` | `backend/run.py` 的 `app_context` 是否被破坏；摄像头 ingest 是否在 app context 内启动 |
| `/api/dashboard/overview` 401 | 未登录或 Session Cookie 被屏蔽（跨域时浏览器 SameSite） |
| MJPEG 黑屏 | ffmpeg 是否可执行；`FFMPEG_PATH` 是否正确；RTSP URL 是否能在 VLC 打开 |
| `/api/camera/events` 立即 1008 关闭 | 未登录或 Cookie 未带上，先登录 |
| 抓拍/开闸超时 | 摄像头 CGI 凭证错误或网络不通；登录后 `/api/camera/<id>/device-info` 自检 |
