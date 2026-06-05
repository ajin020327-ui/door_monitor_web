// 进出记录业务逻辑：查询/导出。与 HTTP 无关，可独立测试。
const { getPool } = require('../config/db');
const recordRepo = require('../repositories/record.repo');
const { timestampToBeijing, beijingToTimestamp } = require('../utils/datetime');

// 把前端过滤参数（北京时间字符串）转为 repo 需要的时间戳过滤
function toFilters(input) {
  return {
    plate_no: input.plate_no,
    inout_flag: input.inout_flag,
    group_id: input.group_id,
    start_ts: input.start_time ? beijingToTimestamp(input.start_time) : null,
    end_ts: input.end_time ? beijingToTimestamp(input.end_time) : null
  };
}

// 查询页：返回格式化后的中文展示行
async function queryRecords(input) {
  const rows = await recordRepo.queryRecords(getPool(), toFilters(input));
  return rows.map((row) => ({
    plate_no: row.plate_no,
    in_out_time: timestampToBeijing(row.in_out_time),
    inout_flag: row.inout_flag === 0 ? '进' : '出',
    door_name: row.door_name,
    is_open_door: row.is_open_door === 1 ? '已开闸' : '未开闸',
    true_name: row.true_name,
    mobile: row.mobile,
    group_name: row.group_name
  }));
}

// 导出：返回 CSV 行（字段顺序与表头解耦，由路由层定义 header）
async function getExportRows(input) {
  const rows = await recordRepo.queryRecordsForExport(getPool(), toFilters(input));
  return rows.map((row) => ({
    plate_no: row.plate_no,
    true_name: row.true_name || '',
    mobile: row.mobile || '',
    in_out_time: timestampToBeijing(row.in_out_time),
    inout_flag: row.inout_flag === 0 ? '进' : '出',
    is_open_door: row.is_open_door === 1 ? '已开闸' : '未开闸',
    door_name: row.door_name
  }));
}

module.exports = { queryRecords, getExportRows };
