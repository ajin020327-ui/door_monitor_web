// 仪表盘 / 报表的聚合查询。executor 为连接或连接池。
// 注意：pk_inout_log 体量大（百万级）且 in_out_time 无索引，按时间范围查询是全表扫描，
// 因此 service 层会：①把多项指标合并到一次范围扫描；②对「当前在场」限定最近窗口；③加缓存。
module.exports = {
  countVehicles(db) {
    return db.query('SELECT COUNT(*) AS c FROM user_car').then(([r]) => r[0].c);
  },
  countDoors(db) {
    return db.query('SELECT COUNT(*) AS c FROM pk_door').then(([r]) => r[0].c);
  },
  countGroups(db) {
    return db.query('SELECT COUNT(*) AS c FROM user_group').then(([r]) => r[0].c);
  },

  // 区间内的精简流水（仅时间与进出标志），供按时/按天分桶（一次扫描算出多项指标）
  async flowRows(db, startTs, endTs) {
    const [rows] = await db.query(
      'SELECT in_out_time, inout_flag FROM pk_inout_log WHERE in_out_time >= ? AND in_out_time <= ?',
      [startTs, endTs]
    );
    return rows;
  },

  // 当前在场（估算）：限定最近窗口 sinceTs，统计「最近一条流水为进」的车辆数。
  // 该查询在无索引的大表上代价高，故加 MAX_EXECUTION_TIME 上限（毫秒），超时即被 MySQL 中止，
  // 由 service 兜底为 null，不拖垮整个仪表盘。建了 in_out_time / plate_no 索引后会很快。
  async currentInCount(db, sinceTs, maxMs = 2500) {
    const [rows] = await db.query(
      `SELECT /*+ MAX_EXECUTION_TIME(${maxMs}) */ COUNT(*) AS c FROM (
         SELECT p.plate_no
         FROM pk_inout_log p
         JOIN (
           SELECT plate_no, MAX(in_out_time) AS mt
           FROM pk_inout_log
           WHERE in_out_time >= ?
           GROUP BY plate_no
         ) latest ON p.plate_no = latest.plate_no AND p.in_out_time = latest.mt
         WHERE p.inout_flag = 0 AND p.in_out_time >= ?
         GROUP BY p.plate_no
       ) t`,
      [sinceTs, sinceTs]
    );
    return rows[0].c;
  },

  // 最近 N 条进出记录：按主键 id 倒序（走 PRIMARY，瞬时返回；id 自增≈时间顺序）。
  // 不做用户/用户组联表（这些表的 user_id 无索引，联表会全表化），仅取流水自身字段。
  async recentRecords(db, limit) {
    const [rows] = await db.query(
      'SELECT plate_no, in_out_time, inout_flag, door_name FROM pk_inout_log ORDER BY id DESC LIMIT ?',
      [limit]
    );
    return rows;
  }
};
