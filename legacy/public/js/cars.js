// 车辆信息：查询/导出/新增/批量新增导入/批量删除/批量延期/编辑时间与用户组。
import { apiGet, apiPost, apiPostForm, submitDownload, formToObject } from './api.js';

export function initCars() {
  const carQueryForm = document.getElementById('carQueryForm');
  if (!carQueryForm) return; // 不在首页

  const carMessage = document.getElementById('car-message');
  const loading = document.getElementById('car-loading');

  function setMessage(text, cls, autoClear) {
    if (!carMessage) return;
    carMessage.textContent = text;
    carMessage.className = cls || '';
    carMessage.style.color = ''; // 清掉历史遗留的内联颜色
    if (autoClear && text) {
      setTimeout(() => { carMessage.textContent = ''; carMessage.className = ''; }, 3000);
    }
  }

  // 统一刷新：重新提交查询表单（替代原先未定义的 queryCarData）
  function refreshQuery() {
    carQueryForm.dispatchEvent(new Event('submit'));
  }

  // ---------- 用户组下拉填充 ----------
  function fillGroupSelect(selectEl, groups, placeholder) {
    if (!selectEl) return;
    selectEl.innerHTML = '';
    const first = document.createElement('option');
    first.value = '';
    first.textContent = placeholder;
    selectEl.appendChild(first);
    groups.forEach((g) => {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = g.group_name;
      selectEl.appendChild(opt);
    });
  }

  // 查询过滤用的用户组下拉（车辆 + 进出记录两处，含「全部」）
  async function loadQueryGroupSelects() {
    const data = await apiGet('/get-user-groups');
    if (!data || !data.success || !data.data) return;
    fillGroupSelect(document.getElementById('car_group'), data.data, '全部');
    fillGroupSelect(document.getElementById('inout_car_group'), data.data, '全部');
  }

  // ---------- 查询 ----------
  carQueryForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const resultTable = document.getElementById('car-resultTable');
    const resultBody = document.getElementById('car-resultBody');

    if (resultBody) resultBody.innerHTML = '';
    if (resultTable) resultTable.classList.add('hidden');
    setMessage('', '');
    if (loading) loading.classList.remove('hidden');

    try {
      const result = await apiPost('/query-car-info', formToObject(carQueryForm));
      if (loading) loading.classList.add('hidden');

      if (result.success) {
        const data = result.data || [];
        if (data.length > 0) {
          if (resultTable) resultTable.classList.remove('hidden');
          if (resultBody) {
            data.forEach((record) => {
              const row = document.createElement('tr');
              row.innerHTML = `
                <td><input type="checkbox" class="car-checkbox" data-plate="${record.plate_no || ''}"></td>
                <td>${record.true_name || '-'}</td>
                <td>${record.mobile || '-'}</td>
                <td>${record.plate_no || '-'}</td>
                <td>${record.group_name || '-'}</td>
                <td>${record.begin_time || '-'}</td>
                <td>${record.end_time || '-'}</td>
                <td>
                  <button class="edit-btn" data-plate="${record.plate_no || ''}"
                          data-begin="${record.begin_time || ''}"
                          data-end="${record.end_time || ''}">修改</button>
                </td>`;
              resultBody.appendChild(row);
            });
          }
        } else {
          setMessage('没有找到符合条件的车辆信息', 'info');
        }
      } else {
        setMessage(`查询失败: ${result.error}`, 'error');
      }
    } catch (error) {
      if (loading) loading.classList.add('hidden');
      setMessage('查询过程中发生错误', 'error');
    }
  });

  // 全选/全不选
  const selectAll = document.getElementById('selectAll');
  if (selectAll) {
    selectAll.addEventListener('change', function () {
      document.querySelectorAll('.car-checkbox').forEach((cb) => { cb.checked = this.checked; });
    });
  }

  // 导出 CSV
  const exportBtn = document.getElementById('exportCarInfoBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      submitDownload('/export-car-info', formToObject(carQueryForm));
    });
  }

  initEditTimeModal();
  initAddCarModal();
  initBatchAddCarModal();
  initBatchDelete();
  initBatchExtend();
  loadQueryGroupSelects();

  // ====================== 编辑时间 + 用户组 模态框 ======================
  function initEditTimeModal() {
    const modal = document.getElementById('editTimeModal');
    const cancelBtn = document.getElementById('cancelEditBtn');
    const confirmBtn = document.getElementById('confirmEditBtn');
    const editPlateNo = document.getElementById('editPlateNo');
    const editBeginTime = document.getElementById('editBeginTime');
    const editEndTime = document.getElementById('editEndTime');
    const editGroupId = document.getElementById('editGroupId');
    if (!modal || !cancelBtn || !confirmBtn) return;

    async function loadGroupOptions() {
      const data = await apiGet('/get-user-groups');
      if (data && data.success && data.data) {
        fillGroupSelect(editGroupId, data.data, '请选择用户组');
      }
    }

    async function selectCurrentGroup(plateNo) {
      const data = await apiPost('/get-car-group', { plate_no: plateNo });
      if (data && data.success && data.group_id) {
        editGroupId.value = data.group_id;
      }
    }

    function openModal(plateNo, beginTime, endTime) {
      editPlateNo.value = plateNo;
      // 服务端返回的是北京时间字符串 'YYYY-MM-DD HH:mm:ss'，
      // 直接转 datetime-local 需要的 'YYYY-MM-DDTHH:mm'，避免二次时区偏移
      editBeginTime.value = beginTime ? beginTime.replace(' ', 'T').slice(0, 16) : '';
      editEndTime.value = endTime ? endTime.replace(' ', 'T').slice(0, 16) : '';
      loadGroupOptions().then(() => { if (plateNo) selectCurrentGroup(plateNo); });
      modal.classList.remove('hidden');
    }

    function closeModal() {
      modal.classList.add('hidden');
      editPlateNo.value = '';
      editBeginTime.value = '';
      editEndTime.value = '';
      editGroupId.value = '';
      setMessage('', '');
    }

    // 表格内「修改」按钮（事件委托）
    const resultBody = document.getElementById('car-resultBody');
    if (resultBody) {
      resultBody.addEventListener('click', (e) => {
        const btn = e.target.closest('.edit-btn');
        if (!btn) return;
        openModal(btn.dataset.plate, btn.dataset.begin, btn.dataset.end);
      });
    }

    cancelBtn.addEventListener('click', closeModal);

    confirmBtn.addEventListener('click', async () => {
      const plateNo = editPlateNo.value;
      const beginTime = editBeginTime.value;
      const endTime = editEndTime.value;
      const groupId = editGroupId.value;

      if (!plateNo) { setMessage('车牌号不能为空', 'error'); return; }
      if (!beginTime || !endTime) { setMessage('开始时间和结束时间都不能为空', 'error'); return; }

      try {
        const result = await apiPost('/update-car-time', {
          plate_no: plateNo, begin_time: beginTime, end_time: endTime, group_id: groupId
        });
        if (result.success) {
          closeModal();
          refreshQuery();
          setMessage('修改成功', 'success', true);
        } else {
          setMessage(`修改失败: ${result.error || result.message}`, 'error');
        }
      } catch (error) {
        setMessage('修改过程中发生错误', 'error');
      }
    });
  }

  // ====================== 新增车辆 模态框 ======================
  let addCarCamPreview = null;

  async function loadAddCarCam() {
    const doorSelect = document.getElementById('addSnapDoor');
    const camBox = document.getElementById('addCarCamPreview');
    if (!doorSelect || !camBox) return;
    try {
      const d = await apiGet('/api/camera/streams');
      if (!d || !d.success) return;
      // 只填充入口方向的摄像头
      const ins = d.streams.filter(c => c.direction === 'in');
      doorSelect.innerHTML = '<option value="">请选择入口通道</option>';
      ins.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.gate} · ${c.name}`;
        opt.dataset.url = c.snapshotUrl;
        doorSelect.appendChild(opt);
      });
      doorSelect.onchange = () => {
        const sel = doorSelect.selectedOptions[0];
        const id = parseInt(doorSelect.value, 10);
        const url = sel ? sel.dataset.url : null;
        if (addCarCamPreview) { addCarCamPreview.unmount(); addCarCamPreview = null; }
        camBox.innerHTML = '';
        if (id && url) {
          import('./cameraPreview.js').then(m => {
            const cfg = ins.find(c => c.id === id);
            addCarCamPreview = new m.CameraPreview({
              id, name: cfg ? cfg.name : '', gate: cfg ? cfg.gate : '',
              direction: 'in', snapshotUrl: url, pollMs: 2000, showControls: false
            });
            addCarCamPreview.mount(camBox);
          });
        }
      };
    } catch (_) {}
  }

  function initAddCarModal() {
    const modal = document.getElementById('addCarModal');
    const addCarBtn = document.getElementById('addCarBtn');
    const cancelBtn = document.getElementById('cancelAddCarBtn');
    const confirmBtn = document.getElementById('confirmAddCarBtn');
    const addTrueName = document.getElementById('addTrueName');
    const addMobile = document.getElementById('addMobile');
    const addGroupId = document.getElementById('addGroupId');
    const addPlateNo = document.getElementById('addPlateNo');
    const addKindId = document.getElementById('addKindId');
    const addBeginTime = document.getElementById('addBeginTime');
    const addEndTime = document.getElementById('addEndTime');
    const addSnapTimestamp = document.getElementById('addSnapTimestamp');
    const addSnapFilePath = document.getElementById('addSnapFilePath');
    if (!modal || !addCarBtn || !cancelBtn || !confirmBtn) return;

    async function loadGroupOptions() {
      const data = await apiGet('/get-user-groups');
      if (data && data.success && data.data) fillGroupSelect(addGroupId, data.data, '请选择用户组');
    }

    async function loadKindOptions() {
      const data = await apiGet('/get-kinds');
      if (data && data.success && data.data) {
        addKindId.innerHTML = '<option value="">请选择收费类型</option>';
        data.data.forEach((kind) => {
          const opt = document.createElement('option');
          opt.value = kind.id;
          opt.textContent = kind.kind_name;
          addKindId.appendChild(opt);
        });
      }
    }

    function openModal() {
      [addTrueName, addMobile, addGroupId, addPlateNo, addKindId, addBeginTime, addEndTime,
       addSnapTimestamp, addSnapFilePath].forEach((el) => { if (el) el.value = ''; });
      loadGroupOptions();
      loadKindOptions();
      loadAddCarCam();
      modal.classList.remove('hidden');
    }

    function closeModal() {
      modal.classList.add('hidden');
      if (addCarCamPreview) { addCarCamPreview.unmount(); addCarCamPreview = null; }
      setMessage('', '');
    }

    // 抓拍按钮
    const snapBtn = document.getElementById('addCarSnapBtn');
    if (snapBtn) {
      snapBtn.addEventListener('click', async () => {
        const doorId = parseInt(document.getElementById('addSnapDoor').value, 10);
        if (!doorId) { setMessage('请先选择入口通道', 'error'); return; }
        try {
          const m = await import('./cameraPreview.js');
          const img = addCarCamPreview && addCarCamPreview._el && addCarCamPreview._el._img;
          if (img && img.complete && img.src && !img.src.includes('placeholder')) {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            const base64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
            const r = await apiPost('/api/events/snapshot', {
              door_id: doorId, base64, source: 'form',
              capture_at: Math.floor(Date.now() / 1000)
            });
            if (r && r.success) {
              if (addSnapTimestamp) addSnapTimestamp.value = Math.floor(Date.now() / 1000);
              if (addSnapFilePath) addSnapFilePath.value = r.file_path;
              setMessage('抓拍已保存', 'success', true);
            }
          } else {
            setMessage('摄像头画面未就绪，请稍后再试', 'error');
          }
        } catch (_) { setMessage('抓拍失败', 'error'); }
      });
    }

    const isValidMobile = (m) => /^1[3-9]\d{9}$/.test(m);
    // 支持普通车牌与各种新能源车牌格式
    const isValidPlateNo = (p) =>
      /^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼使领A-Z]{1}[A-Z]{1}[A-Z0-9]{4,5}[A-Z0-9DF]{0,1}$/.test(p);

    function validateForm() {
      const checks = [
        [!addTrueName.value.trim(), '请输入车主姓名', addTrueName],
        [!addMobile.value.trim(), '请输入手机号', addMobile],
        [addMobile.value.trim() && !isValidMobile(addMobile.value.trim()), '请输入有效的手机号', addMobile],
        [!addGroupId.value, '请选择用户组', addGroupId],
        [!addPlateNo.value.trim(), '请输入车牌号', addPlateNo],
        [addPlateNo.value.trim() && !isValidPlateNo(addPlateNo.value.trim()), '请输入有效的车牌号', addPlateNo],
        [!addKindId.value, '请选择收费类型', addKindId],
        [!addBeginTime.value, '请选择开始时间', addBeginTime],
        [!addEndTime.value, '请选择结束时间', addEndTime],
        [addBeginTime.value && addEndTime.value && new Date(addBeginTime.value) >= new Date(addEndTime.value),
          '开始时间必须早于结束时间', null]
      ];
      for (const [bad, msg, focusEl] of checks) {
        if (bad) {
          setMessage(msg, 'error');
          if (focusEl) focusEl.focus();
          return false;
        }
      }
      return true;
    }

    addCarBtn.addEventListener('click', openModal);
    cancelBtn.addEventListener('click', closeModal);

    confirmBtn.addEventListener('click', async () => {
      if (!validateForm()) return;

      const formData = {
        true_name: addTrueName.value.trim(),
        mobile: addMobile.value.trim(),
        group_id: addGroupId.value,
        plate_no: addPlateNo.value.trim(),
        kind_id: addKindId.value,
        begin_time: addBeginTime.value,
        end_time: addEndTime.value,
        snapshot_file: addSnapFilePath ? addSnapFilePath.value : '',
        snapshot_ts: addSnapTimestamp ? addSnapTimestamp.value : ''
      };

      try {
        const result = await apiPost('/add-car', formData);
        if (result.success) {
          closeModal();
          // 清空查询表单其它字段，仅按新车牌号查询
          carQueryForm.querySelectorAll('input, select').forEach((input) => {
            if (input.name !== 'plate_no') input.value = '';
          });
          const plateInput = carQueryForm.querySelector('input[name="plate_no"]');
          if (plateInput) plateInput.value = formData.plate_no;
          refreshQuery();
          setMessage('车辆添加成功，正在查询该车辆信息...', 'success', true);
        } else {
          setMessage(`添加失败: ${result.error}`, 'error');
        }
      } catch (error) {
        setMessage('添加过程中发生错误', 'error');
      }
    });
  }

  // ====================== 批量新增（导入）模态框 ======================
  function initBatchAddCarModal() {
    const modal = document.getElementById('batchAddCarModal');
    const batchAddCarBtn = document.getElementById('batchAddCarBtn');
    const cancelBtn = document.getElementById('cancelBatchAddBtn');
    const confirmBtn = document.getElementById('confirmBatchAddBtn');
    const downloadTemplateBtn = document.getElementById('downloadTemplateBtn');
    const batchFileUpload = document.getElementById('batchFileUpload');
    const importStatus = document.getElementById('batchImportStatus');
    const importProgress = document.getElementById('importProgress');
    const importStatistics = document.getElementById('importStatistics');
    if (!modal || !batchAddCarBtn || !cancelBtn || !confirmBtn || !downloadTemplateBtn || !batchFileUpload) return;

    function openModal() {
      modal.classList.remove('hidden');
      batchFileUpload.value = '';
      importStatus.classList.add('hidden');
      importProgress.style.width = '0%';
      importStatistics.textContent = '';
    }
    function closeModal() { modal.classList.add('hidden'); }

    downloadTemplateBtn.addEventListener('click', () => { window.location.href = '/download-car-template'; });
    batchAddCarBtn.addEventListener('click', openModal);
    cancelBtn.addEventListener('click', closeModal);

    confirmBtn.addEventListener('click', async () => {
      const file = batchFileUpload.files[0];
      if (!file) { setMessage('请选择要上传的文件', 'error', true); return; }

      const formData = new FormData();
      formData.append('file', file);

      importStatus.classList.remove('hidden');
      importProgress.style.width = '10%';
      importStatistics.textContent = '正在解析文件...';

      try {
        const result = await apiPostForm('/batch-import-cars', formData);
        importProgress.style.width = '100%';

        if (result.success) {
          importStatistics.textContent = `导入完成：成功 ${result.successCount} 条，失败 ${result.failureCount} 条`;
          if (result.failureCount > 0 && result.failedRecords) {
            const failureInfo = document.createElement('div');
            failureInfo.className = 'error';
            failureInfo.textContent = '失败记录：' + JSON.stringify(result.failedRecords);
            importStatus.appendChild(failureInfo);
          }
          refreshQuery();
          setMessage(`批量导入成功，成功 ${result.successCount} 条，失败 ${result.failureCount} 条`, 'success', true);
          setTimeout(closeModal, 3000);
        } else {
          importStatistics.textContent = `导入失败：${result.error}`;
          setMessage(`导入失败：${result.error}`, 'error', true);
        }
      } catch (error) {
        importStatistics.textContent = `导入过程中发生错误：${error.message}`;
        setMessage('导入过程中发生错误', 'error', true);
      }
    });
  }

  // ====================== 批量删除 ======================
  function initBatchDelete() {
    const btn = document.getElementById('batchDeleteCarBtn');
    if (!btn) return;

    btn.addEventListener('click', async () => {
      const selected = document.querySelectorAll('.car-checkbox:checked');
      if (selected.length === 0) { alert('请至少选择一条记录进行删除'); return; }
      if (!confirm(`确定要删除选中的${selected.length}条记录吗？`)) return;

      const plateNumbers = Array.from(selected).map((cb) => cb.getAttribute('data-plate'));
      if (loading) loading.classList.remove('hidden');
      setMessage('', '');

      try {
        const result = await apiPost('/deleteBatch', { plateNumbers });
        if (loading) loading.classList.add('hidden');
        if (result.success) {
          setMessage('批量删除成功', 'success');
          refreshQuery();
        } else {
          setMessage('批量删除失败: ' + (result.message || '未知错误'), 'error');
        }
      } catch (error) {
        if (loading) loading.classList.add('hidden');
        setMessage('网络错误: ' + error.message, 'error');
      }
    });
  }

  // ====================== 批量延期 ======================
  function initBatchExtend() {
    const btn = document.getElementById('batchExtendCarBtn');
    const modal = document.getElementById('batchExtendCarModal');
    const cancelBtn = document.getElementById('cancelBatchExtendBtn');
    const confirmBtn = document.getElementById('confirmBatchExtendBtn');
    const endTimeInput = document.getElementById('batchExtendEndTime');
    const countSpan = document.querySelector('#selectedCarCount span');
    if (!btn || !modal) return;

    btn.addEventListener('click', () => {
      const selected = Array.from(document.querySelectorAll('#car-resultTable tbody input[type="checkbox"]:checked'))
        .map((cb) => cb.dataset.plate);
      if (selected.length === 0) { alert('请至少选择一辆车进行延期'); return; }
      if (countSpan) countSpan.textContent = selected.length;
      modal.dataset.selectedCars = JSON.stringify(selected);
      modal.classList.remove('hidden');
    });

    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        modal.classList.add('hidden');
        if (endTimeInput) endTimeInput.value = '';
      });
    }

    if (confirmBtn) {
      confirmBtn.addEventListener('click', async () => {
        const endTime = endTimeInput ? endTimeInput.value : '';
        if (!endTime) { alert('请选择新的结束时间'); return; }

        const selectedCars = JSON.parse(modal.dataset.selectedCars || '[]');
        setMessage('正在处理延期请求，请稍候...', '');

        try {
          const data = await apiPost('/batch-extend-cars', { plateNumbers: selectedCars, endTime });
          if (data.success) {
            setMessage(`成功延期 ${data.count} 辆车`, 'success');
            refreshQuery();
          } else {
            setMessage(`延期失败: ${data.message}`, 'error');
          }
        } catch (error) {
          setMessage('延期请求失败，请稍后重试', 'error');
        } finally {
          modal.classList.add('hidden');
          if (endTimeInput) endTimeInput.value = '';
        }
      });
    }
  }
}
