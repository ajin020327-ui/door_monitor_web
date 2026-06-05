// 进程入口：创建 HTTP 服务器（WebSocket 需要），挂载 Express 应用。
const http = require('http');
const { WebSocketServer } = require('ws');
const app = require('./app');
const { port } = require('./config');
const { initEventPolling } = require('./services/onvifService');
const eventBus = require('./services/cameraEventBus');
const plateWs = require('./services/cameraWsPlate');

// 用 http.createServer 包装 app，以便 WebSocket 与 Express 共享端口
const server = http.createServer(app);

// WebSocket —— 摄像头事件推送
const wss = new WebSocketServer({ server, path: '/api/camera/events' });

wss.on('connection', (ws) => {
  console.log('[ws] 客户端已连接');

  // 转发事件总线到该客户端
  function onEvent(data) {
    if (ws.readyState === ws.OPEN) {
      try { ws.send(JSON.stringify(data)); } catch (_) { /* 忽略发送失败 */ }
    }
  }

  eventBus.on('door_state', onEvent);
  eventBus.on('vehicle_arrival', onEvent);

  ws.on('close', () => {
    console.log('[ws] 客户端断开');
    eventBus.off('door_state', onEvent);
    eventBus.off('vehicle_arrival', onEvent);
  });

  ws.on('error', () => { /* 静默 */ });
});

server.listen(port, () => {
  console.log(`服务器运行在 http://localhost:${port}`);

  // 启动 ONVIF 事件 + 车牌识别 WebSocket 监听
  initEventPolling();
  plateWs.startAll();
});
