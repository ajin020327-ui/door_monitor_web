-- 摄像头抓拍绑定表（不动厂商库 pk_box，新增表跟踪抓拍与进出事件关联）
-- 在 pk_box 数据库执行即可

CREATE TABLE IF NOT EXISTS cam_snapshot (
  id          BIGINT        PRIMARY KEY AUTO_INCREMENT,
  log_id      BIGINT        NULL            COMMENT '关联 pk_inout_log.id（入场表单抓拍时未产生流水，先暂存为 NULL）',
  door_id     INT           NULL            COMMENT '关联 pk_door.id',
  plate_no    VARCHAR(32)   NULL            COMMENT '识别或填写的车牌号',
  capture_at  BIGINT        NOT NULL        COMMENT '抓拍时刻（秒级时间戳，与 in_out_time 对齐）',
  file_path   VARCHAR(255)   NOT NULL        COMMENT '相对于 public/ 的路径，如 snapshots/20260602/cam1_1717300000.jpg',
  source      VARCHAR(16)    NOT NULL        COMMENT 'auto(ONVIF事件自动) / manual(手动截图) / form(入场表单提交)',
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_log      (log_id),
  INDEX idx_plate    (plate_no),
  INDEX idx_capture  (capture_at),
  INDEX idx_door_ts  (door_id, capture_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='摄像头抓拍图与进出事件绑定';
