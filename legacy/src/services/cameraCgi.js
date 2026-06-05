// EMF85-V3021C CGI 协议客户端 —— 登录、读取配置、抓拍。
// 登录用 MD5(password)，之后 session cookie 维持，无需每次鉴权。
const crypto = require('crypto');
const http = require('http');
const { byDoor, webPort } = require('../config/cameras');

// 缓存：door_id → { sessionCookie, expiresAt }
const sessions = Object.create(null);
const SESSION_TTL = 600000; // 10 分钟，避免频繁登录

// ---------- 内部 HTTP 请求 ----------
function cgiRequest(doorId, method, path, body, timeoutMs = 8000) {
  const cfg = byDoor[doorId];
  if (!cfg || !cfg.enabled) return Promise.reject(new Error('摄像头未配置'));

  return new Promise((resolve, reject) => {
    const headers = body ? { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) } : {};
    // 附上 session cookie
    const sess = sessions[doorId];
    if (sess && sess.cookie) {
      headers['Cookie'] = sess.cookie;
    }

    const opts = {
      hostname: cfg.ip,
      port: cfg.webPort || webPort,
      path,
      method,
      headers,
      timeout: timeoutMs,
      insecureHTTPParser: true   // 摄像头固件的 charset 头有乱码，启用宽松解析
    };
    const req = http.request(opts, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        // 保存 Set-Cookie（登录成功时设备返回 session）
        const setCookie = res.headers['set-cookie'];
        if (setCookie && setCookie.length) {
          const cookieStr = setCookie.map(c => c.split(';')[0]).join('; ');
          sessions[doorId] = { cookie: cookieStr, expiresAt: Date.now() + SESSION_TTL };
        }
        resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf-8').trim(), headers: res.headers });
      });
      res.on('error', reject);
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('超时')); });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

// ---------- 登录 ----------
function md5(s) { return crypto.createHash('md5').update(s).digest('hex'); }

async function ensureLogin(doorId) {
  const cfg = byDoor[doorId];
  if (!cfg || !cfg.enabled) throw new Error('摄像头未配置');

  // 检查缓存
  const sess = sessions[doorId];
  if (sess && sess.cookie && sess.expiresAt > Date.now()) return true;

  const passwdMd5 = md5(cfg.pass);
  const body = `username=${encodeURIComponent(cfg.user)}&passwd=${passwdMd5}`;

  const res = await cgiRequest(doorId, 'POST', '/cgi-bin/login.cgi', body);
  if (res.status !== 200 || res.body !== '0') {
    sessions[doorId] = null;
    throw new Error(`登录失败 door_id=${doorId}: ${res.body}`);
  }
  return true;
}

// ---------- 公开 API ----------

/** 读取配置 key */
async function getConfig(doorId, key) {
  await ensureLogin(doorId);
  const res = await cgiRequest(doorId, 'GET', `/cgi-bin/get.cgi?key=${encodeURIComponent(key)}`);
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  try {
    return JSON.parse(res.body);
  } catch (_) {
    return res.body;
  }
}

/** 写入配置 */
async function setConfig(doorId, params) {
  await ensureLogin(doorId);
  const body = Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  const res = await cgiRequest(doorId, 'POST', '/cgi-bin/set.cgi', body);
  return res.body;
}

/** 手动抓拍（返回抓拍成功后的响应） */
async function capture(doorId) {
  await ensureLogin(doorId);
  return setConfig(doorId, { key: 'capture' });
}

/** 开闸 */
async function openGate(doorId) {
  await ensureLogin(doorId);
  return setConfig(doorId, { key: 'opengate' });
}

/** 查询本地抓拍记录（附浏览器可访问的图片 URL） */
async function queryCaptureImages(doorId, startTime, endTime, plateNumber = '') {
  await ensureLogin(doorId);
  const cfg = byDoor[doorId];
  const body = `plate_number=${encodeURIComponent(plateNumber)}&start_time=${encodeURIComponent(startTime)}&end_time=${encodeURIComponent(endTime)}`;
  const res = await cgiRequest(doorId, 'POST', '/cgi-bin/queryLocalPic.cgi', body);
  let data;
  try { data = JSON.parse(res.body); } catch (_) { data = res.body; }

  // 为本地图片路径生成浏览器可访问 URL（摄像头端口 80 直接提供静态文件）
  if (cfg && typeof data === 'object') {
    const host = `${cfg.ip}:80`;
    function attachUrls(obj) {
      if (!obj || typeof obj !== 'object') return obj;
      if (Array.isArray(obj)) return obj.map(attachUrls);
      const out = {};
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'string' && v.startsWith('/root/disk/picture/')) {
          out[k] = v;
          out[k + '_url'] = `http://${host}${v}`;
        } else {
          out[k] = attachUrls(v);
        }
      }
      return out;
    }
    data = attachUrls(data);
  }
  return data;
}

/** 获取 JPEG 快照（通过 CGI capture 后查图，或直接 GET 常见路径） */
async function getJpegSnapshot(doorId) {
  const cfg = byDoor[doorId];
  if (!cfg || !cfg.enabled) return null;

  await ensureLogin(doorId);

  // 尝试直接 GET 已知抓拍路径（capture 是异步的，不如直接用 HTTP 路径）
  const paths = [
    '/cgi-bin/get.cgi?key=snap',             // 待确认
    '/capture.jpg',
    '/snap.jpg',
  ];

  for (const p of paths) {
    try {
      const res = await cgiRequest(doorId, 'GET', p, null, 5000);
      // 如果是 binary JPEG
      if (res.status === 200 && res.body && res.body.length > 100 && res.body.charCodeAt(0) === 0xff) {
        return Buffer.from(res.body, 'binary');
      }
    } catch (_) { /* 下一个 */ }
  }

  return null;
}

/** 读取设备信息 */
async function getDeviceInfo(doorId) {
  const info = {};
  for (const key of ['device_param', 'camera_info', 'serial_param', 'network_param']) {
    try { info[key] = await getConfig(doorId, key); } catch (_) { info[key] = null; }
  }
  return info;
}

module.exports = {
  ensureLogin,
  getConfig,
  setConfig,
  capture,
  openGate,
  queryCaptureImages,
  getJpegSnapshot,
  getDeviceInfo
};
