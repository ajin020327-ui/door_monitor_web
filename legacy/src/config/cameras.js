// 摄像头配置唯一来源 —— 读取 cameras.json + .env 凭证，
// 导出扁平化清单（按 door_id 索引）与按门分组结构。
const path = require('path');
const fs = require('fs');

const rootDir = path.resolve(__dirname, '..', '..');
const cfgPath = path.join(rootDir, 'cameras.json');

let raw;
try {
  raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
} catch (_) {
  console.warn('[cameras] cameras.json 缺失或格式错误，摄像头功能将不可用');
  raw = { gates: [] };
}

// 全局默认端口（EMF85-V3021C）
const webPort     = raw.webPort     || 8000;   // CGI 管理页面
const onvifPort   = raw.onvifPort   || 8080;   // ONVIF SOAP
const videoWsPort = raw.videoWsPort || 9999;   // 实时视频 WebSocket
const plateWsPort = raw.plateWsPort || 9998;   // 车牌识别 WebSocket
const rtspTemplate = raw.rtspTemplate || 'rtsp://{ip}/stream_main';

function buildRtsp(tpl, cfg) {
  return tpl
    .replace(/\{ip\}/g, cfg.ip)
    .replace(/\{user\}/g, cfg.user || '')
    .replace(/\{pass\}/g, cfg.pass || '')
    .replace(/\{port\}/g, cfg.rtspPort || 554);
}

function load() {
  const flat = [];
  const byDoor = Object.create(null);
  const gates = [];

  for (const g of (raw.gates || [])) {
    const gateCams = [];
    for (const c of (g.cameras || [])) {
      const ip = (c.ip || '').trim();
      const user = process.env.CAMERA_USER || 'admin';
      const pass = process.env.CAMERA_PASS || '123456';
      const entry = {
        id:       c.door_id,
        name:     c.name,
        ip,
        gate:     g.gate,
        direction: c.direction || 'in',
        user,
        pass,
        webPort:     c.webPort     || webPort,      // CGI 管理（8000）
        onvifPort:   c.onvifPort   || onvifPort,    // ONVIF（8080）
        videoWsPort: c.videoWsPort || videoWsPort,  // 实时视频 WS（9999）
        plateWsPort: c.plateWsPort || plateWsPort,  // 车牌 WS（9998）
        rtsp: ip ? (c.rtsp || buildRtsp(rtspTemplate, { ip, user, pass, rtspPort: c.rtspPort })) : '',
        enabled: ip.length > 0
      };
      flat.push(entry);
      byDoor[c.door_id] = entry;
      gateCams.push(entry);
    }
    gates.push({ gate: g.gate, cameras: gateCams });
  }

  return { flat, byDoor, gates };
}

const { flat, byDoor, gates } = load();

module.exports = {
  list: flat,
  byDoor,
  gates,
  snapshotPollMs: parseInt(process.env.SNAPSHOT_POLL_MS, 10) || 2000,
  webPort, onvifPort, videoWsPort, plateWsPort,
  ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg'
};
