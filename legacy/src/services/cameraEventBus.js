// 摄像头事件总线 —— 一个简单 EventEmitter。
// ONVIF 订阅、DB 轮询、WS 调试触发器都向这里 emit；
// WebSocket 层订阅它向浏览器广播。
const EventEmitter = require('events');

const bus = new EventEmitter();
bus.setMaxListeners(64); // 足够多路摄像头 + 多个 WS 客户端

// 统一事件结构：{ type, door_id, door_open?(bool), plate_no?, ts }
module.exports = bus;
