// 用户组管理：列表 + 新增/编辑模态框。
// 重写自原 script.js 里散落的 initUserGroupEventListeners + 三个 IIFE + setTimeout 重绑补丁，
// 改为单次、干净的事件绑定。列表「修改」按钮用事件委托替代内联 onclick。
import { apiGet, apiPost } from './api.js';

// 加载并渲染用户组列表（供本模块与标签页切换调用）
export async function loadUserGroupsForManagement() {
  const loading = document.getElementById('userGroup-loading');
  const message = document.getElementById('userGroup-message');
  const resultTable = document.getElementById('userGroup-resultTable');
  const resultBody = document.getElementById('userGroup-resultBody');
  if (!resultBody) return; // 不在首页

  if (loading) loading.classList.remove('hidden');
  if (message) { message.textContent = ''; message.className = ''; }
  if (resultTable) resultTable.classList.add('hidden');

  try {
    const data = await apiGet('/api/user-groups');
    if (data.success) {
      resultBody.innerHTML = '';
      data.data.forEach((group) => {
        const row = document.createElement('tr');

        const tdId = document.createElement('td');
        tdId.textContent = group.id;
        const tdName = document.createElement('td');
        tdName.textContent = group.group_name;
        const tdDoors = document.createElement('td');
        tdDoors.textContent = group.allowed_doors || '无';

        const tdOp = document.createElement('td');
        const editBtn = document.createElement('button');
        editBtn.className = 'btn-edit';
        editBtn.textContent = '修改';
        editBtn.dataset.id = group.id;
        editBtn.dataset.name = group.group_name;
        editBtn.dataset.codes = group.allowed_door_codes || '';
        tdOp.appendChild(editBtn);

        row.append(tdId, tdName, tdDoors, tdOp);
        resultBody.appendChild(row);
      });
      if (resultTable) resultTable.classList.remove('hidden');
    } else if (message) {
      message.textContent = data.message || '加载用户组失败';
      message.className = 'error';
    }
  } catch (error) {
    if (message) { message.textContent = '加载用户组失败: 网络错误'; message.className = 'error'; }
  } finally {
    if (loading) loading.classList.add('hidden');
  }
}

async function loadDoors() {
  try {
    const data = await apiGet('/api/doors');
    return data.success ? data.data : [];
  } catch (error) {
    return [];
  }
}

// 打开编辑模态框并按当前放行通道勾选复选框
async function openEditModal(groupId, groupName, allowedDoorCodes) {
  const modal = document.getElementById('editUserGroupModal');
  const nameInput = document.getElementById('editGroupName');
  const idInput = document.getElementById('editUserGroupId');
  const doorsContainer = document.getElementById('editGroupDoors');
  if (!modal || !nameInput || !idInput || !doorsContainer) return;

  idInput.value = groupId;
  nameInput.value = groupName;

  const doors = await loadDoors();
  const allowed = allowedDoorCodes ? allowedDoorCodes.split(',').map((c) => c.trim()) : [];

  doorsContainer.innerHTML = '';
  doors.forEach((door) => {
    const wrap = document.createElement('div');
    wrap.className = 'door-checkbox';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = `door_${door.id}`;
    cb.value = door.door_code;
    cb.checked = allowed.includes(door.door_code);

    const label = document.createElement('label');
    label.setAttribute('for', `door_${door.id}`);
    label.textContent = door.door_name;

    wrap.append(cb, label);
    doorsContainer.appendChild(wrap);
  });

  modal.classList.remove('hidden');
}

function collectCheckedCodes(containerSelector) {
  return Array.from(document.querySelectorAll(`${containerSelector} input[type="checkbox"]:checked`))
    .map((cb) => cb.value)
    .join(',');
}

export function initGroups() {
  const addBtn = document.getElementById('addUserGroupBtn');
  if (!addBtn) return; // 不在首页

  const addModal = document.getElementById('addUserGroupModal');
  const editModal = document.getElementById('editUserGroupModal');

  // 打开新增模态框
  addBtn.addEventListener('click', () => {
    const nameInput = document.getElementById('addGroupName');
    if (nameInput) nameInput.value = '';
    if (addModal) addModal.classList.remove('hidden');
  });

  // 确认新增（新增模态框当前无通道选择，door codes 取空）
  const confirmAddBtn = document.getElementById('confirmAddUserGroupBtn');
  if (confirmAddBtn) {
    confirmAddBtn.addEventListener('click', async () => {
      const nameInput = document.getElementById('addGroupName');
      const name = nameInput ? nameInput.value.trim() : '';
      if (!name) { alert('请输入用户组名称'); return; }

      const codes = collectCheckedCodes('#addGroupDoors');
      const data = await apiPost('/api/user-groups', { group_name: name, allowed_door_codes: codes });
      if (data.success) {
        alert('用户组新增成功');
        if (addModal) addModal.classList.add('hidden');
        loadUserGroupsForManagement();
      } else {
        alert(data.message || '新增失败');
      }
    });
  }

  // 确认编辑
  const confirmEditBtn = document.getElementById('confirmEditUserGroupBtn');
  if (confirmEditBtn) {
    confirmEditBtn.addEventListener('click', async () => {
      const idInput = document.getElementById('editUserGroupId');
      const nameInput = document.getElementById('editGroupName');
      const groupId = parseInt(idInput ? idInput.value : '');
      const name = nameInput ? nameInput.value.trim() : '';
      if (isNaN(groupId)) { alert('无效的用户组ID'); return; }
      if (!name) { alert('请输入用户组名称'); return; }

      const codes = collectCheckedCodes('#editGroupDoors');
      const data = await apiPost('/api/user-groups', { id: groupId, group_name: name, allowed_door_codes: codes });
      if (data.success) {
        alert('用户组修改成功');
        if (editModal) editModal.classList.add('hidden');
        loadUserGroupsForManagement();
      } else {
        alert(data.message || '修改失败');
      }
    });
  }

  // 列表「修改」按钮：事件委托
  const resultBody = document.getElementById('userGroup-resultBody');
  if (resultBody) {
    resultBody.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit');
      if (!btn) return;
      openEditModal(parseInt(btn.dataset.id), btn.dataset.name, btn.dataset.codes);
    });
  }

  // 取消按钮（右上角 × 由 main.js 统一处理）
  const cancelAdd = document.getElementById('cancelAddUserGroupBtn');
  if (cancelAdd) cancelAdd.addEventListener('click', () => addModal && addModal.classList.add('hidden'));
  const cancelEdit = document.getElementById('cancelEditUserGroupBtn');
  if (cancelEdit) cancelEdit.addEventListener('click', () => editModal && editModal.classList.add('hidden'));
}
