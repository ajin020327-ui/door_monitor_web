// EMF85 摄像头车牌识别 WebSocket（端口 9998）。
// 推送 JSON：{ plate_num, plate_color, plate_width, start_time, ... }
// 解析后 emit 到事件总线 → vehicle_arrival / door_state。
const { WebSocket } = require('ws');
const { byDoor, plateWsPort } = require('../config/cameras');
const eventBus = require('./cameraEventBus');

const RESTART_DELAY = 5000;
// door_id → { ws, restartTimer }
const clients = Object.create(null);

function connect(doorId) {
  const cfg = byDoor[doorId];
  if (!cfg || !cfg.enabled) return;

  if (clients[doorId] && clients[doorId].ws && clients[doorId].ws.readyState === WebSocket.OPEN) return;

  let c = clients[doorId];
  if (!c) {
    c = {};
    clients[doorId] = c;
  }

  const url = `ws://${cfg.ip}:${cfg.plateWsPort || plateWsPort}`;
  let ws;
  try {
    ws = new WebSocket(url);
  } catch (e) {
    console.warn(`[ws-plate] 连接失败 door_id=${doorId}:`, e.message);
    scheduleReconnect(doorId);
    return;
  }
  c.ws = ws;

  ws.on('open', () => {
    console.log(`[ws-plate] 已连接 door_id=${doorId} (${cfg.ip}:${cfg.plateWsPort || plateWsPort})`);
  });

  ws.on('message', (data) => {
    try {
      const str = data.toString('utf-8');
      const msg = JSON.parse(str);

      // 车牌识别结果
      if (msg.plate_num) {
        eventBus.emit('vehicle_arrival', {
          type: 'vehicle_arrival',
          door_id: doorId,
          gate: cfg.gate,
          plate_no: msg.plate_num,
          plate_color: msg.plate_color || '',
          ts: Math.floor(Date.now() / 1000),
          raw: msg
        });
      }

      // 道闸状态（如果有 relay/io 字段）
      if (msg.relay !== undefined || msg.gate_status !== undefined) {
        const open = msg.gate_status === 'open' || msg.relay === 1 || msg.relay === '1';
        eventBus.emit('door_state', {
          type: 'door_state',
          door_id: doorId,
          gate: cfg.gate,
          door_open: open,
          ts: Math.floor(Date.now() / 1000)
        });
      }
    } catch (_) { /* 非 JSON 消息或解析失败，忽略 */ }
  });

  ws.on('close', () => {
    c.ws = null;
    scheduleReconnect(doorId);
  });

  ws.on('error', (e) => {
    console.warn(`[ws-plate] 错误 door_id=${doorId}:`, e.message);
    if (c.ws === ws) { try { ws.close(); } catch (_) {} c.ws = null; }
  });
}

function scheduleReconnect(doorId) {
  const c = clients[doorId];
  if (!c) return;
  if (c.restartTimer) return;
  c.restartTimer = setTimeout(() => {
    c.restartTimer = null;
    connect(doorId);
  }, RESTART_DELAY);
}

/** 启动所有已启用摄像头的车牌监听 */
function startAll() {
  for (const doorId of Object.keys(byDoor)) {
    const c = byDoor[doorId];
    if (c && c.enabled) connect(parseInt(doorId));
  }
}

/** 停止某路 */
function stop(doorId) {
  const c = clients[doorId];
  if (c) {
    if (c.ws) { try { c.ws.close(); } catch (_) {} c.ws = null; }
    clearTimeout(c.restartTimer); c.restartTimer = null;
  }
}

module.exports = { connect, startAll, stop };
