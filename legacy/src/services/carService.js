// 车辆业务逻辑：查询/导出/模板/新增/批量导入/批量删除/批量延期/单车改时间与用户组。
const XLSX = require('xlsx');
const { getPool, withTransaction } = require('../config/db');
const carRepo = require('../repositories/car.repo');
const { timestampToBeijing, beijingToTimestamp } = require('../utils/datetime');

// ---------- 查询 / 导出 ----------
function formatCarRow(row) {
  return {
    true_name: row.true_name || '',
    mobile: row.mobile || '',
    plate_no: row.plate_no || '',
    begin_time: row.begin_time ? timestampToBeijing(row.begin_time) : '',
    end_time: row.end_time ? timestampToBeijing(row.end_time) : '',
    group_name: row.group_name || ''
  };
}

async function queryCarInfo(input) {
  const rows = await carRepo.queryCarInfo(getPool(), input);
  return rows.map(formatCarRow);
}

async function getExportRows(input) {
  const rows = await carRepo.queryCarInfoForExport(getPool(), input);
  return rows.map(formatCarRow);
}

function listKinds() {
  return carRepo.listKinds(getPool());
}

async function getCarGroup(plateNo) {
  return carRepo.getGroupIdByPlate(getPool(), plateNo);
}

// ---------- 新增 / 导入共用的 upsert 核心（事务由调用方管理）----------
async function upsertCar(conn, carData) {
  const { true_name, mobile, plate_no, group_id, kind_id, begin_time, end_time } = carData;

  // 1. 车主（以手机号去重）
  let userId = await carRepo.findUserIdByMobile(conn, mobile);
  if (userId) {
    await carRepo.updateUserName(conn, userId, true_name);
  } else {
    userId = await carRepo.insertUser(conn, true_name, mobile);
  }

  // 2. 用户组关联（一人一组）
  if (await carRepo.hasGroupAssoc(conn, userId)) {
    await carRepo.updateGroupAssoc(conn, userId, group_id);
  } else {
    await carRepo.insertGroupAssoc(conn, userId, group_id);
  }

  // 3. 车辆
  if (await carRepo.findCarIdByPlate(conn, plate_no)) {
    await carRepo.updateCar(conn, userId, mobile, plate_no);
  } else {
    await carRepo.insertCar(conn, userId, plate_no, mobile);
  }

  // 4. 有效期（含收费类型名称、region_ids=1）
  const kindName = await carRepo.getKindName(conn, kind_id);
  const beginTs = beijingToTimestamp(begin_time);
  const endTs = beijingToTimestamp(end_time);
  if (await carRepo.hasUserKind(conn, userId)) {
    await carRepo.updateUserKind(conn, userId, kind_id, kindName, beginTs, endTs);
  } else {
    await carRepo.insertUserKind(conn, userId, kind_id, kindName, beginTs, endTs);
  }
}

// 单个新增
function addCar(carData) {
  return withTransaction((conn) => upsertCar(conn, carData));
}

// ---------- 批量删除 ----------
async function deleteBatch(plateNumbers) {
  return withTransaction(async (conn) => {
    let deletedCount = 0;
    for (const plateNo of plateNumbers) {
      if (!plateNo) continue;
      const userId = await carRepo.getUserIdByPlate(conn, plateNo);
      if (userId == null) continue;

      await carRepo.deleteGroupAssoc(conn, userId);
      await carRepo.deleteUserKind(conn, userId);
      await carRepo.deleteCarByPlate(conn, plateNo);

      // 该用户没有其它车辆时，连车主一并删除
      const remaining = await carRepo.countCarsByUser(conn, userId);
      if (remaining === 0) {
        await carRepo.deleteUser(conn, userId);
      }
      deletedCount++;
    }
    return deletedCount;
  });
}

// ---------- 批量延期 ----------
function batchExtend(plateNumbers, endTime) {
  const endTs = beijingToTimestamp(endTime);
  return withTransaction((conn) => carRepo.batchExtendEndTime(conn, plateNumbers, endTs));
}

// ---------- 单车改时间 + 用户组 ----------
async function updateCarTime({ plate_no, begin_time, end_time, group_id }) {
  return withTransaction(async (conn) => {
    const beginTs = beijingToTimestamp(begin_time);
    const endTs = beijingToTimestamp(end_time);
    const affected = await carRepo.updateCarTimeByPlate(conn, plate_no, beginTs, endTs);

    if (group_id !== undefined) {
      const userId = await carRepo.getUserIdByPlate(conn, plate_no);
      if (userId != null) {
        if (await carRepo.hasGroupAssoc(conn, userId)) {
          await carRepo.updateGroupAssoc(conn, userId, group_id);
        } else if (group_id) {
          await carRepo.insertGroupAssoc(conn, userId, group_id);
        }
      }
    }
    return affected;
  });
}

// ---------- Excel 模板 ----------
function getTemplateBuffer() {
  const templateData = [
    ['车主姓名', '手机号', '车牌号', '用户组', '收费类型', '开始时间', '结束时间'],
    ['张三', '13800138000', '京A12345', '默认用户组', '包年用户', '2024-01-01 00:00:00', '2024-12-31 23:59:59']
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(templateData);
  XLSX.utils.book_append_sheet(wb, ws, '车辆信息');
  return XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
}

// 把 Excel cellDates 解析出的 Date 统一成 'YYYY-MM-DD HH:mm:ss' 字符串
function toDateString(date) {
  if (typeof date === 'string') return date;
  if (date instanceof Date) return date.toISOString().slice(0, 19).replace('T', ' ');
  return String(date);
}

// ---------- 批量导入 ----------
async function batchImport(fileBuffer) {
  const db = getPool();
  // 预加载名称 -> id 映射
  const [groups, kinds] = await Promise.all([
    db.query('SELECT id, group_name FROM user_group').then(([r]) => r),
    carRepo.listKinds(db)
  ]);
  const groupMap = new Map(groups.map((g) => [g.group_name, g.id]));
  const kindMap = new Map(kinds.map((k) => [k.kind_name, k.id]));

  const workbook = XLSX.read(fileBuffer, { type: 'buffer', cellDates: true });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

  if (jsonData.length < 2) {
    const err = new Error('文件内容为空或格式不正确');
    throw err;
  }

  const records = jsonData.slice(1);
  let successCount = 0;
  let failureCount = 0;
  const failedRecords = [];

  for (let i = 0; i < records.length; i++) {
    try {
      const record = records[i];
      if (
        record.length < 7 ||
        !record[0] || !record[1] || !record[2] || !record[3] || !record[4] || !record[5] || !record[6]
      ) {
        throw new Error('数据不完整');
      }

      const groupName = record[3];
      const kindName = record[4];
      if (!groupMap.has(groupName)) throw new Error(`未找到用户组: ${groupName}`);
      if (!kindMap.has(kindName)) throw new Error(`未找到收费类型: ${kindName}`);

      await addCar({
        true_name: record[0],
        mobile: record[1],
        plate_no: record[2],
        group_id: groupMap.get(groupName),
        kind_id: kindMap.get(kindName),
        begin_time: toDateString(record[5]),
        end_time: toDateString(record[6])
      });
      successCount++;
    } catch (error) {
      failureCount++;
      failedRecords.push({ row: i + 2, error: error.message });
    }
  }

  return { successCount, failureCount, failedRecords };
}

module.exports = {
  queryCarInfo,
  getExportRows,
  listKinds,
  getCarGroup,
  addCar,
  deleteBatch,
  batchExtend,
  updateCarTime,
  getTemplateBuffer,
  batchImport
};
