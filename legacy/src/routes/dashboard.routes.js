// 仪表盘 / 报表路由（真实聚合数据）。
const express = require('express');
const authenticate = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const dashboardService = require('../services/dashboardService');

const router = express.Router();

// 总览：指标卡 + 今日各时段 + 近7天 + 最近记录（供仪表盘轮询）
router.get(
  '/api/dashboard/overview',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await dashboardService.getOverview();
    res.json({ success: true, ...data });
  })
);

// 进出趋势（近 N 天）+ 摘要（供统计报表）
router.get(
  '/api/dashboard/traffic',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await dashboardService.getTraffic(req.query.days);
    res.json({ success: true, ...data });
  })
);

module.exports = router;
