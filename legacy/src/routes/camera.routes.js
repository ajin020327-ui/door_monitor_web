// 摄像头预览 / 事件 / 抓拍路由。
const express = require('express');
const authenticate = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const cameraService = require('../services/cameraService');
const { getReplayUri, debugEmit, subscribeFrames } = require('../services/onvifService');

const router = express.Router();

// MJPEG multipart 边界
const BOUNDARY = 'parkflowframe';

// ---- 播放信息 ----

// GET /api/camera/streams —— 所有摄像头播放地址 + 状态
router.get('/api/camera/streams', authenticate, (req, res) => {
  res.json(cameraService.getStreams());
});

// GET /api/camera/:id/snapshot —— 代理 ONVIF JPEG 快照
router.get('/api/camera/:id/snapshot', authenticate, asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const result = await cameraService.getSnapshot(id);
  if (result.offline) {
    // 离线时返回占位图，但以 200 ok 返回让 UI 知道正在轮询
    res.set('Content-Type', result.mime || 'image/png');
    res.set('X-Camera-Status', 'offline');
    res.send(result.data);
    return;
  }
  if (!result.data) {
    res.set('X-Camera-Status', 'error');
    res.status(204).end();
    return;
  }
  res.set('Content-Type', result.mime || 'image/jpeg');
  res.set('X-Camera-Status', 'online');
  res.send(result.data);
}));

// GET /api/camera/:id/stream.mjpeg —— MJPEG 连续流（multipart/x-mixed-replace）
// 浏览器把它当成一张持续刷新的图片，原生支持，流畅接近实时。
router.get('/api/camera/:id/stream.mjpeg', authenticate, (req, res) => {
  const id = parseInt(req.params.id, 10);

  res.writeHead(200, {
    'Content-Type': 'multipart/x-mixed-replace; boundary=' + BOUNDARY,
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Connection': 'close'
  });

  let writing = false;
  const onFrame = (frame) => {
    // 背压保护：上一帧还没写完就跳过这帧，避免内存堆积
    if (writing || res.writableEnded) return;
    writing = true;
    res.write('--' + BOUNDARY + '\r\n');
    res.write('Content-Type: image/jpeg\r\n');
    res.write('Content-Length: ' + frame.length + '\r\n\r\n');
    res.write(frame, () => { writing = false; });
    res.write('\r\n');
  };

  const unsubscribe = subscribeFrames(id, onFrame);

  if (!unsubscribe) {
    // 设备未配置/离线
    res.end();
    return;
  }

  // 客户端断开时取消订阅
  req.on('close', () => { if (unsubscribe) unsubscribe(); });
  res.on('error', () => { if (unsubscribe) unsubscribe(); });
});

// GET /api/camera/:id/playback?ts=1717300000 —— 回放 URI（SD 卡/NVR）
router.get('/api/camera/:id/playback', authenticate, asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const ts = parseInt(req.query.ts, 10) || Math.floor(Date.now() / 1000);
  const result = await getReplayUri(id, ts);
  res.json({ success: true, ...result });
}));

// ---- 抓拍 ----

// POST /api/events/snapshot —— 保存上传抓拍（form 文件或 base64）
router.post('/api/events/snapshot', authenticate, asyncHandler(async (req, res) => {
  const result = await cameraService.saveUploadedSnapshot(req);
  res.json(result);
}));

// ---- 调试（仅开发期，无真实摄像头时验证联动） ----

// GET /api/camera/_debug/emit?type=door_state&door_id=1&door_open=true
router.get('/api/camera/_debug/emit', authenticate, (req, res) => {
  const doorId = parseInt(req.query.door_id, 10);
  const type = req.query.type || 'door_state';
  const extra = {};
  if (req.query.door_open !== undefined) extra.door_open = req.query.door_open === 'true';
  if (req.query.plate_no) extra.plate_no = req.query.plate_no;
  const payload = debugEmit(type, doorId, extra);
  res.json({ success: true, emitted: payload });
});

// ---- 查询 ----

// GET /api/camera/record-snapshots/:logId —— 某进出记录的抓拍
router.get('/api/camera/record-snapshots/:logId', authenticate, asyncHandler(async (req, res) => {
  const logId = parseInt(req.params.logId, 10);
  const data = await cameraService.getRecordSnapshots(logId);
  res.json({ success: true, snapshots: data });
}));

// GET /api/camera/recent-plate/:doorId —— 最近识别车牌
router.get('/api/camera/recent-plate/:doorId', authenticate, asyncHandler(async (req, res) => {
  const doorId = parseInt(req.params.doorId, 10);
  const plate = await cameraService.getRecentPlateByDoor(doorId);
  res.json({ success: true, plate_no: plate || null });
}));

// ---- CGI 设备操作 ----

const { capture, openGate, getDeviceInfo, getConfig, queryCaptureImages } = require('../services/cameraCgi');

// POST /api/camera/:id/capture —— 触发摄像头抓拍
router.post('/api/camera/:id/capture', authenticate, asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const result = await capture(id);
  res.json({ success: true, result });
}));

// POST /api/camera/:id/open-gate —— 开闸
router.post('/api/camera/:id/open-gate', authenticate, asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const result = await openGate(id);
  res.json({ success: true, result });
}));

// GET /api/camera/:id/device-info —— 读取设备参数
router.get('/api/camera/:id/device-info', authenticate, asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const info = await getDeviceInfo(id);
  res.json({ success: true, info });
}));

// GET /api/camera/:id/config?key=device_param —— 读取单个 CGI 配置
router.get('/api/camera/:id/config', authenticate, asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const key = req.query.key;
  if (!key) return res.json({ success: false, error: '缺少 key 参数' });
  const data = await getConfig(id, key);
  res.json({ success: true, key, data });
}));

// GET /api/camera/:id/capture-images?start=...&end=... —— 查询抓拍记录
router.get('/api/camera/:id/capture-images', authenticate, asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { start, end, plate } = req.query;
  if (!start || !end) return res.json({ success: false, error: '缺少 start/end 参数 (YYYY-MM-DD HH:mm:ss)' });
  const result = await queryCaptureImages(id, start, end, plate || '');
  res.json({ success: true, data: result });
}));

module.exports = router;
