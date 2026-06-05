// 进出流水查询的纯 SQL。executor 为连接或连接池。
// 过滤条件由 service 传入（时间已转为秒级时间戳）。

// 查询页用：带车主/手机号/用户组关联
function buildQuery(filters) {
  let query = `
    SELECT
      p.id as log_id,
      p.plate_no,
      p.in_out_time,
      p.inout_flag,
      p.door_id,
      p.door_name,
      p.is_open_door,
      p.in_out_pic_path,
      COALESCE(u.true_name, '') as true_name,
      COALESCE(u.mobile, '') as mobile,
      COALESCE(g.group_name, '') as group_name
    FROM pk_inout_log p
    LEFT JOIN user_info u ON p.user_id = u.id
    LEFT JOIN user_info_group ug ON u.id = ug.user_id
    LEFT JOIN user_group g ON ug.group_id = g.id
    WHERE 1=1
  `;
  const params = [];

  if (filters.plate_no) {
    query += ' AND p.plate_no LIKE ?';
    params.push(`%${filters.plate_no}%`);
  }
  if (filters.start_ts != null) {
    query += ' AND p.in_out_time >= ?';
    params.push(filters.start_ts);
  }
  if (filters.end_ts != null) {
    query += ' AND p.in_out_time <= ?';
    params.push(filters.end_ts);
  }
  if (filters.inout_flag !== undefined && filters.inout_flag !== '') {
    query += ' AND p.inout_flag = ?';
    params.push(parseInt(filters.inout_flag));
  }
  // 指定用户组时改用 INNER JOIN 收窄结果（与车辆查询一致）
  if (filters.group_id && filters.group_id !== '' && !isNaN(parseInt(filters.group_id))) {
    query = query.replace(
      'LEFT JOIN user_info_group ug ON u.id = ug.user_id',
      'INNER JOIN user_info_group ug ON u.id = ug.user_id'
    );
    query += ' AND ug.group_id = ?';
    params.push(parseInt(filters.group_id));
  }

  query += ' ORDER BY p.in_out_time DESC';
  return { query, params };
}

module.exports = {
  async queryRecords(db, filters) {
    const { query, params } = buildQuery(filters);
    const [rows] = await db.query(query, params);
    return rows;
  },

  // 导出用：字段较少，无用户组过滤
  async queryRecordsForExport(db, filters) {
    let query =
      'SELECT p.plate_no, p.in_out_time, p.inout_flag, p.door_name, p.is_open_door, u.true_name, u.mobile ' +
      'FROM pk_inout_log p LEFT JOIN user_info u ON p.user_id = u.id WHERE 1=1';
    const params = [];

    if (filters.plate_no) {
      query += ' AND plate_no LIKE ?';
      params.push(`%${filters.plate_no}%`);
    }
    if (filters.start_ts != null) {
      query += ' AND in_out_time >= ?';
      params.push(filters.start_ts);
    }
    if (filters.end_ts != null) {
      query += ' AND in_out_time <= ?';
      params.push(filters.end_ts);
    }
    if (filters.inout_flag !== undefined && filters.inout_flag !== '') {
      query += ' AND inout_flag = ?';
      params.push(filters.inout_flag);
    }

    query += ' ORDER BY p.in_out_time DESC';
    const [rows] = await db.query(query, params);
    return rows;
  }
};
