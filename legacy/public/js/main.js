// 唯一入口：装配外壳（路由/时钟/顶栏）与各功能模块。
// type="module" 默认 defer，执行时 DOM 已就绪。每个 init 内部自检元素是否存在，
// 因此首页与设置页共用本入口、互不干扰。
import { initRouter, navigate } from './router.js';
import { initDashboard } from './dashboard.js';
import { initReports } from './reports.js';
import { initRecords } from './records.js';
import { initCars } from './cars.js';
import { initGroups } from './groups.js';
import { initSettings } from './settings.js';
import { toast } from './toast.js';
import { initCameraEvents } from './cameraEvents.js';
import { initGateControl } from './gateControl.js';

// 所有模态框右上角的 × 统一关闭其所在模态框
function initModalCloseButtons() {
  document.querySelectorAll('.close-modal').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const modal = e.target.closest('.modal');
      if (modal) modal.classList.add('hidden');
    });
  });
}

// 顶栏实时时钟
function initClock() {
  const el = document.getElementById('clock');
  if (!el) return;
  const pad = (n) => String(n).padStart(2, '0');
  const tick = () => {
    const d = new Date();
    el.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  tick();
  setInterval(tick, 1000);
}

// 顶栏：移动端菜单、全局搜索、车辆入场、通知
function initTopbar() {
  const menu = document.getElementById('menuToggle');
  const sidebar = document.getElementById('sidebar');
  if (menu && sidebar) menu.addEventListener('click', () => sidebar.classList.toggle('open'));

  const addBtn = document.getElementById('topAddCarBtn');
  if (addBtn) {
    addBtn.addEventListener('click', () => {
      navigate('vehicles');
      const b = document.getElementById('addCarBtn');
      if (b) b.click();
    });
  }

  const search = document.getElementById('globalSearch');
  if (search) {
    search.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const q = search.value.trim();
      navigate('records');
      const plate = document.getElementById('plate_no');
      if (plate) plate.value = q;
      const form = document.getElementById('queryForm');
      if (form) form.dispatchEvent(new Event('submit'));
    });
  }

  const notif = document.getElementById('notifBtn');
  if (notif) notif.addEventListener('click', () => toast('暂无新通知', 'info'));
}

function init() {
  // 设置页
  initSettings();

  // 首页功能模块（各自自检关键元素）
  initRecords();
  initCars();
  initGroups();
  initDashboard();
  initGateControl();
  initReports();

  // 摄像头 WebSocket 事件
  initCameraEvents();

  initModalCloseButtons();
  initClock();
  initTopbar();
  initCamFullscreen();

  // 仅首页有外壳，初始化路由（内部会激活默认视图并启动仪表盘轮询）
  if (document.querySelector('.app-shell')) initRouter();
}

// 全屏摄像头模态
function initCamFullscreen() {
  const btn = document.getElementById('camFullscreenBtn');
  const modal = document.getElementById('camFullscreenModal');
  const close = document.getElementById('closeCamFullscreen');
  const grid = document.getElementById('camFullscreenGrid');
  if (!btn || !modal || !close || !grid) return;

  btn.addEventListener('click', async () => {
    modal.classList.remove('hidden');
    // 从 API 获取 streams 并渲染全屏网格（所有摄像头同时显示）
    try {
      const { apiGet } = await import('./api.js');
      const { CameraPreview } = await import('./cameraPreview.js');
      const data = await apiGet('/api/camera/streams');
      if (!data || !data.success) return;
      grid.innerHTML = '';
      const previews = [];
      for (const cam of data.streams) {
        const p = new CameraPreview({
          id: cam.id, name: cam.name, gate: cam.gate, direction: cam.direction,
          snapshotUrl: cam.snapshotUrl, pollMs: 2000, showControls: true
        });
        const container = document.createElement('div');
        grid.appendChild(container);
        p.mount(container);
        previews.push(p);
      }
      // 关闭模态时卸载
      const cleanup = () => {
        previews.forEach(p => { try { p.unmount(); } catch (_) {} });
        modal.removeEventListener('transitionend', cleanup);
      };
      close.onclick = () => { modal.classList.add('hidden'); cleanup(); };
      modal.addEventListener('transitionend', cleanup);
    } catch (_) {}
  });

  close.addEventListener('click', () => modal.classList.add('hidden'));
}

init();
