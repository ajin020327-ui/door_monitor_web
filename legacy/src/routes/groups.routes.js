// 用户组 / 通道路由：列表（含放行通道）、新增/更新、通道列表、下拉用用户组列表。
const express = require('express');
const authenticate = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const groupService = require('../services/groupService');

const router = express.Router();

// 用户组列表（含允许通道聚合）
router.get(
  '/api/user-groups',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await groupService.listGroupsWithDoors();
    res.json({ success: true, data });
  })
);

// 新增 / 更新用户组（含通道放行权限，单事务）
router.post(
  '/api/user-groups',
  authenticate,
  asyncHandler(async (req, res) => {
    const { group_name } = req.body;
    if (!group_name || group_name.trim() === '') {
      return res.json({ success: false, message: '用户组名称不能为空' });
    }
    const { created } = await groupService.saveUserGroup(req.body);
    res.json({ success: true, message: created ? '用户组新增成功' : '用户组更新成功' });
  })
);

// 全部通道
router.get(
  '/api/doors',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await groupService.listDoors();
    res.json({ success: true, data });
  })
);

// 下拉框用：用户组简表
router.get(
  '/get-user-groups',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await groupService.listGroupsSimple();
    res.json({ success: true, data });
  })
);

module.exports = router;
