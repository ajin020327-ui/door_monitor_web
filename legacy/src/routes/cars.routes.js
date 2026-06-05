// 车辆路由：查询/导出/收费类型/新增/批量删除/批量延期/取用户组/改时间/模板/批量导入。
const express = require('express');
const authenticate = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const carService = require('../services/carService');
const { streamCsv } = require('../utils/csv');

const router = express.Router();

// 查询车辆信息
router.post(
  '/query-car-info',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await carService.queryCarInfo(req.body);
    res.json({ success: true, data });
  })
);

// 导出车辆信息 CSV
router.post(
  '/export-car-info',
  authenticate,
  asyncHandler(async (req, res) => {
    const rows = await carService.getExportRows(req.body);
    const downloadName = `车辆信息_${new Date().toLocaleString('zh-CN').replace(/\//g, '-')}.csv`;
    await streamCsv(res, {
      filenamePrefix: 'car_info',
      downloadName,
      header: [
        { id: 'true_name', title: '用户姓名' },
        { id: 'mobile', title: '手机号' },
        { id: 'plate_no', title: '车牌号' },
        { id: 'begin_time', title: '开始时间' },
        { id: 'end_time', title: '结束时间' },
        { id: 'group_name', title: '用户组' }
      ],
      rows
    });
  })
);

// 收费类型
router.get(
  '/get-kinds',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await carService.listKinds();
    res.json({ success: true, data });
  })
);

// 新增车辆
router.post(
  '/add-car',
  authenticate,
  asyncHandler(async (req, res) => {
    await carService.addCar(req.body);
    res.json({ success: true, message: '车辆添加成功' });
  })
);

// 批量删除
router.post(
  '/deleteBatch',
  authenticate,
  asyncHandler(async (req, res) => {
    const { plateNumbers } = req.body;
    if (!plateNumbers || !Array.isArray(plateNumbers) || plateNumbers.length === 0) {
      return res.json({ success: false, message: '请提供有效的车牌号数组' });
    }
    const deletedCount = await carService.deleteBatch(plateNumbers);
    res.json({ success: true, message: `成功删除${deletedCount}条记录`, deletedCount });
  })
);

// 批量延期
router.post(
  '/batch-extend-cars',
  authenticate,
  asyncHandler(async (req, res) => {
    const { plateNumbers, endTime } = req.body;
    if (!plateNumbers || !Array.isArray(plateNumbers) || plateNumbers.length === 0) {
      return res.json({ success: false, message: '请提供有效的车牌号列表' });
    }
    if (!endTime) {
      return res.json({ success: false, message: '请提供有效的结束时间' });
    }
    const valid = plateNumbers.filter((p) => p !== null && p !== undefined && String(p).trim() !== '');
    if (valid.length === 0) {
      return res.json({ success: false, message: '车牌号列表中没有有效的车牌号' });
    }
    const count = await carService.batchExtend(valid, endTime);
    res.json({ success: true, message: '批量延期成功', count });
  })
);

// 取车辆当前用户组
router.post(
  '/get-car-group',
  authenticate,
  asyncHandler(async (req, res) => {
    const { plate_no } = req.body;
    if (!plate_no) {
      return res.json({ success: false, message: '车牌号不能为空' });
    }
    const group_id = await carService.getCarGroup(plate_no);
    res.json({ success: true, group_id });
  })
);

// 更新单车时间 + 用户组
router.post(
  '/update-car-time',
  authenticate,
  asyncHandler(async (req, res) => {
    const { plate_no, begin_time, end_time } = req.body;
    if (!plate_no) {
      return res.json({ success: false, message: '车牌号不能为空' });
    }
    if (!begin_time || !end_time) {
      return res.json({ success: false, message: '开始时间和结束时间都不能为空' });
    }
    const count = await carService.updateCarTime(req.body);
    res.json({ success: true, message: '车辆信息更新成功', count });
  })
);

// 下载导入模板
router.get(
  '/download-car-template',
  authenticate,
  asyncHandler(async (req, res) => {
    const buffer = carService.getTemplateBuffer();
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent('车辆信息模板.xlsx')}`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  })
);

// 批量导入
router.post(
  '/batch-import-cars',
  authenticate,
  asyncHandler(async (req, res) => {
    if (!req.files || !req.files.file) {
      return res.json({ success: false, error: '没有文件上传' });
    }
    const result = await carService.batchImport(req.files.file.data);
    res.json({ success: true, ...result });
  })
);

module.exports = router;
