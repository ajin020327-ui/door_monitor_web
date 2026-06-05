// CameraPreview —— 可复用的摄像头画面组件（优先 MJPEG，失败时回退到快照轮询）。
// cfg: { id, name, gate, direction, snapshotUrl, mjpegUrl, pollMs, showGateStatus, showPlate, showControls }
import { apiPost, apiGet } from './api.js';
import { onCameraEvent } from './cameraEvents.js';

export class CameraPreview {
  constructor(cfg) {
    if (!cfg) cfg = {};
    this.id = cfg.id;
    this.name = cfg.name || ('摄像头 ' + this.id);
    this.gate = cfg.gate || '';
    this.direction = cfg.direction || 'in';
    this.snapshotUrl = cfg.snapshotUrl || ('/api/camera/' + this.id + '/snapshot');
    this.mjpegUrl = cfg.mjpegUrl || '';
    this._pollMs = cfg.pollMs || 2000;
    this.showGateStatus = cfg.showGateStatus !== false;
    this.showPlate = cfg.showPlate !== false;
    this.showControls = cfg.showControls !== false;
    this.label = cfg.label || '';

    this._status = 'connecting';
    this._doorOpen = null;
    this._plateNo = null;
    this._pollTimer = null;
    this._mode = this.mjpegUrl ? 'mjpeg' : 'snapshot';
    this._usingFallback = false;
    this._mjpegProbe = null;
    this._mjpegUrl = '';
    this._startSeq = 0;
    this._el = null;
    this._unsubs = [];
  }

  // ---- DOM ----
  _build() {
    var wrap = document.createElement('div');
    wrap.className = 'cam-preview';
    wrap.setAttribute('data-cam-id', this.id);
    wrap.style.position = 'relative';

    var view = document.createElement('div');
    view.className = 'cam-view';
    view.style.cssText = 'position:relative;width:100%;aspect-ratio:16/9;background:var(--bg);border-radius:var(--radius-sm);overflow:hidden;border:2px solid var(--border);transition:border-color var(--trans)';

    // 离线遮罩
    var overlay = document.createElement('div');
    overlay.className = 'cam-overlay';
    overlay.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(11,17,32,0.85);z-index:2;transition:opacity var(--trans);';
    overlay.innerHTML = '<span style="font-size:3rem">📷</span><span style="color:var(--text-2);margin-top:8px">摄像头离线</span>';
    wrap._overlay = overlay;

    var img = document.createElement('img');
    img.style.cssText = 'width:100%;height:100%;object-fit:cover;position:absolute;inset:0';
    img.alt = this.name;
    wrap._img = img;

    // 加载蒙层
    var loading = document.createElement('div');
    loading.className = 'cam-loading';
    loading.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(11,17,32,0.7);z-index:1;transition:opacity 0.3s';
    loading.innerHTML = '<span style="color:var(--text-2);font-size:14px">⏳ 正在连接…</span>';
    wrap._loading = loading;

    view.appendChild(img);
    view.appendChild(loading);

    // 道闸状态徽标
    var gateBadge = document.createElement('div');
    gateBadge.className = 'cam-gate-badge';
    gateBadge.style.cssText = 'position:absolute;top:8px;left:8px;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:var(--card);color:var(--text-2);z-index:3;transition:all var(--trans);display:none';
    wrap._gateBadge = gateBadge;

    // 连接状态点
    var dot = document.createElement('div');
    dot.className = 'cam-status-dot';
    dot.style.cssText = 'position:absolute;top:8px;right:8px;width:10px;height:10px;border-radius:50%;z-index:3;box-shadow:0 0 6px rgba(0,0,0,0.5);cursor:pointer';
    dot.title = '点击查看设备信息';
    var self = this;
    dot.onclick = function (e) { e.stopPropagation(); self._showDeviceInfo(); };
    wrap._dot = dot;

    view.append(gateBadge, dot);
    view.appendChild(overlay);

    // 底部信息栏
    var footer = document.createElement('div');
    footer.className = 'cam-footer';
    footer.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:6px 8px;gap:6px';

    var info = document.createElement('div');
    info.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:0';

    var label = document.createElement('span');
    label.className = 'cam-label';
    label.style.cssText = 'font-size:13px;font-weight:600;color:var(--text-1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    label.textContent = this.label || (this.gate + ' · ' + this.name);
    wrap._label = label;

    var plate = document.createElement('span');
    plate.className = 'cam-plate';
    plate.style.cssText = 'font-size:12px;color:var(--text-3);';
    plate.textContent = this._plateNo || '等待识别…';
    wrap._plate = plate;

    info.append(label, plate);
    footer.appendChild(info);

    if (this.showControls) {
      var btns = document.createElement('div');
      btns.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';

      var snapBtn = document.createElement('button');
      snapBtn.className = 'cam-ctrl-btn';
      snapBtn.innerHTML = '📸 抓拍';
      snapBtn.onclick = function () { self.takeSnapshot(); };
      btns.appendChild(snapBtn);

      var gateBtn = document.createElement('button');
      gateBtn.className = 'cam-ctrl-btn cam-ctrl-btn-gate';
      gateBtn.innerHTML = '🚪 开闸';
      gateBtn.onclick = function () { self.openGate(); };
      btns.appendChild(gateBtn);

      var fullBtn = document.createElement('button');
      fullBtn.className = 'cam-ctrl-btn';
      fullBtn.innerHTML = '⛶ 全屏';
      fullBtn.onclick = function () { self.requestFullscreen(); };
      btns.appendChild(fullBtn);

      footer.appendChild(btns);
    }

    wrap.append(view, footer);
    return wrap;
  }

  // ---- mount / unmount ----
  mount(parentEl) {
    if (typeof parentEl === 'string') parentEl = document.querySelector(parentEl);
    if (!parentEl) return this;
    this._el = this._build();
    parentEl.appendChild(this._el);

    var self = this;
    this._unsubs.push(
      onCameraEvent('door_state', function (d) { if (d.door_id === self.id) self.setDoorState(d.door_open); }),
      onCameraEvent('vehicle_arrival', function (d) { if (d.door_id === self.id) self._onVehicleArrival(d); })
    );

    this._setStatus('connecting');
    this._start();
    return this;
  }

  unmount() {
    this._stop();
    this._unsubs.forEach(function (fn) { try { fn(); } catch (_) {} });
    this._unsubs.length = 0;
    if (this._el && this._el.parentNode) this._el.parentNode.removeChild(this._el);
    this._el = null;
  }

  _start() {
    this._startSeq += 1;
    if (this._mode === 'mjpeg' && this.mjpegUrl) this._startMjpeg();
    else this._startPolling();
  }

  _stop() {
    this._startSeq += 1;
    this._stopPolling();
    if (this._mjpegProbe) {
      this._mjpegProbe.onload = null;
      this._mjpegProbe.onerror = null;
      this._mjpegProbe.src = '';
      this._mjpegProbe = null;
    }
    this._mjpegUrl = '';
    var img = this._el && this._el._img;
    if (img) { img.onload = null; img.onerror = null; img.src = ''; }
  }

  _startMjpeg() {
    var img = this._el && this._el._img;
    if (!img || !this.mjpegUrl) {
      this._switchToSnapshot();
      return;
    }
    if (this._mjpegProbe) {
      this._mjpegProbe.onload = null;
      this._mjpegProbe.onerror = null;
      this._mjpegProbe.src = '';
    }
    var self = this;
    var startSeq = this._startSeq;
    var mjpegUrl = this.mjpegUrl + '?t=' + Date.now();
    var probe = new Image();
    this._mjpegProbe = probe;
    this._mjpegUrl = mjpegUrl;
    probe.onload = function () {
      if (self._mjpegProbe !== probe || !self._el || self._startSeq !== startSeq) return;
      self._mjpegProbe = null;
      img.onload = function () {
        if (self._startSeq !== startSeq) return;
        if (self._status !== 'online') self._setStatus('online');
      };
      img.onerror = function () {
        if (self._startSeq !== startSeq) return;
        self._switchToSnapshot();
      };
      img.src = self._mjpegUrl;
    };
    probe.onerror = function () {
      if (self._mjpegProbe !== probe || self._startSeq !== startSeq) return;
      self._mjpegProbe = null;
      self._switchToSnapshot();
    };
    probe.src = mjpegUrl;
  }


  _switchToSnapshot() {
    if (this._mode === 'snapshot' && this._usingFallback) return;
    this._mode = 'snapshot';
    this._usingFallback = true;
    this._stopPolling();
    var img = this._el && this._el._img;
    if (img) img.src = '';
    this._startPolling();
  }

  // ---- 快照轮询 ----
  _startPolling() {
    if (this._pollTimer) return;
    var self = this;
    function poll() {
      if (!self._el || !document.contains(self._el)) { self._stopPolling(); return; }
      var img = self._el._img;
      if (!img) return;
      img.onload = function () {
        if (self._status !== 'online') self._setStatus('online');
      };
      img.onerror = function () {
        self._setStatus('offline');
      };
      img.src = self.snapshotUrl + '?t=' + Date.now();
    }
    poll();
    this._pollTimer = setInterval(poll, this._pollMs);
  }

  _stopPolling() {
    clearTimeout(this._pollTimer);
    this._pollTimer = null;
  }

  // ---- 状态 ----
  _setStatus(s) {
    if (this._status === s) return;
    this._status = s;
    if (!this._el) return;
    var dot = this._el._dot;
    var overlay = this._el._overlay;
    var loading = this._el._loading;
    if (loading && s !== 'connecting') {
      loading.style.opacity = '0';
      setTimeout(function () { if (loading.parentNode) loading.remove(); }, 300);
    }
    if (dot) {
      dot.style.background = { connecting: 'var(--warning)', online: 'var(--success)', offline: 'var(--danger)' }[s] || 'var(--danger)';
    }
    if (overlay) {
      if (s === 'offline') {
        overlay.style.opacity = '1';
        overlay.style.pointerEvents = 'auto';
        overlay.innerHTML = '<span class="retry-hint">🔄 点击重试</span>';
        overlay.style.cursor = 'pointer';
        var self = this;
        overlay.onclick = function () {
          self._setStatus('connecting');
          self._stop();
          self._mode = self.mjpegUrl ? 'mjpeg' : 'snapshot';
          self._usingFallback = false;
          self._start();
        };
      } else {
        overlay.style.opacity = '0';
        overlay.style.pointerEvents = 'none';
        overlay.onclick = null;
      }
    }
  }

  // ---- 道闸 ----
  setDoorState(open) {
    if (this._doorOpen === open) return;
    this._doorOpen = open;
    if (!this._el) return;
    var badge = this._el._gateBadge;
    if (!badge) return;
    badge.style.display = 'block';
    if (open) { badge.textContent = '🚧 抬杆'; badge.style.background = 'var(--success)'; badge.style.color = '#fff'; }
    else { badge.textContent = '🛑 落杆'; badge.style.background = 'var(--danger)'; badge.style.color = '#fff'; }
    setTimeout(function () { badge.style.display = 'none'; }, 5000);
  }

  _onVehicleArrival(d) {
    if (d.plate_no) { this.setPlate(d.plate_no); this._flashToast('🚗 ' + d.plate_no + (d.plate_color ? ' ' + d.plate_color : '')); }
    if (!this._el) return;
    var view = this._el.querySelector('.cam-view');
    if (!view) return;
    view.style.borderColor = 'var(--success)';
    view.classList.add('cam-flash');
    setTimeout(function () { view.style.borderColor = 'var(--border)'; view.classList.remove('cam-flash'); }, 2000);
  }

  // ---- 截图 ----
  async takeSnapshot() {
    try { await apiPost('/api/camera/' + this.id + '/capture', {}); } catch (_) {}
    var img = this._el && this._el._img;
    if (img && img.complete && img.naturalWidth) {
      try {
        var canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        var ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
        var b64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
        var r = await apiPost('/api/events/snapshot', { door_id: this.id, base64: b64, source: 'manual', capture_at: Math.floor(Date.now() / 1000) });
        if (r && r.success) console.log('[cam] 截图已存档:', r.file_path);
      } catch (_) {}
    }
  }

  async openGate() {
    if (!confirm('确认打开「' + (this.label || this.name) + '」道闸？')) return;
    try {
      var r = await apiPost('/api/camera/' + this.id + '/open-gate', {});
      if (r && r.success) { this.setDoorState(true); this._flashToast('道闸已开启'); }
      else this._flashToast('开闸失败');
    } catch (_) { this._flashToast('开闸请求失败'); }
  }

  requestFullscreen() {
    var view = this._el && this._el.querySelector('.cam-view');
    if (view) { if (view.requestFullscreen) view.requestFullscreen(); else if (view.webkitRequestFullscreen) view.webkitRequestFullscreen(); }
  }

  setPlate(plateNo) {
    this._plateNo = plateNo;
    if (this._el && this._el._plate) this._el._plate.textContent = plateNo || '等待识别…';
  }

  // ---- 设备信息 ----
  async _showDeviceInfo() {
    try {
      var r = await apiGet('/api/camera/' + this.id + '/device-info');
      if (!r || !r.success || !r.info) return;
      var info = r.info;
      var html = '<div style="font-size:12px;line-height:1.8;max-height:300px;overflow-y:auto">';
      for (var key in info) {
        if (!info[key]) continue;
        var v = typeof info[key] === 'object' ? JSON.stringify(info[key]).slice(0, 200) : String(info[key]);
        html += '<div><b style="color:var(--primary)">' + key + '</b>: <span style="color:var(--text-2)">' + v + '</span></div>';
      }
      html += '</div>';
      this._flashToast(html);
    } catch (_) {}
  }

  _flashToast(msg) {
    if (!this._el) return;
    var toast = document.createElement('div');
    toast.style.cssText = 'position:absolute;bottom:8px;left:8px;padding:4px 12px;border-radius:999px;font-size:12px;background:var(--card);color:var(--text-1);z-index:5;transition:opacity 0.3s';
    if (msg.charAt(0) === '<') { toast.innerHTML = msg; toast.style.cssText += 'max-width:90%;max-height:200px;overflow-y:auto;'; }
    else toast.textContent = msg;
    this._el.querySelector('.cam-view').appendChild(toast);
    var dur = msg.charAt(0) === '<' ? 6000 : 2000;
    setTimeout(function () { toast.style.opacity = '0'; setTimeout(function () { toast.remove(); }, 300); }, dur);
  }

  static create(cfg) { return new CameraPreview(cfg); }
}
