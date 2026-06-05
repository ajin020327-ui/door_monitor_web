// 数据库配置路由：保存配置（保存后重建连接池）、测试连接。
const express = require('express');
const authenticate = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { saveDbConfig, resetPool, createDbConnection } = require('../config/db');

const router = express.Router();

router.post('/save-config', authenticate, (req, res) => {
  const success = saveDbConfig(req.body);
  if (success) resetPool(); // 让新配置立即生效
  res.json({ success });
});

router.post(
  '/test-connection',
  authenticate,
  asyncHandler(async (req, res) => {
    // 用一次性连接测试用户填写的参数（不污染连接池）
    const testConn = await createDbConnection(req.body);
    await testConn.end();
    res.json({ success: true });
  })
);

module.exports = router;
