// 用户组 / 通道 相关的纯 SQL。所有函数第一个参数是 executor（连接或连接池）。
module.exports = {
  // 全部用户组（按 id）
  listGroups(db) {
    return db.query('SELECT id, group_name FROM user_group ORDER BY id').then(([rows]) => rows);
  },

  // 全部用户组（按名称，供下拉框使用）
  listGroupsByName(db) {
    return db.query('SELECT id, group_name FROM user_group ORDER BY group_name').then(([rows]) => rows);
  },

  // 全部通道
  listDoors(db) {
    return db.query('SELECT id, door_code, door_name FROM pk_door ORDER BY id').then(([rows]) => rows);
  },

  // 通道的 id<->door_code 映射数据
  listDoorIdCode(db) {
    return db.query('SELECT id, door_code FROM pk_door').then(([rows]) => rows);
  },

  // 通道放行配置（door_id -> group_ids 逗号字符串）
  listCtrlDoors(db) {
    return db.query('SELECT door_id, group_ids FROM ctrl_door').then(([rows]) => rows);
  },

  // 新增用户组，返回新 id
  async insertGroup(db, groupName) {
    const [result] = await db.query('INSERT INTO user_group (group_name) VALUES (?)', [groupName]);
    return result.insertId;
  },

  // 改用户组名称
  updateGroupName(db, id, groupName) {
    return db.query('UPDATE user_group SET group_name = ? WHERE id = ?', [groupName, id]);
  },

  // 写回某通道的 group_ids
  updateCtrlDoorGroupIds(db, doorId, groupIdsStr) {
    return db.query('UPDATE ctrl_door SET group_ids = ? WHERE door_id = ?', [groupIdsStr, doorId]);
  }
};
