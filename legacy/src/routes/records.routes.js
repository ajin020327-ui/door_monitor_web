// 进出记录路由：查询、导出 CSV。
const express = require('express');
const authenticate = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const recordService = require('../services/recordService');
const { streamCsv } = require('../utils/csv');

const router = express.Router();

router.post(
  '/query-records',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await recordService.queryRecords(req.body);
    res.json({ success: true, data });
  })
);

router.post(
  '/export-records',
  authenticate,
  asyncHandler(async (req, res) => {
    const rows = await recordService.getExportRows(req.body);
    const downloadName = `车辆信息_${new Date().toLocaleString('zh-CN').replace(/\//g, '-')}.csv`;
    await streamCsv(res, {
      filenamePrefix: 'records',
      downloadName,
      header: [
        { id: 'plate_no', title: '车牌号' },
        { id: 'true_name', title: '用户姓名' },
        { id: 'mobile', title: '手机号' },
        { id: 'in_out_time', title: '进出时间' },
        { id: 'inout_flag', title: '进出状态' },
        { id: 'is_open_door', title: '是否开闸' },
        { id: 'door_name', title: '通道' }
      ],
      rows
    });
  })
);

module.exports = router;
