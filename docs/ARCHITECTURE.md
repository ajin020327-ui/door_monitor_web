# 车辆道闸平台 · 架构设计（Vehicle Gate Platform）

> 本项目已从 Node/Express + EJS 全面重写为 **Python Flask + Vue 3** 架构。
> 旧 Node 实现已归档在 `legacy/` 目录，仅作历史参考。
> 业务接入的硬件方仍为同款相机/数据库（`pk_box`），表结构未变。

---

## 1. 技术栈

| 层 | 选型 |
|---|---|
| 后端 | Python 3.11+、Flask 3、flask-sock、PyMySQL、waitress（Windows 生产 WSGI） |
| 前端 | Vue 3 + Vite + Element Plus + Pinia + Vue Router |
| 部署 | 单端口，Flask 同时托管 API、Vue 静态产物、WebSocket、MJPEG |
| 摄像头 | RTSP + ffmpeg（默认）；CGI 兜底；ONVIF 端口不强依赖 |
| 实时事件 | `/api/camera/events` WebSocket，Session Cookie 鉴权 |

---

## 2. 目录结构

```
parking-system/
├── backend/
│   ├── app.py               # Flask 应用工厂，注册路由、SPA、错误处理
│   ├── run.py               # 开发入口（debug=true）
│   ├── serve.py             # 生产入口（waitress）
│   ├── requirements.txt
│   ├── api/                 # Blueprint：auth/dashboard/records/vehicles/groups/settings/camera
│   ├── services/            # 业务逻辑：dashboard/record/vehicle/group/settings/camera/...
│   ├── repositories/        # 纯 SQL：dashboard/record/vehicle/group/camera/common
│   ├── config/              # 应用配置 + cameras.json 加载 + PyMySQL 封装
│   ├── ws/                  # event_bus / browser_events / camera_ingest / extensions
│   └── utils/               # auth、datetime、export、password、response、errors
├── frontend/
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── src/
│       ├── App.vue / main.js / router/ / layouts/
│       ├── views/           # 8 个业务页面 + LoginView
│       ├── components/camera/CameraPreviewCard.vue
│       ├── composables/useCameraEvents.js
│       └── services/api.js + response.js
├── docs/                    # 本文档 + 部署文档
├── cameras.json             # 不入库
├── .env / .env.example
├── start_server.bat         # Windows 启动入口
├── start_server_silent.vbs  # Windows 静默自启脚本
└── legacy/                  # 旧 Node/Express 实现，归档保留
```

---

## 3. 后端关键路径

### 3.1 应用启动
- `backend/app.py::create_app` 注册 Blueprint、错误处理、SPA fallback、`/snapshots/<path>`、`/assets/<path>`。
- `backend/run.py` 创建 app，在 app context 中调用 `start_all()` 拉起摄像头 WebSocket 拉流线程，再 `app.run` 走 Flask 内置 server。
- `backend/serve.py` 使用 waitress 作为生产 WSGI，环境变量 `BIND_HOST` / `BIND_PORT` / `WAITRESS_THREADS` 控制运行参数。

### 3.2 鉴权
- Session Cookie。`backend/utils/auth.py::login_required` 装饰所有 API 路由；未登录访问 `/api/...` 或 `Accept: application/json` 返回 401，否则 302 到 `/login`。
- `/login` 表单提交后 `backend/utils/password.py::verify_password` 同时支持新生成的 Werkzeug 哈希与旧 bcryptjs 哈希（`$2a$/$2b$/$2y$`），便于无痛迁移。

### 3.3 数据库
- `backend/config/db.py::Database` 封装 PyMySQL，提供 `connection()` 上下文管理器和 `transaction()` 事务包装。
- 仓库层（`backend/repositories/*.py`）仅写 SQL，所有时间戳沿用旧表的秒级 Unix 时间戳，时区统一在 `backend/utils/datetime.py` 处理（北京 UTC+8）。

### 3.4 摄像头链路
- `backend/services/rtsp_snapshot.py` 常驻 ffmpeg 子进程，从 SOI/EOI 切 JPEG，缓存最新帧 + 多订阅者分发；空闲 30s 自动结束。
- `backend/services/onvif_service.py` 抓快照优先 RTSP，失败再走 CGI HTTP；维护 `online/offline` 状态。
- `backend/services/camera_cgi.py` 完整 CGI 客户端：login → get/set config、capture、open_gate、device-info、query_capture_images、JPEG snapshot。
- `backend/ws/camera_ingest.py` 在启动时缓存 `cameras.json` 配置，后台线程连接相机 `ws://{ip}:{plateWsPort}`，把车牌事件归一化成 `vehicle_arrival` / `door_state` 推到事件总线。

### 3.5 实时事件总线
- `backend/ws/event_bus.py` 使用每订阅者一个 bounded `Queue(100)`；publish 时若队列满则丢弃最旧消息，避免慢消费者拖死生产者。
- `backend/ws/browser_events.py` 暴露 `/api/camera/events`，先校验 `session.authenticated`，未登录直接 `close(1008, unauthorized)`。

---

## 4. 前端关键路径

### 4.1 路由
- 单页应用，`createWebHistory()`；公共布局 `AppLayout.vue`，包含侧边栏 + Header。
- 路由表：`/dashboard`、`/records`、`/gate-control`、`/reports`、`/vehicles`、`/groups`、`/settings`、`/login`。

### 4.2 API 调用
- `frontend/src/services/api.js` axios 实例 `withCredentials: true`；401 自动跳 `/login`。
- 旧的 `/query-records`、`/query-car-info`、`/save-config` 等非 `/api` 前缀路径在 `vite.config.js` 的 dev proxy 中显式列出，生产期由 Flask 同源直发。

### 4.3 摄像头预览
- `CameraPreviewCard.vue` MJPEG 直出 `<img>`，错误时降级为 `snapshot?t=ts` 轮询。
- 接收事件 prop：`vehicle_arrival` 更新最近车牌、`door_state` 更新开闸/落杆 tag。
- 抓拍/开闸调用对应 REST 接口。

### 4.4 实时事件
- `composables/useCameraEvents.js` 自动连接 `/api/camera/events`，3s 重试；事件保留最近 50 条，跨组件复用。
- `GateControlView.vue` 同时显示卡片与事件表格。

---

## 5. 数据库（沿用旧表）

| 表 | 用途 |
|---|---|
| `user_info` / `user_car` | 车主与车辆，多车一人 |
| `user_group` / `user_info_group` | 用户组（一人一组） |
| `user_kind` / `user_info_kind` | 收费类型与有效期（秒级时间戳） |
| `pk_inout_log` | 进出流水 |
| `pk_door` / `ctrl_door` | 闸机通道及放行用户组（`group_ids` 逗号字符串） |
| `cam_snapshot` | 抓拍快照记录 |

注意：所有时间统一使用秒级 Unix 时间戳，北京时间在工具层加 8 小时偏移。

---

## 6. 配置项（`.env`）

| Key | 说明 |
|---|---|
| `SECRET_KEY` | Flask Session 签名密钥 |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD_HASH` | 管理员账号，哈希支持 bcrypt 或 Werkzeug |
| `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | MySQL 连接 |
| `CAMERA_USER` / `CAMERA_PASS` | 摄像头 CGI 凭证 |
| `FFMPEG_PATH` | ffmpeg 可执行路径 |
| `SNAPSHOT_POLL_MS` | 快照轮询间隔（前端使用） |
| `BIND_HOST` / `BIND_PORT` | waitress 监听 |
| `WAITRESS_THREADS` | waitress 线程数 |

`.env` 与 `cameras.json`、`db-config.json` 均已加入 `.gitignore`。

---

## 7. 安全基线

- Session：HttpOnly + SameSite=Lax，生产请配 HTTPS 并设置 `SESSION_COOKIE_SECURE=true`。
- 密码哈希：迁移期兼容旧 bcryptjs；新建议使用 Werkzeug `generate_password_hash`。
- 摄像头：CGI/RTSP 流量限制在内网；外部仅暴露 Flask 单端口。
- WebSocket：`/api/camera/events` 强制 session 校验。
- 数据库密码：仅写入服务器 `.env`，不入库，不进日志。

---

## 8. 与 legacy/ 的关系

- `legacy/` 保留旧 Node/Express、EJS、PM2 等实现，仅用作对照参考；不再修改、不再部署。
- 一旦真实环境验证完毕，可在后续清理阶段直接删除该目录。
