const mysql = require('mysql2/promise');
const cfg = require('./db-config.json');
(async () => {
  const conn = await mysql.createConnection({host:cfg.host,port:cfg.port,user:cfg.username,password:cfg.password,database:cfg.database,connectTimeout:5000});

  // 1) 清掉残留的旧僵尸查询（仅匹配我的仪表盘查询特征）
  const [pl] = await conn.query('SHOW FULL PROCESSLIST');
  const mine = pl.filter(p=>{const i=String(p.Info||'');return /COALESCE\(g\.group_name/.test(i)||/MAX\(in_out_time\) AS mt/.test(i)||/SELECT p\.plate_no, p\.in_out_time/.test(i);});
  for (const p of mine) { try { await conn.query('KILL '+p.Id); console.log('killed zombie', p.Id, p.Time+'s'); } catch(e){console.log(p.Id, e.message);} }
  await new Promise(r=>setTimeout(r,2000));

  // 2) 安全建索引：拿不到元数据锁 20s 即失败，不长时间堵塞写入
  await conn.query('SET SESSION lock_wait_timeout = 20');
  const [existing] = await conn.query('SHOW INDEX FROM pk_inout_log');
  const names = new Set(existing.map(r=>r.Key_name));
  const todo = [
    ['idx_inout_time', 'CREATE INDEX idx_inout_time ON pk_inout_log (in_out_time) ALGORITHM=INPLACE LOCK=NONE'],
    ['idx_plate_time', 'CREATE INDEX idx_plate_time ON pk_inout_log (plate_no, in_out_time) ALGORITHM=INPLACE LOCK=NONE']
  ];
  for (const [name, sql] of todo) {
    if (names.has(name)) { console.log('SKIP exists:', name); continue; }
    const t=Date.now();
    try { await conn.query(sql); console.log('CREATED', name, 'in', ((Date.now()-t)/1000).toFixed(1), 's'); }
    catch(e){ console.error('FAIL', name, e.code||'', e.message); }
  }
  const [after] = await conn.query('SHOW INDEX FROM pk_inout_log');
  console.log('INDEXES NOW:', [...new Set(after.map(r=>r.Key_name))].join(', '));
  await conn.end(); console.log('DONE'); process.exit(0);
})().catch(e=>{console.error('FATAL', e.code||'', e.message);process.exit(1);});
