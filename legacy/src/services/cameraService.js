// Camera service —— 编排：/streams 组装、保存上传抓拍、查询记录抓拍。
const path = require('path');
const fs = require('fs');
const { list: cameras, gates, byDoor } = require('../config/cameras');
const { getPool } = require('../config/db');
const repo = require('../repositories/camera.repo');
const onvif = require('./onvifService');

// 保存目录（静态目录，前端可直接 <img src="/snapshots/...">）
const publicDir = path.resolve(__dirname, '..', '..', 'public');

// ---------- API 函数 ----------

/** GET /api/camera/streams —— 返回所有摄像头的播放信息 */
function getStreams() {
  const rows = cameras.map(c => ({
    id: c.id,
    name: c.name,
    gate: c.gate,
    direction: c.direction,
    status: c.enabled ? onvif.getStatus(c.id) : 'disabled',
    snapshotUrl: c.enabled ? `/api/camera/${c.id}/snapshot` : null,
    mjpegUrl: c.enabled ? `/api/camera/${c.id}/stream.mjpeg` : null,  // 连续流（主用）
    webrtcUrl: null,   // 预留，MediaMTX 就绪后填入 WHEP 地址
    hlsUrl: null        // 预留
  }));
  return { success: true, streams: rows, gates };
}

/** GET /api/camera/:id/snapshot —— 代理获取 ONVIF JPEG */
async function getSnapshot(id) {
  const c = byDoor[id];
  if (!c || !c.enabled) {
    // 返回占位图（深色背景 + 文字，base64 PNG 不依赖外部资源）
    const img = path.join(publicDir, 'img', 'placeholder.png');
    if (fs.existsSync(img)) return { data: fs.readFileSync(img), mime: 'image/png' };
    return { data: generatePlaceholder(id, c && c.name), mime: 'image/png' };
  }
  const buf = await onvif.fetchSnapshot(id);
  if (!buf) return { data: null, mime: 'image/png', offline: true };
  return { data: buf, mime: 'image/jpeg', offline: false };
}

/** POST /api/events/snapshot —— 保存前端上传的抓拍（含表单/手动） */
async function saveUploadedSnapshot(req) {
  const db = getPool();
  if (!db) throw new Error('DB 不可用');

  const { log_id, door_id, plate_no, capture_at } = req.body || {};

  let filePath = '';
  // 处理两种来源：文件上传 或 base64
  if (req.files && req.files.snapshot) {
    const file = req.files.snapshot;
    const dateDir = formatDate(new Date());
    const dir = path.join(publicDir, 'snapshots', dateDir);
    fs.mkdirSync(dir, { recursive: true });
    const fname = `cam${door_id || 0}_${Date.now()}${path.extname(file.name) || '.jpg'}`;
    const dest = path.join(dir, fname);
    await file.mv(dest);
    filePath = `snapshots/${dateDir}/${fname}`;
  } else if (req.body && req.body.base64) {
    const dateDir = formatDate(new Date());
    const dir = path.join(publicDir, 'snapshots', dateDir);
    fs.mkdirSync(dir, { recursive: true });
    const fname = `cam${door_id || 0}_${Date.now()}.jpg`;
    const dest = path.join(dir, fname);
    const buf = Buffer.from(req.body.base64, 'base64');
    fs.writeFileSync(dest, buf);
    filePath = `snapshots/${dateDir}/${fname}`;
  }

  const capAt = parseInt(capture_at, 10) || Math.floor(Date.now() / 1000);

  const id = await repo.insertSnapshot(db, {
    log_id: log_id || null,
    door_id: door_id || null,
    plate_no: plate_no || null,
    capture_at: capAt,
    file_path: filePath,
    source: req.body ? (req.body.source || 'manual') : 'manual'
  });

  return { success: true, id, file_path: filePath };
}

/** 查询某进出记录的抓拍 */
async function getRecordSnapshots(logId) {
  const db = getPool();
  if (!db) return [];
  return repo.getByLogId(db, logId);
}

/** 最近通过某门的记录（包含车牌），供视频卡底部显示 */
async function getRecentPlateByDoor(doorId) {
  const db = getPool();
  if (!db) return null;
  const snaps = await repo.getRecentByDoor(db, doorId, 1);
  if (snaps.length && snaps[0].plate_no) return snaps[0].plate_no;
  // 降级：从 pk_inout_log 查最近一条
  try {
    const [rows] = await db.query(
      'SELECT plate_no, in_out_time FROM pk_inout_log WHERE door_id = ? ORDER BY in_out_time DESC LIMIT 1',
      [doorId]
    );
    return rows.length ? rows[0].plate_no : null;
  } catch (_) { return null; }
}

// ---------- 内部工具 ----------
function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/** 生成占位图：深色背景 + 文字 "摄像头 X 离线" */
function generatePlaceholder(doorId, name) {
  // 简洁 SVG → PNG 思路复杂，这里返回最小占位标识
  // 实际使用中若 public/img/placeholder.png 不存在，前端 CSS 会显示离线遮罩
  const label = name || `摄像头 ${doorId}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
    <rect width="640" height="360" fill="#111a2e"/>
    <text x="320" y="160" text-anchor="middle" fill="#6b7892" font-size="24" font-family="sans-serif">${label}</text>
    <text x="320" y="200" text-anchor="middle" fill="#4f8cf7" font-size="16" font-family="sans-serif">摄像头离线 / 未配置 IP</text>
  </svg>`;
  return Buffer.from(svg);
}

module.exports = {
  getStreams,
  getSnapshot,
  saveUploadedSnapshot,
  getRecordSnapshots,
  getRecentPlateByDoor
};
