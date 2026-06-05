// 车辆 / 车主 / 用户组关联 / 有效期 相关的纯 SQL。executor 为连接或连接池。
module.exports = {
  // ---------- 查询 ----------
  // 车辆信息查询（查询页）：指定 group_id 时改 INNER JOIN 收窄
  async queryCarInfo(db, filters) {
    let query = `
      SELECT
        u.true_name,
        c.mobile,
        c.plate_no,
        k.begin_time,
        k.end_time,
        g.group_name
      FROM user_info u
      LEFT JOIN user_car c ON u.id = c.user_id
      LEFT JOIN user_info_kind k ON u.id = k.user_id
      LEFT JOIN user_info_group ug ON u.id = ug.user_id
      LEFT JOIN user_group g ON ug.group_id = g.id
      WHERE 1=1
    `;
    const params = [];

    if (filters.true_name) {
      query += ' AND u.true_name LIKE ?';
      params.push(`%${filters.true_name}%`);
    }
    if (filters.plate_no) {
      query += ' AND c.plate_no LIKE ?';
      params.push(`%${filters.plate_no}%`);
    }
    if (filters.group_id && filters.group_id !== '' && !isNaN(parseInt(filters.group_id))) {
      query = query.replace(
        'LEFT JOIN user_info_group ug ON u.id = ug.user_id',
        'INNER JOIN user_info_group ug ON u.id = ug.user_id'
      );
      query += ' AND ug.group_id = ?';
      params.push(parseInt(filters.group_id));
    }

    query += ' ORDER BY u.true_name, c.plate_no';
    const [rows] = await db.query(query, params);
    return rows;
  },

  // 导出用车辆信息：用 g.id = ? 过滤（保持既有导出行为）
  async queryCarInfoForExport(db, filters) {
    let query = `
      SELECT
        u.true_name,
        c.mobile,
        c.plate_no,
        k.begin_time,
        k.end_time,
        g.group_name
      FROM user_info u
      LEFT JOIN user_car c ON u.id = c.user_id
      LEFT JOIN user_info_kind k ON u.id = k.user_id
      LEFT JOIN user_info_group ug ON u.id = ug.user_id
      LEFT JOIN user_group g ON ug.group_id = g.id
      WHERE 1=1
    `;
    const params = [];

    if (filters.true_name) {
      query += ' AND u.true_name LIKE ?';
      params.push(`%${filters.true_name}%`);
    }
    if (filters.plate_no) {
      query += ' AND c.plate_no LIKE ?';
      params.push(`%${filters.plate_no}%`);
    }
    if (filters.group_id && filters.group_id !== '' && !isNaN(parseInt(filters.group_id))) {
      query += ' AND g.id = ?';
      params.push(parseInt(filters.group_id));
    }

    query += ' ORDER BY u.true_name, c.plate_no';
    const [rows] = await db.query(query, params);
    return rows;
  },

  // 收费类型（只取 is_sync=0）
  listKinds(db) {
    return db
      .query('SELECT id, kind_name FROM user_kind WHERE is_sync = 0 ORDER BY kind_name')
      .then(([rows]) => rows);
  },

  // ---------- 车主 user_info ----------
  async findUserIdByMobile(db, mobile) {
    const [rows] = await db.query('SELECT id FROM user_info WHERE mobile = ?', [mobile]);
    return rows.length > 0 ? rows[0].id : null;
  },
  updateUserName(db, id, trueName) {
    return db.query('UPDATE user_info SET true_name = ? WHERE id = ?', [trueName, id]);
  },
  async insertUser(db, trueName, mobile) {
    const [result] = await db.query('INSERT INTO user_info (true_name, mobile) VALUES (?, ?)', [trueName, mobile]);
    return result.insertId;
  },
  deleteUser(db, id) {
    return db.query('DELETE FROM user_info WHERE id = ?', [id]);
  },

  // ---------- 用户组关联 user_info_group ----------
  async hasGroupAssoc(db, userId) {
    const [rows] = await db.query('SELECT id FROM user_info_group WHERE user_id = ?', [userId]);
    return rows.length > 0;
  },
  updateGroupAssoc(db, userId, groupId) {
    return db.query('UPDATE user_info_group SET group_id = ? WHERE user_id = ?', [groupId, userId]);
  },
  insertGroupAssoc(db, userId, groupId) {
    return db.query('INSERT INTO user_info_group (user_id, group_id) VALUES (?, ?)', [userId, groupId]);
  },
  deleteGroupAssoc(db, userId) {
    return db.query('DELETE FROM user_info_group WHERE user_id = ?', [userId]);
  },
  async getGroupIdByPlate(db, plateNo) {
    const [rows] = await db.query(
      `SELECT ug.group_id
       FROM user_car uc
       JOIN user_info_group ug ON uc.user_id = ug.user_id
       WHERE uc.plate_no = ?`,
      [plateNo]
    );
    return rows.length > 0 ? rows[0].group_id : '';
  },

  // ---------- 车辆 user_car ----------
  async findCarIdByPlate(db, plateNo) {
    const [rows] = await db.query('SELECT id FROM user_car WHERE plate_no = ?', [plateNo]);
    return rows.length > 0 ? rows[0].id : null;
  },
  async getUserIdByPlate(db, plateNo) {
    const [rows] = await db.query('SELECT user_id FROM user_car WHERE plate_no = ?', [plateNo]);
    return rows.length > 0 ? rows[0].user_id : null;
  },
  updateCar(db, userId, mobile, plateNo) {
    return db.query('UPDATE user_car SET user_id = ?, mobile = ? WHERE plate_no = ?', [userId, mobile, plateNo]);
  },
  insertCar(db, userId, plateNo, mobile) {
    return db.query('INSERT INTO user_car (user_id, plate_no, mobile) VALUES (?, ?, ?)', [userId, plateNo, mobile]);
  },
  deleteCarByPlate(db, plateNo) {
    return db.query('DELETE FROM user_car WHERE plate_no = ?', [plateNo]);
  },
  async countCarsByUser(db, userId) {
    const [rows] = await db.query('SELECT COUNT(*) as count FROM user_car WHERE user_id = ?', [userId]);
    return rows[0].count;
  },

  // ---------- 有效期 user_info_kind ----------
  async getKindName(db, kindId) {
    const [rows] = await db.query('SELECT kind_name FROM user_kind WHERE id = ?', [kindId]);
    return rows.length > 0 ? rows[0].kind_name : '';
  },
  async hasUserKind(db, userId) {
    const [rows] = await db.query('SELECT id FROM user_info_kind WHERE user_id = ?', [userId]);
    return rows.length > 0;
  },
  updateUserKind(db, userId, kindId, kindName, beginTs, endTs) {
    return db.query(
      'UPDATE user_info_kind SET kind_id = ?, kind_name = ?, begin_time = ?, end_time = ?, region_ids = 1 WHERE user_id = ?',
      [kindId, kindName, beginTs, endTs, userId]
    );
  },
  insertUserKind(db, userId, kindId, kindName, beginTs, endTs) {
    return db.query(
      'INSERT INTO user_info_kind (user_id, kind_id, kind_name, begin_time, end_time, region_ids) VALUES (?, ?, ?, ?, ?, 1)',
      [userId, kindId, kindName, beginTs, endTs]
    );
  },
  deleteUserKind(db, userId) {
    return db.query('DELETE FROM user_info_kind WHERE user_id = ?', [userId]);
  },

  // 批量延期：按车牌 IN(...) 更新有效期结束时间
  async batchExtendEndTime(db, plateNumbers, endTs) {
    const placeholders = plateNumbers.map(() => '?').join(',');
    const [result] = await db.query(
      `UPDATE user_info_kind uik
       JOIN user_car uc ON uik.user_id = uc.user_id
       SET uik.end_time = ?
       WHERE uc.plate_no IN (${placeholders})`,
      [endTs, ...plateNumbers]
    );
    return result.affectedRows;
  },

  // 更新单车有效期起止时间
  async updateCarTimeByPlate(db, plateNo, beginTs, endTs) {
    const [result] = await db.query(
      `UPDATE user_info_kind uik
       JOIN user_car uc ON uik.user_id = uc.user_id
       SET uik.begin_time = ?, uik.end_time = ?
       WHERE uc.plate_no = ?`,
      [beginTs, endTs, plateNo]
    );
    return result.affectedRows;
  }
};
