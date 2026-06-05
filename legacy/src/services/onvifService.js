// ONVIF 服务层 + 快照/流聚合层。
//
// 快照来源优先级（EMF85-V3021C）：
//   1. RTSP + ffmpeg 抓帧（已验证可靠）
//   2. CGI HTTP 快照（/cgi-bin/get.cgi?key=snap，需先登录）
//   3. ONVIF 快照 URI（:8080）
//
// MJPEG 连续流：RTSP/ffmpeg
// 视频 WS (:9999) 保留但当前需 CGI session 前置，暂作备选路径。
const onvif = require('onvif');
const http = require('http');
const https = require('https');
const { list: cameras } = require('../config/cameras');
const eventBus = require('./cameraEventBus');
const rtspSnapshot = require('./rtspSnapshot');
const cgi = require('./cameraCgi');

// ---------- ONVIF 设备缓存 ----------
const devices = Object.create(null);

function createCam(cfg) {
  const opts = {
    hostname: cfg.ip,
    port: cfg.onvifPort || 8080,
    timeout: 10000,
    useWSSecurity: true,
    autoconnect: true
  };
  if (cfg.user) { opts.username = cfg.user; opts.password = cfg.pass; }
  const cam = new onvif.Cam(opts);
  cam.on('connect', () => {
    console.log(`[onvif] 已连接 door_id=${cfg.id} (${cfg.ip}:${cfg.onvifPort})`);
    if (devices[cfg.id]) devices[cfg.id].status = 'online';
  });
  cam.on('event', (msg) => {
    if (msg && msg.topic) parseOnvifEvent(cfg.id, msg, cfg.gate);
  });
  cam.on('warning', (msg) => console.warn(`[onvif] 警告 door_id=${cfg.id}:`, msg));
  return cam;
}

function getDevice(doorId) {
  const cfg = cameras.find(c => c.id === doorId);
  if (!cfg || !cfg.enabled) return null;
  if (!devices[doorId]) {
    devices[doorId] = { cam: createCam(cfg), status: 'connecting', cfg };
  }
  return devices[doorId];
}

function getStatus(doorId) {
  const d = devices[doorId];
  if (!d) {
    const cfg = cameras.find(c => c.id === doorId);
    return cfg && cfg.enabled ? 'unknown' : 'disabled';
  }
  return d.status;
}

// ---------- ONVIF 快照/流/回放 URI ----------

async function getSnapshotUri(doorId) {
  const dev = getDevice(doorId);
  if (!dev) return null;
  return new Promise((resolve, reject) => {
    dev.cam.getSnapshotUri({ Protocol: 'HTTP' }, (err, data) => {
      if (err) return reject(err);
      resolve((data && data.uri && data.uri.Uri) || null);
    });
  });
}

async function getStreamUri(doorId) {
  const dev = getDevice(doorId);
  if (!dev) return null;
  return new Promise((resolve, reject) => {
    dev.cam.getStreamUri({ Protocol: 'RTSP', Stream: 'RTP-Unicast' }, (err, data) => {
      if (err) return reject(err);
      resolve((data && data.uri && data.uri.MediaUri && data.uri.MediaUri.Uri) || null);
    });
  });
}

async function getReplayUri(doorId, ts) {
  const dev = getDevice(doorId);
  if (!dev) return { supported: false, reason: '设备未配置或离线' };
  return new Promise((resolve) => {
    dev.cam.getReplayUri({
      StreamSetup: { Stream: 'RTP-Unicast', Transport: { Protocol: 'RTSP' } },
      RecordingReference: {}
    }, (err, data) => {
      if (err) return resolve({ supported: false, reason: err.message || '设备不支持回放' });
      resolve({ supported: true, uri: (data && data.uri && data.uri.Uri) || null });
    });
  });
}

// ---------- 快照（多级降级） ----------

function markStatus(doorId, status) {
  if (!devices[doorId]) {
    const cfg = cameras.find(c => c.id === doorId);
    if (cfg) devices[doorId] = { cam: null, status, cfg };
    return;
  }
  devices[doorId].status = status;
}

async function fetchSnapshot(doorId) {
  const cfg = cameras.find(c => c.id === doorId);
  if (!cfg || !cfg.enabled) return null;

  // 1. RTSP + ffmpeg（已验证最可靠）
  if (cfg.rtsp) {
    try {
      const buf = await rtspSnapshot.grab(doorId, cfg.rtsp);
      if (buf && buf.length > 0) { markStatus(doorId, 'online'); return buf; }
    } catch (_) {}
  }

  // 2. CGI HTTP 快照（/cgi-bin/get.cgi?key=snap 或 /capture.jpg）
  try {
    const buf = await cgi.getJpegSnapshot(doorId);
    if (buf && buf.length > 0) { markStatus(doorId, 'online'); return buf; }
  } catch (_) {}

  // 3. ONVIF 快照 URI（:8080）
  try {
    const uri = await getSnapshotUri(doorId);
    if (uri) {
      const buf = await digestFetch(uri, cfg.user, cfg.pass, 8000);
      if (buf && buf.length > 0) { markStatus(doorId, 'online'); return buf; }
    }
  } catch (_) {}

  markStatus(doorId, 'offline');
  return null;
}

/** 订阅 MJPEG 帧：RTSP/ffmpeg 主路 */
function subscribeFrames(doorId, onFrame) {
  const cfg = cameras.find(c => c.id === doorId);
  if (!cfg || !cfg.enabled) return null;

  if (cfg.rtsp) {
    const unsub = rtspSnapshot.subscribe(doorId, cfg.rtsp, onFrame);
    if (unsub) { markStatus(doorId, 'online'); return unsub; }
  }
  return null;
}

// ---------- ONVIF 事件（仅作补充，主路是 cameraWsPlate） ----------

function parseOnvifEvent(doorId, message, gate) {
  const str = typeof message === 'string' ? message : JSON.stringify(message);
  let doorOpen;
  if (/DigitalInput/i.test(str) || /Relay/i.test(str)) {
    const m = str.match(/State:(\w+)/i) || str.match(/"State":\s*"(\w+)"/);
    if (m) doorOpen = m[1].toLowerCase() === 'true' || m[1] === '1';
  }
  if (doorOpen !== undefined) {
    eventBus.emit('door_state', {
      type: 'door_state', door_id: doorId, door_open: doorOpen, gate,
      ts: Math.floor(Date.now() / 1000)
    });
  }
}

function initEventPolling() {
  for (const c of cameras) {
    if (!c.enabled) continue;
    try { getDevice(c.id); } catch (e) {}
  }
}

// ---------- HTTP Digest 拉取 ----------

function digestFetch(url, user, pass, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const isHttps = parsed.protocol === 'https:';
    const mod = isHttps ? https : http;
    const auth = 'Basic ' + Buffer.from(user + ':' + pass).toString('base64');
    const opts = {
      hostname: parsed.hostname, port: parsed.port || (isHttps ? 443 : 80),
      path: parsed.pathname + (parsed.search || ''),
      headers: { Authorization: auth }, timeout: timeoutMs, rejectUnauthorized: false
    };
    if (isHttps) opts.agent = new https.Agent({ rejectUnauthorized: false });
    const req = mod.request(opts, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(buf);
        else reject(new Error('HTTP ' + res.statusCode));
      });
      res.on('error', reject);
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('超时')); });
    req.on('error', reject);
    req.end();
  });
}

/** 调试 emit */
function debugEmit(type, doorId, extra = {}) {
  const cfg = cameras.find(c => c.id === doorId);
  const payload = {
    type, door_id: doorId, gate: cfg ? cfg.gate : '',
    ts: Math.floor(Date.now() / 1000), ...extra
  };
  eventBus.emit(type, payload);
  return payload;
}

module.exports = {
  getDevice, getStatus,
  getSnapshotUri, getStreamUri, getReplayUri,
  fetchSnapshot, subscribeFrames,
  initEventPolling, debugEmit
};
