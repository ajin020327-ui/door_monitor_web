// 侧边栏视图路由：切换 .view，更新激活态与页面标题，管理各视图生命周期。
import { startDashboard, stopDashboard } from './dashboard.js';
import { showReports } from './reports.js';
import { loadUserGroupsForManagement } from './groups.js';
import { startGateControl, stopGateControl } from './gateControl.js';

const TITLES = {
  dashboard: '仪表盘',
  records: '车辆进出记录',
  'gate-control': '道闸控制',
  reports: '统计报表',
  vehicles: '车辆管理',
  groups: '用户组 / 通道权限'
};

let _go = () => {};

// 供其它模块（顶栏搜索、快捷入场）跳转使用
export function navigate(view) { _go(view); }

export function initRouter() {
  const items = Array.from(document.querySelectorAll('.nav-item'));
  const views = {};
  Object.keys(TITLES).forEach((k) => { views[k] = document.getElementById(`view-${k}`); });
  const pageTitle = document.getElementById('pageTitle');
  const sidebar = document.getElementById('sidebar');

  function go(view) {
    if (!views[view]) return;
    Object.entries(views).forEach(([k, el]) => { if (el) el.classList.toggle('active', k === view); });
    items.forEach((it) => it.classList.toggle('active', it.dataset.view === view));
    if (pageTitle) pageTitle.textContent = TITLES[view] || '';
    if (sidebar) sidebar.classList.remove('open');

    // 生命周期：先停掉非目标摄像头页面，再启动目标页面，避免重复 stop/start 竞态
    if (view !== 'dashboard') stopDashboard();
    if (view !== 'gate-control') stopGateControl();
    if (view === 'dashboard') startDashboard();
    if (view === 'gate-control') startGateControl();
    if (view === 'reports') showReports();
    if (view === 'groups') loadUserGroupsForManagement();
  }

  _go = go;
  items.forEach((it) => it.addEventListener('click', () => go(it.dataset.view)));
  go('dashboard');
}
