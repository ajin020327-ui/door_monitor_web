// 统一时区处理
// 约定：数据库存秒级 Unix 时间戳；业务展示与录入一律按北京时间(UTC+8)解释，
// 与服务器本机时区无关，保证“写入->读出”能稳定往返。
const BEIJING_OFFSET_SEC = 8 * 60 * 60;

// 秒级时间戳 -> 北京时间字符串 'YYYY-MM-DD HH:mm:ss'
function timestampToBeijing(timestamp) {
  if (!timestamp) return null;
  const date = new Date((Number(timestamp) + BEIJING_OFFSET_SEC) * 1000);
  return date.toISOString().replace('T', ' ').substring(0, 19);
}

// 北京时间字符串/输入框值 -> 秒级时间戳
// 接受 'YYYY-MM-DDTHH:mm'、'YYYY-MM-DD HH:mm:ss' 等格式，按北京时间解释
function beijingToTimestamp(dateString) {
  if (!dateString) return null;
  const s = String(dateString).replace(' ', 'T');
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) {
    // 兜底：按本机时区解析
    return Math.floor(new Date(dateString).getTime() / 1000);
  }
  const [, y, mo, d, h, mi, se] = m;
  // Date.UTC 把字段当作 UTC，再减去 +8 偏移，得到“该北京时间”对应的真实 UTC 秒
  const utcMs = Date.UTC(+y, +mo - 1, +d, +h, +mi, +(se || 0));
  return Math.floor(utcMs / 1000) - BEIJING_OFFSET_SEC;
}

module.exports = { timestampToBeijing, beijingToTimestamp, BEIJING_OFFSET_SEC };
