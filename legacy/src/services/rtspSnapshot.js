// 持续从 RTSP 流解码 MJPEG，内存保留"最新一帧"并向订阅者推送每一帧。
// 每路摄像头一个常驻 ffmpeg 进程，多客户端共享：
//  - grab(): 取最新单帧（截图、表单抓拍、记录抓拍）
//  - subscribe(): MJPEG 连续流端点用，每帧实时回调
const { spawn } = require('child_process');
const { ffmpegPath } = require('../config/cameras');

// MJPEG 帧边界：每张 JPEG 以 FF D8 开头、FF D9 结尾
const SOI = Buffer.from([0xff, 0xd8]);
const EOI = Buffer.from([0xff, 0xd9]);

const OUTPUT_FPS = 12;         // 常驻进程输出帧率（流畅预览）
const IDLE_TIMEOUT = 30000;    // 超过此时长无人订阅/取帧则关闭进程
const RESTART_DELAY = 3000;    // 进程异常退出后的重启延迟

// doorId → { proc, latest, lastAccess, buf, subscribers:Set, idleChecker, restartTimer, rtspUrl }
const workers = Object.create(null);

function startWorker(doorId, rtspUrl) {
  let w = workers[doorId];
  if (!w) {
    w = { proc: null, latest: null, lastAccess: Date.now(), buf: Buffer.alloc(0), subscribers: new Set(), rtspUrl };
    workers[doorId] = w;
  }
  w.rtspUrl = rtspUrl;
  w.lastAccess = Date.now();
  if (w.proc) return w;

  const args = [
    '-rtsp_transport', 'tcp',
    '-i', rtspUrl,
    '-an',                       // 丢弃音频
    '-r', String(OUTPUT_FPS),
    '-q:v', '5',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    'pipe:1'
  ];

  let proc;
  try {
    proc = spawn(ffmpegPath, args, { windowsHide: true });
  } catch (e) {
    console.warn('[rtsp] ffmpeg 启动失败 door_id=' + doorId + ':', e.message);
    return w;
  }
  w.proc = proc;

  proc.stdout.on('data', (chunk) => {
    w.buf = Buffer.concat([w.buf, chunk]);
    extractFrames(doorId, w);
  });
  proc.stderr.on('data', () => {}); // 丢弃日志噪音

  const onExit = () => {
    if (w.proc === proc) {
      w.proc = null;
      w.buf = Buffer.alloc(0);
      // 仍有订阅者或最近被访问 → 延迟重启
      if (w.subscribers.size > 0 || Date.now() - w.lastAccess < IDLE_TIMEOUT) {
        clearTimeout(w.restartTimer);
        w.restartTimer = setTimeout(() => startWorker(doorId, w.rtspUrl), RESTART_DELAY);
      }
    }
  };
  proc.on('close', onExit);
  proc.on('error', (e) => {
    console.warn('[rtsp] ffmpeg 错误 door_id=' + doorId + ':', e.message);
    onExit();
  });

  if (!w.idleChecker) {
    w.idleChecker = setInterval(() => {
      // 无订阅者且超时无 grab 访问 → 回收
      if (w.subscribers.size === 0 && Date.now() - w.lastAccess > IDLE_TIMEOUT && w.proc) {
        try { w.proc.kill('SIGKILL'); } catch (_) {}
        w.proc = null;
        clearInterval(w.idleChecker);
        w.idleChecker = null;
      }
    }, 10000);
  }

  return w;
}

// 从累积缓冲里提取所有完整 JPEG 帧；更新 latest 并推送给订阅者
function extractFrames(doorId, w) {
  let buf = w.buf;
  while (true) {
    const start = buf.indexOf(SOI);
    if (start === -1) {
      if (buf.length > 5 * 1024 * 1024) buf = Buffer.alloc(0);
      break;
    }
    const end = buf.indexOf(EOI, start + 2);
    if (end === -1) {
      // 末帧未完整：保留从 start 开始
      if (start > 0) buf = buf.slice(start);
      break;
    }
    const frame = buf.slice(start, end + 2);
    w.latest = frame;
    // 推送给所有订阅者
    if (w.subscribers.size > 0) {
      for (const cb of w.subscribers) {
        try { cb(frame); } catch (_) {}
      }
    }
    buf = buf.slice(end + 2);
  }
  w.buf = buf;
}

/**
 * 取最新单帧 JPEG（启动进程，等待首帧最多 8s）。
 * @returns {Promise<Buffer|null>}
 */
function grab(doorId, rtspUrl) {
  const w = startWorker(doorId, rtspUrl);
  w.lastAccess = Date.now();
  if (w.latest) return Promise.resolve(w.latest);
  return new Promise((resolve) => {
    const deadline = Date.now() + 8000;
    const check = () => {
      if (w.latest) return resolve(w.latest);
      if (Date.now() > deadline) return resolve(null);
      setTimeout(check, 150);
    };
    check();
  });
}

/**
 * 订阅每一帧（MJPEG 流端点用）。
 * @param {function(Buffer)} onFrame 每帧回调
 * @returns {function} 取消订阅
 */
function subscribe(doorId, rtspUrl, onFrame) {
  const w = startWorker(doorId, rtspUrl);
  w.lastAccess = Date.now();
  w.subscribers.add(onFrame);
  // 立即把当前最新帧推给新订阅者，避免开头黑屏
  if (w.latest) { try { onFrame(w.latest); } catch (_) {} }
  return () => {
    const ww = workers[doorId];
    if (ww) ww.subscribers.delete(onFrame);
  };
}

/** 停止某路常驻进程 */
function stop(doorId) {
  const w = workers[doorId];
  if (w) {
    if (w.proc) { try { w.proc.kill('SIGKILL'); } catch (_) {} w.proc = null; }
    if (w.idleChecker) { clearInterval(w.idleChecker); w.idleChecker = null; }
    if (w.restartTimer) { clearTimeout(w.restartTimer); }
    w.subscribers.clear();
  }
}

module.exports = { grab, subscribe, stop };
