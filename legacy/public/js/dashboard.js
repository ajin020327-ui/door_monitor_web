// 仪表盘：指标卡（数字翻转）、SVG 图表、最近记录、15s 轮询、摄像头预览。
import { apiGet } from './api.js';
import { groupedBarChart } from './charts.js';
import { CameraPreview } from './cameraPreview.js';

let timer = null;
let camPreviews = [];
let camGridLoadToken = 0;

export function initDashboard() {
  const refresh = document.getElementById('dashRefresh');
  if (refresh) refresh.addEventListener('click', load);
}

// 进入仪表盘视图时开始轮询；离开时停止（由 router 调用）
export function startDashboard() {
  load();
  if (timer) clearInterval(timer);
  timer = setInterval(load, 15000);
  initCamGrid();
}
export function stopDashboard() {
  if (timer) { clearInterval(timer); timer = null; }
  camGridLoadToken += 1;
  destroyCamGrid();
}

function setVal(id, val) {
  const el = document.getElementById(id);
  if (!el || el.textContent === String(val)) return;
  el.textContent = val;
  el.classList.remove('flip');
  void el.offsetWidth; // 重启动画
  el.classList.add('flip');
}

function setTrend(id, today, yesterday) {
  const el = document.getElementById(id);
  if (!el) return;
  const diff = today - yesterday;
  if (diff > 0) { el.className = 'm-trend up'; el.textContent = `↑ 较昨日 +${diff}`; }
  else if (diff < 0) { el.className = 'm-trend down'; el.textContent = `↓ 较昨日 ${diff}`; }
  else { el.className = 'm-trend flat'; el.textContent = '→ 与昨日持平'; }
}

async function load() {
  try {
    const d = await apiGet('/api/dashboard/overview');
    if (!d || !d.success) return;
    const s = d.stats;

    setVal('mv-vehicles', s.totalVehicles);
    setVal('mv-currentin', s.currentIn == null ? '—' : s.currentIn);
    setVal('mv-todayin', s.todayIn);
    setVal('mv-todayout', s.todayOut);
    setVal('mv-doors', s.totalDoors);
    setVal('mv-groups', s.totalGroups);
    setTrend('mt-todayin', s.todayIn, s.yesterdayIn);
    setTrend('mt-todayout', s.todayOut, s.yesterdayOut);

    const badge = document.getElementById('navBadgeCurrentIn');
    if (badge) badge.textContent = s.currentIn == null ? '—' : s.currentIn;
    const gBadge = document.getElementById('navBadgeGroups');
    if (gBadge) gBadge.textContent = s.totalGroups;

    groupedBarChart(
      document.getElementById('hourlyChart'),
      d.hourly.map((h) => ({ label: String(h.hour).padStart(2, '0'), in: h.in, out: h.out })),
      { height: 220 }
    );
    groupedBarChart(
      document.getElementById('weeklyChart'),
      d.daily.map((x) => ({ label: x.date, in: x.in, out: x.out })),
      { height: 200 }
    );

    renderRecent(d.recent);
  } catch (error) {
    /* 静默：轮询失败不打扰用户 */
  }
}

function renderRecent(list) {
  const box = document.getElementById('recentList');
  if (!box) return;
  box.innerHTML = '';
  if (!list || !list.length) {
    box.innerHTML = '<div class="chart-empty">暂无记录</div>';
    return;
  }
  list.forEach((r) => {
    const item = document.createElement('div');
    item.className = 'recent-item';

    const left = document.createElement('div');
    const plate = document.createElement('div');
    plate.className = 'plate';
    plate.textContent = r.plate_no || '-';
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = `${r.in_out_time}  ·  ${r.door_name || '-'}`;
    left.append(plate, meta);

    const flag = document.createElement('span');
    flag.className = `tag flag ${r.inout_flag === '进' ? 'tag-in' : 'tag-out'}`;
    flag.textContent = r.inout_flag;

    item.append(left, flag);
    box.appendChild(item);
  });
}

// ---- 摄像头预览网格（全部摄像头，无分组/方向过滤） ----

async function initCamGrid() {
  const grid = document.getElementById('camGrid');
  if (!grid) return;

  const loadToken = ++camGridLoadToken;
  destroyCamGrid();

  try {
    const d = await apiGet('/api/camera/streams');
    if (loadToken !== camGridLoadToken || !grid.isConnected) return;
    if (!d || !d.success) { grid.innerHTML = ''; return; }

    grid.innerHTML = '';
    for (const cam of d.streams) {
      const p = new CameraPreview({
        id: cam.id, name: cam.name, gate: cam.gate, direction: cam.direction,
        snapshotUrl: cam.snapshotUrl, mjpegUrl: cam.mjpegUrl, pollMs: 2000,
        showGateStatus: true, showPlate: true, showControls: false
      });
      const wrapper = document.createElement('div');
      grid.appendChild(wrapper);
      p.mount(wrapper);
      camPreviews.push(p);
    }
  } catch (_) {
    if (loadToken !== camGridLoadToken || !grid.isConnected) return;
    grid.innerHTML = '<div style="color:var(--text-3);padding:12px;">摄像头数据加载失败</div>';
  }
}

function destroyCamGrid() {
  camPreviews.forEach(p => { try { p.unmount(); } catch (_) {} });
  camPreviews.length = 0;
  const grid = document.getElementById('camGrid');
  if (grid) grid.innerHTML = '';
}
