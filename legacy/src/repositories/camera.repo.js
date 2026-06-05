// 摄像头抓拍相关的纯 SQL。executor 为连接或连接池。
// 不动厂商库的 pk_* 表，仅操作新增的 cam_snapshot。
module.exports = {
  /** 写入一条抓拍记录 */
  async insertSnapshot(db, { log_id, door_id, plate_no, capture_at, file_path, source }) {
    const [result] = await db.query(
      `INSERT INTO cam_snapshot (log_id, door_id, plate_no, capture_at, file_path, source)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [log_id || null, door_id || null, plate_no || null, capture_at, file_path, source]
    );
    return result.insertId;
  },

  /** 按 log_id 查抓拍 */
  async getByLogId(db, logId) {
    const [rows] = await db.query(
      'SELECT * FROM cam_snapshot WHERE log_id = ? ORDER BY capture_at',
      [logId]
    );
    return rows;
  },

  /** 按 door_id 查最近 N 条（用于视频卡下方显示最近车牌） */
  async getRecentByDoor(db, doorId, limit = 5) {
    const [rows] = await db.query(
      'SELECT * FROM cam_snapshot WHERE door_id = ? ORDER BY capture_at DESC LIMIT ?',
      [doorId, limit]
    );
    return rows;
  },

  /** 某时间点前后范围的抓拍（回放辅助） */
  async getByDoorAndTimeRange(db, doorId, fromTs, toTs) {
    const [rows] = await db.query(
      'SELECT * FROM cam_snapshot WHERE door_id = ? AND capture_at BETWEEN ? AND ? ORDER BY capture_at',
      [doorId, fromTs, toTs]
    );
    return rows;
  },

  /** 绑定 log_id（入场表单抓拍时 log_id 为空，事后补绑） */
  async bindLogId(db, snapshotId, logId) {
    return db.query('UPDATE cam_snapshot SET log_id = ? WHERE id = ?', [logId, snapshotId]);
  }
};
