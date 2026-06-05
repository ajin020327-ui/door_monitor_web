// WebSocket 事件客户端（单例）—— 连接 /api/camera/events，自动重连，
// 向订阅者派发 door_state / vehicle_arrival 事件。
let ws = null;
let reconnectTimer = null;
let attempt = 0;
let connected = false;

const listeners = Object.create(null); // { 'door_state': [fn, ...], 'vehicle_arrival': [...] }

function connect() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;

  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = `${protocol}//${location.host}/api/camera/events`;

  try {
    ws = new WebSocket(url);
  } catch (_) {
    scheduleReconnect();
    return;
  }

  ws.onopen = () => {
    console.log('[cameraEvents] 已连接');
    connected = true;
    attempt = 0;
  };

  ws.onmessage = (msg) => {
    try {
      const data = JSON.parse(msg.data);
      if (data && data.type && listeners[data.type]) {
        listeners[data.type].forEach(fn => { try { fn(data); } catch (_) {} });
      }
      // 也通知通配 '*' 监听者
      if (listeners['*']) {
        listeners['*'].forEach(fn => { try { fn(data); } catch (_) {} });
      }
    } catch (_) { /* 忽略解析错误 */ }
  };

  ws.onclose = () => {
    connected = false;
    scheduleReconnect();
  };

  ws.onerror = () => {
    connected = false;
    ws.close();
  };
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  const delay = Math.min(1000 * Math.pow(2, attempt), 30000);
  attempt++;
  console.log(`[cameraEvents] ${delay}ms 后重连 (第${attempt}次)`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delay);
}

/** 订阅事件类型；返回取消订阅函数 */
export function onCameraEvent(type, fn) {
  if (!listeners[type]) listeners[type] = [];
  listeners[type].push(fn);
  return () => {
    const arr = listeners[type];
    if (arr) {
      const idx = arr.indexOf(fn);
      if (idx !== -1) arr.splice(idx, 1);
    }
  };
}

/** 是否已连接 */
export function isConnected() {
  return connected;
}

/** 初始化连接（由 main.js 调用一次） */
export function initCameraEvents() {
  connect();
}

/** 手动断开 */
export function disconnectCameraEvents() {
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (ws) { ws.onclose = null; ws.close(); ws = null; }
  connected = false;
  attempt = 0;
}
