// 统计报表：时间范围切换、进出趋势图、摘要卡、按范围导出 CSV。
import { apiGet, submitDownload } from './api.js';
import { groupedBarChart } from './charts.js';

let currentDays = 7;

export function initReports() {
  const range = document.getElementById('reportRange');
  if (!range) return;

  range.querySelectorAll('button[data-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentDays = parseInt(btn.dataset.days);
      // 高亮当前选中（去掉其它的 ghost 态）
      range.querySelectorAll('button[data-days]').forEach((b) => b.classList.toggle('btn-ghost', b !== btn));
      load();
    });
  });

  const exp = document.getElementById('reportExportBtn');
  if (exp) exp.addEventListener('click', exportRange);
}

// 进入报表视图时刷新（由 router 调用）
export function showReports() {
  load();
}

async function load() {
  try {
    const d = await apiGet(`/api/dashboard/traffic?days=${currentDays}`);
    if (!d || !d.success) return;
    setText('rs-in', d.summary.totalIn);
    setText('rs-out', d.summary.totalOut);
    setText('rs-avg', d.summary.avgPerDay);
    setText('rs-doors', d.summary.totalDoors);
    groupedBarChart(
      document.getElementById('reportChart'),
      d.daily.map((x) => ({ label: x.date, in: x.in, out: x.out })),
      { height: 260 }
    );
  } catch (error) {
    /* 静默 */
  }
}

function setText(id, v) {
  const el = document.getElementById(id);
  if (el) el.textContent = v;
}

function pad(n) { return String(n).padStart(2, '0'); }
function fmt(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 导出当前范围内的进出记录（复用 /export-records，按北京时间计算起止）
function exportRange() {
  const now = new Date();
  const bj = new Date(now.getTime() - now.getTimezoneOffset() * 60000 + 8 * 3600000);
  const end = new Date(bj); end.setHours(23, 59, 59, 0);
  const start = new Date(bj); start.setDate(start.getDate() - (currentDays - 1)); start.setHours(0, 0, 0, 0);
  submitDownload('/export-records', { start_time: fmt(start), end_time: fmt(end) });
}
