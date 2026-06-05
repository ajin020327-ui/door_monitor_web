// 进出记录：查询 + 导出 CSV + 行点击详情侧滑面板 + 抓拍图/回放。
import { apiGet, apiPost, submitDownload, formToObject } from './api.js';

let lastRecords = [];

export function initRecords() {
  const queryForm = document.getElementById('queryForm');
  if (!queryForm) return; // 不在首页

  const resultTable = document.getElementById('inout-resultTable');
  const resultBody = document.getElementById('inout-resultBody');
  const loading = document.getElementById('inout-loading');
  const message = document.getElementById('inout-message');
  const recordCount = document.getElementById('recordCount');

  // 导出 CSV（用当前查询条件）
  const exportBtn = document.getElementById('exportRecordsBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      submitDownload('/export-records', formToObject(queryForm));
    });
  }

  // 行点击 -> 详情侧滑
  if (resultBody) {
    resultBody.addEventListener('click', (e) => {
      const tr = e.target.closest('tr');
      if (!tr || tr.dataset.idx === undefined) return;
      openDetail(lastRecords[parseInt(tr.dataset.idx)]);
    });
  }
  initDetailPanel();

  // 查询
  queryForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (resultBody) resultBody.innerHTML = '';
    if (resultTable) resultTable.classList.add('hidden');
    if (message) { message.textContent = ''; message.className = ''; }
    if (recordCount) recordCount.textContent = '共 0 条记录';
    if (loading) loading.classList.remove('hidden');

    try {
      const result = await apiPost('/query-records', formToObject(queryForm));
      if (loading) loading.classList.add('hidden');

      if (result.success) {
        lastRecords = result.data || [];
        if (lastRecords.length > 0) {
          if (resultTable) resultTable.classList.remove('hidden');
          if (recordCount) recordCount.textContent = `共 ${lastRecords.length} 条记录`;
          if (resultBody) {
            lastRecords.forEach((r, idx) => {
              const row = document.createElement('tr');
              row.dataset.idx = idx;
              row.style.cursor = 'pointer';
              const flagCls = r.inout_flag === '进' ? 'tag-in' : 'tag-out';
              row.innerHTML = `
                <td>${r.plate_no}</td>
                <td>${r.true_name || '-'}</td>
                <td>${r.mobile || '-'}</td>
                <td>${r.in_out_time}</td>
                <td><span class="tag ${flagCls}">${r.inout_flag}</span></td>
                <td>${r.is_open_door || '-'}</td>
                <td>${r.door_name || '-'}</td>
                <td style="font-size:11px">${r.in_out_pic_path ? '📷' : ''}</td>`;
              resultBody.appendChild(row);
            });
          }
        } else if (message) {
          message.textContent = '没有找到符合条件的记录';
          message.className = 'msg info';
        }
      } else if (message) {
        message.textContent = `查询失败: ${result.error}`;
        message.className = 'msg error';
      }
    } catch (error) {
      if (loading) loading.classList.add('hidden');
      if (message) { message.textContent = '查询过程中发生错误'; message.className = 'msg error'; }
    }
  });
}

// ---------- 详情侧滑面板 ----------
function initDetailPanel() {
  const close = document.getElementById('closeRecordPanel');
  const overlay = document.getElementById('panelOverlay');
  if (close) close.addEventListener('click', closeDetail);
  if (overlay) overlay.addEventListener('click', closeDetail);
}

async function openDetail(rec) {
  if (!rec) return;
  const panel = document.getElementById('recordDetailPanel');
  const overlay = document.getElementById('panelOverlay');
  const body = document.getElementById('recordDetailBody');
  if (!panel || !body) return;

  const rows = [
    ['车牌号', rec.plate_no],
    ['进出状态', rec.inout_flag],
    ['进出时间', rec.in_out_time],
    ['是否开闸', rec.is_open_door],
    ['通道', rec.door_name],
    ['用户姓名', rec.true_name || '-'],
    ['手机号', rec.mobile || '-'],
    ['用户组', rec.group_name || '-']
  ];
  body.innerHTML = '';
  rows.forEach(([k, v]) => {
    const row = document.createElement('div');
    row.className = 'sp-row';
    const kk = document.createElement('span'); kk.className = 'k'; kk.textContent = k;
    const vv = document.createElement('span'); vv.className = 'v'; vv.textContent = v == null ? '-' : v;
    row.append(kk, vv);
    body.appendChild(row);
  });

  // 抓拍图区域
  const snapSection = document.createElement('div');
  snapSection.className = 'sp-row';
  snapSection.style.cssText = 'flex-direction:column;align-items:flex-start;';
  const snapTitle = document.createElement('span');
  snapTitle.className = 'k';
  snapTitle.textContent = '抓拍照片';
  snapSection.appendChild(snapTitle);

  const snapImgs = document.createElement('div');
  snapImgs.style.cssText = 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;';
  snapSection.appendChild(snapImgs);

  // 厂商自带抓拍路径
  if (rec.in_out_pic_path) {
    const img = document.createElement('img');
    img.className = 'cam-snapshot-thumb';
    img.src = rec.in_out_pic_path;
    img.alt = '厂商抓拍';
    snapImgs.appendChild(img);
  }

  // 从 cam_snapshot 表加载
  if (rec.log_id) {
    try {
      const sd = await apiGet('/api/camera/record-snapshots/' + rec.log_id);
      if (sd && sd.success && sd.snapshots) {
        sd.snapshots.forEach(function(s) {
          const img = document.createElement('img');
          img.className = 'cam-snapshot-thumb';
          img.src = '/' + s.file_path;
          img.alt = '系统抓拍';
          img.title = new Date(s.capture_at * 1000).toLocaleString();
          snapImgs.appendChild(img);
        });
      }
    } catch (_) {}
  }

  if (snapImgs.children.length === 0) {
    snapImgs.innerHTML = '<span style="color:var(--text-3);font-size:13px;">无抓拍记录</span>';
  }
  body.appendChild(snapSection);

  // 回放 + 本地抓拍按钮
  if (rec.door_id) {
    const playSection = document.createElement('div');
    playSection.style.cssText = 'margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;';

    const playBtn = document.createElement('button');
    playBtn.className = 'btn btn-sm btn-ghost';
    playBtn.textContent = '▶ 录像回放';
    playBtn.onclick = async function() {
      var ts = Math.floor(Date.now() / 1000);
      if (rec.in_out_time) {
        var d = new Date(rec.in_out_time.replace(' ', 'T') + '+08:00');
        if (!isNaN(d)) ts = Math.floor(d.getTime() / 1000);
      }
      try {
        var r = await apiGet('/api/camera/' + rec.door_id + '/playback?ts=' + ts);
        if (r && r.success && r.supported) {
          alert('回放 URI: ' + (r.uri || '(空)'));
        } else {
          alert('该摄像头不支持录像回放');
        }
      } catch (_) { alert('回放请求失败'); }
    };
    playSection.appendChild(playBtn);

    // 查摄像头本地抓拍（CGI queryLocalPic）—— 渲染图片到面板
    const capBtn = document.createElement('button');
    capBtn.className = 'btn btn-sm btn-ghost';
    capBtn.textContent = '📷 查本地抓拍';
    capBtn.onclick = async function() {
      var baseTime = new Date();
      if (rec.in_out_time) {
        var b = new Date(rec.in_out_time.replace(' ', 'T') + '+08:00');
        if (!isNaN(b)) baseTime = b;
      }
      var pad = function(n) { return String(n).padStart(2, '0'); };
      var fmt = function(d) {
        return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()) + ' ' +
               pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
      };
      var start = new Date(baseTime.getTime() - 60000);
      var end = new Date(baseTime.getTime() + 60000);
      capBtn.textContent = '⏳ 查询中…';
      capBtn.disabled = true;
      try {
        var r = await apiGet('/api/camera/' + rec.door_id + '/capture-images?start=' +
          encodeURIComponent(fmt(start)) + '&end=' + encodeURIComponent(fmt(end)) +
          (rec.plate_no ? '&plate=' + encodeURIComponent(rec.plate_no) : ''));
        if (r && r.success && r.data) {
          // 从返回数据中提取所有 _url 图片地址
          var urls = extractImageUrls(r.data);
          if (urls.length > 0) {
            // 追加到抓拍图区域
            var wrapper = document.createElement('div');
            wrapper.style.cssText = 'display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;';
            urls.forEach(function(u) {
              var img = document.createElement('img');
              img.className = 'cam-snapshot-thumb';
              img.src = u;
              img.style.cssText = 'max-width:200px;max-height:120px;cursor:pointer;';
              img.title = u.split('/').pop();
              img.onclick = function() { window.open(u, '_blank'); };
              wrapper.appendChild(img);
            });
            snapImgs.appendChild(wrapper);
            capBtn.textContent = '📷 已加载 ' + urls.length + ' 张';
          } else {
            capBtn.textContent = '📷 无抓拍';
          }
        } else {
          capBtn.textContent = '📷 无记录';
        }
      } catch (_) { capBtn.textContent = '📷 查询失败'; }
      capBtn.disabled = false;
    };
    playSection.appendChild(capBtn);
    body.appendChild(playSection);
  }

  panel.classList.add('open');
  if (overlay) overlay.classList.add('show');
}

// 从 queryLocalPic 结果中递归提取所有 _url 字段
function extractImageUrls(obj, out) {
  if (!out) out = [];
  if (!obj || typeof obj !== 'object') return out;
  if (Array.isArray(obj)) { obj.forEach(function(v) { extractImageUrls(v, out); }); return out; }
  for (var k in obj) {
    if (k.endsWith('_url') && typeof obj[k] === 'string' && obj[k].startsWith('http')) {
      out.push(obj[k]);
    } else if (typeof obj[k] === 'object') {
      extractImageUrls(obj[k], out);
    }
  }
  return out;
}

function closeDetail() {
  const panel = document.getElementById('recordDetailPanel');
  const overlay = document.getElementById('panelOverlay');
  if (panel) panel.classList.remove('open');
  if (overlay) overlay.classList.remove('show');
}
