// 仪表盘 / 报表业务逻辑：只产出真实可得指标（无收入、无车位概念）。
// 时区：数据库存秒级 UTC 时间戳，统计一律按北京时间(UTC+8)分桶。
// 性能：pk_inout_log 百万级且 in_out_time 无索引，故合并扫描 + 限定窗口 + 短时缓存。
const { getPool } = require('../config/db');
const dashboardRepo = require('../repositories/dashboard.repo');
const { timestampToBeijing, BEIJING_OFFSET_SEC } = require('../utils/datetime');

const DAY = 86400;
// 缓存 TTL 要大于前端 15s 轮询间隔，避免每次轮询都触发全表扫描（in_out_time 无索引）。
const OVERVIEW_TTL = 60000;
const TRAFFIC_TTL = 60000;
const CURRENT_IN_WINDOW = 7 * DAY; // 「当前在场」只看最近 7 天的流水

let overviewCache = null;          // { at, data }
const trafficCache = new Map();    // days -> { at, data }

// 北京时区下某天 0 点对应的真实 Unix 时间戳；offsetDays=0 今天，1 昨天……
function beijingDayStart(offsetDays = 0) {
  const nowSec = Math.floor(Date.now() / 1000);
  const dayIndex = Math.floor((nowSec + BEIJING_OFFSET_SEC) / DAY) - offsetDays;
  return dayIndex * DAY - BEIJING_OFFSET_SEC;
}
function dayLabel(dayStartTs) {
  return timestampToBeijing(dayStartTs).slice(5, 10); // 'MM-DD'
}
function beijingHour(ts) {
  return Math.floor(((ts + BEIJING_OFFSET_SEC) % DAY) / 3600);
}
function beijingDayIndex(ts) {
  return Math.floor((ts + BEIJING_OFFSET_SEC) / DAY);
}

// 把流水按天分桶为 [{date, in, out}]，覆盖最近 days 天（含今天），无数据补 0
function bucketByDay(rows, days) {
  const todayIndex = beijingDayIndex(Math.floor(Date.now() / 1000));
  const map = {};
  const buckets = [];
  for (let i = days - 1; i >= 0; i--) {
    const idx = todayIndex - i;
    const entry = { date: dayLabel(idx * DAY - BEIJING_OFFSET_SEC), in: 0, out: 0 };
    map[idx] = entry;
    buckets.push(entry);
  }
  rows.forEach((r) => {
    const entry = map[beijingDayIndex(r.in_out_time)];
    if (!entry) return;
    if (r.inout_flag === 0) entry.in++;
    else if (r.inout_flag === 1) entry.out++;
  });
  return buckets;
}

async function getOverview() {
  if (overviewCache && Date.now() - overviewCache.at < OVERVIEW_TTL) {
    return overviewCache.data;
  }

  const db = getPool();
  const todayStart = beijingDayStart(0);
  const todayEnd = todayStart + DAY - 1;
  const yStart = beijingDayStart(1);
  const yEnd = todayStart - 1;
  const weekStart = beijingDayStart(6); // 含今天共 7 天
  const currentSince = Math.floor(Date.now() / 1000) - CURRENT_IN_WINDOW;

  // 「当前在场」代价高，单独兜底：超时/失败则记为 null（前端显示 — ），不拖垮整体
  const currentInP = dashboardRepo
    .currentInCount(db, currentSince)
    .catch(() => null);

  // 一次 7 天范围扫描覆盖：今日/昨日进出、今日各时段、近7天趋势
  const [totalVehicles, totalDoors, totalGroups, currentIn, weekRows, recentRaw] = await Promise.all([
    dashboardRepo.countVehicles(db),
    dashboardRepo.countDoors(db),
    dashboardRepo.countGroups(db),
    currentInP,
    dashboardRepo.flowRows(db, weekStart, todayEnd),
    dashboardRepo.recentRecords(db, 8)
  ]);

  const hourly = Array.from({ length: 24 }, (_, h) => ({ hour: h, in: 0, out: 0 }));
  let todayIn = 0, todayOut = 0, yesterdayIn = 0, yesterdayOut = 0;

  weekRows.forEach((r) => {
    const ts = r.in_out_time;
    const isIn = r.inout_flag === 0;
    if (ts >= todayStart && ts <= todayEnd) {
      if (isIn) todayIn++; else todayOut++;
      const b = hourly[beijingHour(ts)];
      if (isIn) b.in++; else b.out++;
    } else if (ts >= yStart && ts <= yEnd) {
      if (isIn) yesterdayIn++; else yesterdayOut++;
    }
  });

  const recent = recentRaw.map((r) => ({
    plate_no: r.plate_no,
    in_out_time: timestampToBeijing(r.in_out_time),
    inout_flag: r.inout_flag === 0 ? '进' : '出',
    door_name: r.door_name
  }));

  const data = {
    stats: {
      totalVehicles, totalDoors, totalGroups, currentIn,
      todayIn, todayOut, yesterdayIn, yesterdayOut
    },
    hourly,
    daily: bucketByDay(weekRows, 7),
    recent
  };

  overviewCache = { at: Date.now(), data };
  return data;
}

// 报表：近 N 天进出趋势 + 摘要
async function getTraffic(days) {
  const n = Math.min(Math.max(parseInt(days) || 7, 1), 90);
  const cached = trafficCache.get(n);
  if (cached && Date.now() - cached.at < TRAFFIC_TTL) return cached.data;

  const db = getPool();
  const start = beijingDayStart(n - 1);
  const end = beijingDayStart(0) + DAY - 1;

  const [rows, totalDoors] = await Promise.all([
    dashboardRepo.flowRows(db, start, end),
    dashboardRepo.countDoors(db)
  ]);

  const daily = bucketByDay(rows, n);
  const totalIn = daily.reduce((s, d) => s + d.in, 0);
  const totalOut = daily.reduce((s, d) => s + d.out, 0);

  const data = {
    daily,
    summary: {
      days: n,
      totalIn,
      totalOut,
      avgPerDay: Math.round(((totalIn + totalOut) / n) * 10) / 10,
      totalDoors
    }
  };

  trafficCache.set(n, { at: Date.now(), data });
  return data;
}

module.exports = { getOverview, getTraffic };
