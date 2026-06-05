// 道闸控制页 —— 所有通道摄像头预览 + 道闸开关 + 抓拍，支持 1/4 画面切换。
import { apiGet } from './api.js';
import { CameraPreview } from './cameraPreview.js';

var previews = [];
var streamsData = null;
var currentGate = null;
var currentLayout = 4;     // 1 | 4
var currentPage = 0;
var singleIdx = 0;
var gateLoadToken = 0;

export function initGateControl() {
  var refresh = document.getElementById('gcRefreshBtn');
  if (refresh) refresh.addEventListener('click', function () { currentPage = 0; loadGateControl(); });
}

export function startGateControl() {
  initLayoutSwitcher();
  loadGateControl();
}

export function stopGateControl() {
  gateLoadToken += 1;
  destroy();
}

// ---- 布局按钮 (1 / 4) ----
function initLayoutSwitcher() {
  var head = document.querySelector('#view-gate-control .view-head');
  if (!head) return;
  var row = head.querySelector('.gc-layout-row');
  if (!row) {
    row = document.createElement('div');
    row.className = 'gc-layout-row';
    row.style.cssText = 'display:flex;gap:6px;margin-top:8px;';
    head.appendChild(row);
  }
  renderLayoutButtons(row);
}

function renderLayoutButtons(row) {
  if (!row) return;
  row.innerHTML = '';
  [1, 4].forEach(function (n) {
    var b = document.createElement('button');
    b.className = 'btn btn-sm' + (currentLayout === n ? '' : ' btn-ghost');
    b.textContent = n + '画面';
    b.onclick = function () {
      if (currentLayout !== n) { currentLayout = n; currentPage = 0; singleIdx = 0; }
      updateLayoutButtons();
      renderAll();
    };
    row.appendChild(b);
  });
}

function updateLayoutButtons() {
  var row = document.querySelector('#view-gate-control .view-head .gc-layout-row');
  if (!row) return;
  var btns = row.querySelectorAll('button');
  [1, 4].forEach(function (n, i) {
    if (btns[i]) btns[i].className = 'btn btn-sm' + (currentLayout === n ? '' : ' btn-ghost');
  });
}

// ---- 数据加载 ----
async function loadGateControl() {
  var grid = document.getElementById('gcCamGrid');
  var tabs = document.getElementById('gcGateTabs');
  if (!grid) return;

  var loadToken = ++gateLoadToken;
  destroy();
  grid.innerHTML = '<div style="color:var(--text-2);padding:48px;text-align:center;">⏳ 加载摄像头列表…</div>';

  try {
    var d = await apiGet('/api/camera/streams');
    if (loadToken !== gateLoadToken || !grid.isConnected) return;
    if (!d || !d.success) { grid.innerHTML = '<div style="color:var(--text-3);padding:24px;">加载失败</div>'; return; }
    streamsData = d;
  } catch (_) {
    if (loadToken !== gateLoadToken || !grid.isConnected) return;
    grid.innerHTML = '<div style="color:var(--text-3);padding:24px;">加载失败</div>';
    return;
  }

  if (loadToken !== gateLoadToken || !grid.isConnected) return;

  if (tabs) {
    tabs.innerHTML = '';
    var ab = document.createElement('button');
    ab.className = 'cam-gate-tab' + (!currentGate ? ' active' : '');
    ab.textContent = '全部';
    ab.onclick = function () { currentGate = null; currentPage = 0; singleIdx = 0; renderAll(); };
    tabs.appendChild(ab);
    (streamsData.gates || []).forEach(function (g) {
      var btn = document.createElement('button');
      btn.className = 'cam-gate-tab' + (currentGate === g.gate ? ' active' : '');
      btn.textContent = g.gate;
      btn.onclick = function () { currentGate = g.gate; currentPage = 0; singleIdx = 0; renderAll(); };
      tabs.appendChild(btn);
    });
  }

  updateLayoutButtons();
  renderAll();
}

function getCurrentList() {
  if (!streamsData || !streamsData.streams) return [];
  var list = streamsData.streams.slice();
  if (currentGate) list = list.filter(function (c) { return c.gate === currentGate; });
  return list;
}

function replaceSinglePreview(cam) {
  var host = document.getElementById('gcSinglePreviewHost');
  if (!host || !cam) return;

  destroy();
  host.innerHTML = '';

  var wrap = document.createElement('div');
  wrap.style.cssText = 'flex:1;min-height:0;min-width:0;overflow:hidden;';
  host.appendChild(wrap);

  var p = new CameraPreview({
    id: cam.id, name: cam.name, gate: cam.gate, direction: cam.direction,
    snapshotUrl: cam.snapshotUrl, mjpegUrl: cam.mjpegUrl, pollMs: 2000,
    showGateStatus: true, showPlate: true, showControls: true,
    label: cam.gate + ' · ' + (cam.direction === 'in' ? '入口' : '出口') + ' · ' + cam.name
  });
  p.mount(wrap);
  previews.push(p);
}
function renderAll() {
  var list = getCurrentList();

  var grid = document.getElementById('gcCamGrid');
  if (!grid) return;
  destroy();

  if (!list.length) {
    grid.innerHTML = '<div style="color:var(--text-3);padding:24px;text-align:center;">无匹配摄像头</div>';
    return;
  }

  if (currentLayout === 1) renderSingleView(list, grid);
  else renderGridView(list, grid);
}

// ---- 1画面 ----
function renderSingleView(list, grid) {
  if (singleIdx >= list.length) singleIdx = 0;

  grid.innerHTML = '';
  grid.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0;';

  var toolbar = document.createElement('div');
  toolbar.style.cssText = 'display:flex;gap:10px;align-items:center;margin-bottom:6px;flex-shrink:0;';

  var sel = document.createElement('select');
  sel.style.cssText = 'background:var(--card-2);color:var(--text-1);border:1px solid var(--border);border-radius:6px;padding:6px 10px;font-size:13px;';
  list.forEach(function (c, i) {
    var opt = document.createElement('option');
    opt.value = i;
    opt.selected = (i === singleIdx);
    opt.textContent = c.gate + ' · ' + (c.direction === 'in' ? '入口' : '出口') + ' · ' + c.name;
    sel.appendChild(opt);
  });
  sel.onchange = function () {
    singleIdx = parseInt(sel.value, 10);
    var nextList = getCurrentList();
    if (singleIdx >= nextList.length) singleIdx = 0;
    replaceSinglePreview(nextList[singleIdx]);
  };
  toolbar.appendChild(sel);
  toolbar.innerHTML += '<span style="color:var(--text-2);font-size:12px;">' + list.length + ' 路</span>';
  grid.appendChild(toolbar);

  var host = document.createElement('div');
  host.id = 'gcSinglePreviewHost';
  host.style.cssText = 'flex:1;min-height:0;min-width:0;overflow:hidden;';
  grid.appendChild(host);

  replaceSinglePreview(list[singleIdx]);
}

// ---- 4画面 (2×2) ----
function renderGridView(list, grid) {
  var perPage = 4;
  var totalPages = Math.ceil(list.length / perPage);
  if (currentPage >= totalPages) currentPage = 0;

  var start = currentPage * perPage;
  var toShow = list.slice(start, start + perPage);

  grid.innerHTML = '';
  grid.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0;';

  if (totalPages > 1) grid.appendChild(buildPager(totalPages, list.length));

  var g = document.createElement('div');
  g.className = 'gc-inner-grid';
  g.style.cssText = 'display:grid;grid-template-columns:repeat(2, 1fr);grid-template-rows:repeat(2, 1fr);gap:8px;flex:1;min-height:0;';
  grid.appendChild(g);

  toShow.forEach(function (cam) {
    var wrapper = document.createElement('div');
    wrapper.style.cssText = 'min-width:0;min-height:0;overflow:hidden;';
    g.appendChild(wrapper);
    var p = new CameraPreview({
      id: cam.id, name: cam.name, gate: cam.gate, direction: cam.direction,
      snapshotUrl: cam.snapshotUrl, mjpegUrl: cam.mjpegUrl, pollMs: 2000,
      showGateStatus: true, showPlate: true, showControls: true
    });
    p.mount(wrapper);
    previews.push(p);
  });

  for (var i = toShow.length; i < perPage; i++) {
    var d = document.createElement('div');
    d.style.cssText = 'background:var(--bg-elevated);border-radius:var(--radius-sm);border:1px dashed var(--border);min-height:0;';
    g.appendChild(d);
  }

  if (totalPages > 1) grid.appendChild(buildPager(totalPages, list.length));
}

function buildPager(totalPages, total) {
  var pager = document.createElement('div');
  pager.style.cssText = 'display:flex;justify-content:center;align-items:center;gap:16px;padding:6px 0;flex-shrink:0;';

  var prev = document.createElement('button');
  prev.className = 'btn btn-sm btn-ghost';
  prev.textContent = '◀ 上一页';
  prev.disabled = currentPage === 0;
  prev.onclick = function () { if (currentPage > 0) { currentPage--; renderAll(); } };
  pager.appendChild(prev);

  var info = document.createElement('span');
  info.style.cssText = 'color:var(--text-2);font-size:13px;';
  info.textContent = '第 ' + (currentPage + 1) + '/' + totalPages + ' 页（共 ' + total + ' 路）';
  pager.appendChild(info);

  var next = document.createElement('button');
  next.className = 'btn btn-sm btn-ghost';
  next.textContent = '下一页 ▶';
  next.disabled = currentPage >= totalPages - 1;
  next.onclick = function () { if (currentPage < totalPages - 1) { currentPage++; renderAll(); } };
  pager.appendChild(next);

  return pager;
}

function destroy() {
  previews.forEach(function (p) { try { p.unmount(); } catch (_) {} });
  previews.length = 0;
}
