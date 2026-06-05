// CSV 导出辅助：把行写入临时文件后以 UTF-8 流式下载，结束即删除临时文件。
// 集中处理中文文件名编码与 temp 目录创建，避免各导出路由重复这套样板。
const fs = require('fs');
const path = require('path');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const { paths } = require('../config');

// header: [{ id, title }, ...]；rows: 对象数组；filename: 下载文件名（含中文）
async function streamCsv(res, { filenamePrefix, downloadName, header, rows }) {
  if (!fs.existsSync(paths.tempDir)) {
    fs.mkdirSync(paths.tempDir);
  }
  const tempFilePath = path.join(paths.tempDir, `${filenamePrefix}_${Date.now()}.csv`);

  const writer = createCsvWriter({ path: tempFilePath, encoding: 'utf-8', header });
  await writer.writeRecords(rows);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`
  );

  const fileStream = fs.createReadStream(tempFilePath, 'utf8');
  fileStream.pipe(res);
  fileStream.on('end', () => {
    fs.unlink(tempFilePath, () => {});
  });
}

module.exports = { streamCsv };
