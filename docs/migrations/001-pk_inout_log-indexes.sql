-- 为 pk_inout_log（约 197 万行）补充二级索引，支撑仪表盘 / 报表的时间范围统计与「当前在场」。
-- 背景：原表仅有 PRIMARY(id)，in_out_time / plate_no 无索引，导致按时间统计全表扫描（单次约 5~6 秒）。
--
-- 说明：
--   * 均为二级索引，不改变表结构 / 列，对闸机厂商应用无破坏；只会让读更快、写多一点点开销。
--   * InnoDB 在线 DDL（ALGORITHM=INPLACE, LOCK=NONE）允许建索引期间并发读写；
--     2M 行通常数十秒内建成。若 MySQL 版本较旧不支持该子句，去掉 ALGORITHM/LOCK 子句重试即可。
--   * 建议低峰执行。可重复执行前先确认索引不存在（见下方 IF NOT EXISTS 注释）。

-- 注意语法：CREATE INDEX 的 ALGORITHM / LOCK 选项之间是「空格」分隔，不能加逗号
-- （逗号是 ALTER TABLE 多个 alter_spec 的分隔符，放这里会报 ER_PARSE_ERROR）。
-- LOCK=NONE 表示在线 DDL，建索引期间允许并发读写；前提是此刻没有长查询占着该表的元数据锁。
-- 执行前务必先 SHOW FULL PROCESSLIST 确认没有针对 pk_inout_log 的长查询，否则 DDL 会排队并把后续写入一起堵住。

-- 时间范围统计用（今日 / 昨日 / 近 N 天 / 趋势）
CREATE INDEX idx_inout_time ON pk_inout_log (in_out_time) ALGORITHM=INPLACE LOCK=NONE;

-- 「当前在场」：每车最近一条流水 + 进/出判断；复合索引覆盖 GROUP BY plate_no/MAX(in_out_time) 与回表 JOIN
CREATE INDEX idx_plate_time ON pk_inout_log (plate_no, in_out_time) ALGORITHM=INPLACE LOCK=NONE;
