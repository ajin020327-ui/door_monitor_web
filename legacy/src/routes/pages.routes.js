// 页面渲染路由：首页、设置页（均需登录）。
const express = require('express');
const authenticate = require('../middleware/auth');
const { readDbConfig } = require('../config/db');

const router = express.Router();

router.get('/', authenticate, (req, res) => {
  res.render('index', { config: readDbConfig() });
});

router.get('/settings', authenticate, (req, res) => {
  res.render('settings', { config: readDbConfig() });
});

module.exports = router;
