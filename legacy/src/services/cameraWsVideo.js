// EMF85 摄像头原生视频流（端口 9999）。
// 非标准 WebSocket！是原始 TCP 连接，服务端直接推二进制帧：
//   字节0:  opcode (0x82 = binary frame)
//   字节1:  length_flag
//      bit7=0 → length = length_flag
//      length_flag==126 → 后续2字节 uint16 BE 为 length
//      length_flag==127 → 后续8字节 uint64 BE 为 length
// payload = JPEG（无 WebSocket masking，因为这是 server→client）
//
// 上层接口与 rtspSnapshot 一致：subscribe(doorId, onFrame) / grab(doorId)
const net = require('net');
const { byDoor, videoWsPort } = require('../config/cameras');

const SOI = Buffer.from([0xff, 0xd8]);
const IDLE_TIMEOUT = 30000;

// door_id → { socket, latest, buf, subscribers:Set, idleChecker, restartTimer }
const workers = Object.create(null);

function startWorker(doorId) {
  const cfg = byDoor[doorId];
  if (!cfg || !cfg.enabled) return null;

  let w = workers[doorId];
  if (!w) {
    w = { latest: null, buf: Buffer.alloc(0), lastAccess: Date.now(), subscribers: new Set() };
    workers[doorId] = w;
  }
  w.lastAccess = Date.now();

  // 已有活跃连接
  if (w.socket && !w.socket.destroyed) return w;

  const port = cfg.videoWsPort || videoWsPort;

  const sock = new net.Socket();
  sock.setTimeout(15000);
  w.socket = sock;

  sock.connect(port, cfg.ip, () => {
    console.log(`[video] 已连接 door_id=${doorId} (${cfg.ip}:${port})`);
    w.restartDelay = 3000;
  });

  sock.on('data', (chunk) => {
    w.buf = Buffer.concat([w.buf, chunk]);
    // 解析帧头 → 提取 payload
    parseFrames(doorId, w);
  });

  sock.on('timeout', () => console.warn(`[video] 超时 door_id=${doorId}`));
  sock.on('close', () => {
    w.socket = null; w.buf = Buffer.alloc(0);
    if (w.subscribers.size > 0 || Date.now() - w.lastAccess < IDLE_TIMEOUT) {
      const delay = w.restartDelay || 3000;
      w.restartDelay = Math.min((w.restartDelay || 3000) * 2, 30000);
      clearTimeout(w.restartTimer);
      w.restartTimer = setTimeout(() => startWorker(doorId), delay);
    }
  });
  sock.on('error', (e) => {
    console.warn(`[video] 错误 door_id=${doorId}:`, e.message);
    if (w.socket === sock) { try { sock.destroy(); } catch (_) {} w.socket = null; }
  });

  if (!w.idleChecker) {
    w.idleChecker = setInterval(() => {
      if (w.subscribers.size === 0 && Date.now() - w.lastAccess > IDLE_TIMEOUT && w.socket) {
        try { w.socket.destroy(); } catch (_) {} w.socket = null;
        clearInterval(w.idleChecker); w.idleChecker = null;
      }
    }, 10000);
  }

  return w;
}

// 从缓冲中解析帧：读取 2+N 字节头 → payload → 提取 JPEG
function parseFrames(doorId, w) {
  while (w.buf.length >= 2) {
    const opcode = w.buf[0];
    const flag   = w.buf[1];
    let len = flag & 0x7f; // 低 7 位

    if (len === 126) {
      if (w.buf.length < 4) return; // 需要更多数据
      len = w.buf.readUInt16BE(2);
      w.buf = w.buf.slice(4);
    } else if (len === 127) {
      if (w.buf.length < 10) return;
      // 64-bit length in BE: hi<<32 | lo. 帧通常 <5MB，直接用 Number 安全。
      const hi = w.buf.readUInt32BE(2);
      const lo = w.buf.readUInt32BE(6);
      len = hi * 0x100000000 + lo;
      w.buf = w.buf.slice(10);
    } else {
      w.buf = w.buf.slice(2);
    }

    if (len > 10 * 1024 * 1024) {
      // 异常大帧，丢弃缓冲区避免 OOM
      w.buf = Buffer.alloc(0);
      return;
    }
    if (w.buf.length < len) return; // payload 未完整，等待更多数据

    const payload = w.buf.slice(0, len);
    w.buf = w.buf.slice(len);

    // payload 本身可能是纯 JPEG 或多段 — 提取所有完整 JPEG
    extractJpegs(w, payload);
  }
}

// 从一段 payload 数据中提取所有完整 JPEG 帧
function extractJpegs(w, data) {
  let idx = 0;
  while (true) {
    const soi = data.indexOf(SOI, idx);
    if (soi === -1) break;
    const eoi = data.indexOf(Buffer.from([0xff, 0xd9]), soi + 2);
    if (eoi === -1) break;
    const frame = data.slice(soi, eoi + 2);
    w.latest = frame;
    if (w.subscribers.size > 0) {
      for (const cb of w.subscribers) {
        try { cb(frame); } catch (_) {}
      }
    }
    idx = eoi + 2;
  }
}

// ---- 公开 API ----

function grab(doorId) {
  const w = startWorker(doorId);
  if (!w) return Promise.resolve(null);
  w.lastAccess = Date.now();
  if (w.latest) return Promise.resolve(w.latest);
  return new Promise((resolve) => {
    const deadline = Date.now() + 8000;
    (function poll() {
      if (w.latest) return resolve(w.latest);
      if (Date.now() > deadline) return resolve(null);
      setTimeout(poll, 150);
    })();
  });
}

function subscribe(doorId, onFrame) {
  const w = startWorker(doorId);
  if (!w) return null;
  w.lastAccess = Date.now();
  w.subscribers.add(onFrame);
  if (w.latest) { try { onFrame(w.latest); } catch (_) {} }
  return () => { if (workers[doorId]) workers[doorId].subscribers.delete(onFrame); };
}

function stop(doorId) {
  const w = workers[doorId];
  if (w) {
    if (w.socket) { try { w.socket.destroy(); } catch (_) {} w.socket = null; }
    clearTimeout(w.idleChecker); w.idleChecker = null;
    clearTimeout(w.restartTimer);
    w.subscribers.clear();
  }
}

module.exports = { grab, subscribe, stop };
