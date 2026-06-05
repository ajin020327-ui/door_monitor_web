// 零依赖生成 .docx：手写 OOXML + 自实现 ZIP 打包（deflate）
// 用法: node docs/build-docx.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ---------- 文档内容模型 ----------
// 块类型: h1/h2/h3 标题, p 正文, bullet 项目符号, num 有序, code 等宽, table 表格
const doc = [
  { t: 'h1', x: '停车管理系统 · 设计蓝图' },
  { t: 'sub', x: 'Parking System Blueprint' },
  { t: 'p', x: '本文档基于对现有代码（server.js / public/script.js / views / 启动脚本）的通读整理，既给出"理想态架构"，也给出"低风险演进路径"。这是一个已部署的小型系统，不建议推倒重写。' },

  { t: 'h2', x: '0. 定位' },
  { t: 'p', x: '一个挂在某停车闸机厂商数据库 pk_box 之上的管理外壳：管理车主 / 车辆 / 用户组 / 收费有效期，查询进出流水，控制闸机放行权限。单机部署，Web 访问（可选 Electron 桌面壳）。' },
  { t: 'p', x: '技术栈：Node.js + Express + EJS + MySQL2，前端为原生 DOM（零构建）。' },

  { t: 'h2', x: '1. 现状诊断（问题清单）' },
  { t: 'table', head: ['层', '问题', '严重度'], rows: [
    ['安全', '/save-config、/test-connection、/query-records 各注册两次，无鉴权版先命中，authenticate 被绕过', '高'],
    ['安全', 'DB 密码明文存 db-config.json；管理员密码哈希硬编码且接受明文降级；session secret 硬编码', '高'],
    ['安全', 'CORS * + Allow-Credentials: true；计划任务以 SYSTEM/onstart 高权运行', '中'],
    ['正确性', '/query-records 的 SQL 里用 // 注释，MySQL 报错', '高'],
    ['正确性', '前端 queryCarData 未定义，批量删除后不刷新', '低'],
    ['正确性', '编辑用户组读错元素；编辑时间模态框时区二次偏移', '低'],
    ['性能', '每请求 createConnection 无连接池；用户组改通道权限遍历全通道、CSV 拼接、无事务', '中'],
    ['可维护', 'server.js 1660 行单文件；script.js 2154 行、initializeApp 定义 3 次、补丁式重绑', '中'],
    ['部署', 'start_server.vbs 语法错+硬编码路径；main.js 引用 electron 但未安装/未配打包', '低'],
    ['一致性', 'UI"禁止通道"文案与后端"允许放行"语义相反；region_ids=1 硬编码', '低'],
  ]},

  { t: 'h2', x: '2. 目标架构' },
  { t: 'h3', x: '2.1 后端分层' },
  { t: 'p', x: '把单文件 server.js 拆成清晰四层：路由只做参数校验 + 调 service；service 写业务 + 开事务；repository 写 SQL。' },
  { t: 'code', x:
`src/
├── app.js                 # Express 装配
├── server.js              # 仅负责 listen()
├── config/                # env + 连接池
├── middleware/            # auth / cors / errorHandler
├── routes/                # auth / records / cars / groups / settings
├── services/              # 业务逻辑（与 HTTP 无关，可测试）
├── repositories/          # 纯 SQL，集中管理
└── utils/datetime.js      # 时间戳 <-> 北京时间` },

  { t: 'h3', x: '2.2 前端' },
  { t: 'p', x: '短期不上框架（保持零构建），但模块化：用 <script type="module"> + import 拆分，消灭重复定义和 setTimeout 重绑补丁。入口 main.js / 封装 api.js / 按 Tab 拆 records.js cars.js groups.js。' },

  { t: 'h3', x: '2.3 数据访问' },
  { t: 'bullet', x: '连接池：启动时 createPool，全程复用，告别每请求建连。' },
  { t: 'bullet', x: '配置热更新：/save-config 后重建池而非每次读文件。' },
  { t: 'bullet', x: '事务边界：所有多表写统一封装成 withTransaction(fn)，杜绝忘记 release。' },

  { t: 'h3', x: '2.4 安全基线' },
  { t: 'table', head: ['项', '现状', '目标'], rows: [
    ['鉴权', '重复路由可绕过', '删除无鉴权重复路由，authenticate 全局挂到受保护路由组'],
    ['管理员密码', '硬编码哈希+明文降级', '用 bcrypt 存哈希到 env；移除明文降级'],
    ['session secret', '硬编码', '移到 .env，启动随机兜底'],
    ['DB 密码', '明文 json', '移到 .env / 加密存储，db-config.json 加 .gitignore'],
    ['CORS', '* + credentials', '同源部署可关 CORS；需跨域则配白名单'],
    ['自启动', 'SYSTEM/onstart', '降权到普通服务账户，或用 nssm/PM2 托管'],
  ]},

  { t: 'h3', x: '2.5 部署' },
  { t: 'bullet', x: '首选用 PM2 或 nssm 把 node server.js 注册成 Windows 服务，删掉脆弱的 bat+vbs+schtasks 链路。' },
  { t: 'bullet', x: 'Electron：要么补齐依赖与打包配置，要么删掉 main.js 明确为纯 Web 部署。不要留死代码。' },
  { t: 'bullet', x: '临时文件：导出 CSV 改用流式直接输出，免落盘；temp/ 加 .gitignore。' },

  { t: 'h2', x: '3. 分阶段落地路线（低风险 -> 高价值）' },
  { t: 'h3', x: 'Phase 1 · 止血（半天，零架构改动）' },
  { t: 'num', x: '删除 3 个无鉴权重复路由，修复鉴权绕过。' },
  { t: 'num', x: '修 /query-records 的 // SQL 注释。' },
  { t: 'num', x: '移除登录明文密码降级分支。' },
  { t: 'num', x: '删除 / .gitignore 坏的 start_server.vbs。' },
  { t: 'h3', x: 'Phase 2 · 配置与连接（1–2 天）' },
  { t: 'num', x: '引入 dotenv，把 DB 密码、session secret、admin 哈希迁到 .env。' },
  { t: 'num', x: 'createConnection -> createPool，封装 withTransaction。' },
  { t: 'num', x: '统一时区工具 datetime.js，修编辑模态框二次偏移。' },
  { t: 'h3', x: 'Phase 3 · 后端拆分（2–3 天）' },
  { t: 'num', x: '按 2.1 拆 routes/services/repositories，SQL 集中。' },
  { t: 'num', x: '加全局 errorHandler，路由去掉重复 try/catch 模板。' },
  { t: 'num', x: '用户组改通道权限改为单事务批量更新。' },
  { t: 'h3', x: 'Phase 4 · 前端整理（2–3 天）' },
  { t: 'num', x: '拆 public/js/*，单一入口、单次初始化，删 setTimeout 重绑和 console.log。' },
  { t: 'num', x: '修 queryCarData（统一用 carQueryForm.dispatchEvent）。' },
  { t: 'num', x: '修"禁止/允许通道"文案语义。' },
  { t: 'h3', x: 'Phase 5 · 部署收口（1 天）' },
  { t: 'num', x: 'PM2/nssm 服务化，删 bat/vbs/schtasks。' },
  { t: 'num', x: 'Electron 决策：补齐或删除。' },

  { t: 'h2', x: '4. 数据库表结构（从 SQL 反推）' },
  { t: 'table', head: ['表', '关键字段', '用途'], rows: [
    ['user_info', 'id, true_name, mobile', '车主（以手机号去重）'],
    ['user_car', 'id, user_id, plate_no, mobile', '车辆，多车对一人'],
    ['user_group', 'id, group_name', '用户组'],
    ['user_info_group', 'id, user_id, group_id', '车主与用户组（假设一对一）'],
    ['user_kind', 'id, kind_name, is_sync', '收费类型（只取 is_sync=0）'],
    ['user_info_kind', 'user_id, kind_id, begin_time, end_time, region_ids', '有效期(秒级时间戳)，region_ids=1'],
    ['pk_inout_log', 'plate_no, in_out_time, inout_flag, is_open_door, door_name, user_id', '进出流水'],
    ['pk_door', 'id, door_code, door_name', '闸机通道'],
    ['ctrl_door', 'door_id, group_ids(逗号分隔)', '通道放行的用户组列表'],
  ]},

  { t: 'h2', x: '5. 优先级原则' },
  { t: 'p', x: '先堵安全/正确性漏洞，再谈架构优化。每个 Phase 都可独立交付、可回滚。建议从 Phase 1（止血）开始：风险最低、收益最高。' },
];

// ---------- OOXML 生成 ----------
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function run(text, opts = {}) {
  const rpr = [];
  if (opts.bold) rpr.push('<w:b/>');
  if (opts.color) rpr.push(`<w:color w:val="${opts.color}"/>`);
  if (opts.size) rpr.push(`<w:sz w:val="${opts.size}"/>`);
  if (opts.font) rpr.push(`<w:rFonts w:ascii="${opts.font}" w:hAnsi="${opts.font}" w:eastAsia="${opts.font}"/>`);
  const rprXml = rpr.length ? `<w:rPr>${rpr.join('')}</w:rPr>` : '';
  return `<w:r>${rprXml}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}
function para(runsXml, opts = {}) {
  const ppr = [];
  if (opts.style) ppr.push(`<w:pStyle w:val="${opts.style}"/>`);
  if (opts.numId) ppr.push(`<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${opts.numId}"/></w:numPr>`);
  if (opts.shade) ppr.push(`<w:shd w:val="clear" w:fill="${opts.shade}"/>`);
  if (opts.spacing) ppr.push(`<w:spacing w:before="${opts.spacing[0]}" w:after="${opts.spacing[1]}"/>`);
  if (opts.align) ppr.push(`<w:jc w:val="${opts.align}"/>`);
  const pprXml = ppr.length ? `<w:pPr>${ppr.join('')}</w:pPr>` : '';
  return `<w:p>${pprXml}${runsXml}</w:p>`;
}
function tableXml(head, rows) {
  const border = '<w:tblBorders>' +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`).join('') +
    '</w:tblBorders>';
  const tblPr = `<w:tblPr><w:tblW w:w="5000" w:type="pct"/>${border}<w:tblLook w:firstRow="1"/></w:tblPr>`;
  const cell = (text, headerRow) =>
    `<w:tc><w:tcPr>${headerRow ? '<w:shd w:val="clear" w:fill="4472C4"/>' : ''}</w:tcPr>` +
    para(run(text, headerRow ? { bold: true, color: 'FFFFFF' } : {})) + '</w:tc>';
  const headRow = `<w:tr>${head.map(h => cell(h, true)).join('')}</w:tr>`;
  const bodyRows = rows.map(r => `<w:tr>${r.map(c => cell(c, false)).join('')}</w:tr>`).join('');
  return `<w:tbl>${tblPr}${headRow}${bodyRows}</w:tbl>`;
}

let body = '';
for (const b of doc) {
  if (b.t === 'h1') body += para(run(b.x, { bold: true, size: '40', color: '1F3864' }), { spacing: [240, 60] });
  else if (b.t === 'sub') body += para(run(b.x, { color: '808080', size: '24' }), { spacing: [0, 200] });
  else if (b.t === 'h2') body += para(run(b.x, { bold: true, size: '30', color: '2E74B5' }), { spacing: [240, 80] });
  else if (b.t === 'h3') body += para(run(b.x, { bold: true, size: '26', color: '404040' }), { spacing: [160, 60] });
  else if (b.t === 'p') body += para(run(b.x), { spacing: [40, 80] });
  else if (b.t === 'bullet') body += para(run(b.x), { numId: 1, spacing: [20, 20] });
  else if (b.t === 'num') body += para(run(b.x), { numId: 2, spacing: [20, 20] });
  else if (b.t === 'code') {
    body += b.x.split('\n').map(line =>
      para(run(line, { font: 'Consolas', size: '18' }), { shade: 'F2F2F2', spacing: [0, 0] })
    ).join('');
  }
  else if (b.t === 'table') { body += tableXml(b.head, b.rows); body += para(''); }
}

const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body>
</w:document>`;

const numberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="420" w:hanging="280"/></w:pPr></w:lvl></w:abstractNum>
<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:pPr><w:ind w:left="420" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`;

const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
</Types>`;

const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
</Relationships>`;

// ---------- 最小 ZIP 写入器（deflate, 含 CRC32） ----------
function crc32(buf) {
  let c, crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    c = (crc ^ buf[i]) & 0xFF;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function zip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const nameBuf = Buffer.from(f.name, 'utf8');
    const raw = Buffer.from(f.data, 'utf8');
    const comp = zlib.deflateRawSync(raw);
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
    local.writeUInt16LE(8, 8);      // deflate
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, comp);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(comp.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBuf);
    offset += local.length + nameBuf.length + comp.length;
  }
  const cdBuf = Buffer.concat(central);
  const cdStart = offset;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cdBuf.length, 12);
  end.writeUInt32LE(cdStart, 16);
  return Buffer.concat([...chunks, cdBuf, end]);
}

const out = zip([
  { name: '[Content_Types].xml', data: contentTypes },
  { name: '_rels/.rels', data: rels },
  { name: 'word/document.xml', data: documentXml },
  { name: 'word/numbering.xml', data: numberingXml },
  { name: 'word/_rels/document.xml.rels', data: docRels },
]);

const outPath = path.join(__dirname, '设计蓝图.docx');
fs.writeFileSync(outPath, out);
console.log('已生成:', outPath, '(' + out.length + ' bytes)');
