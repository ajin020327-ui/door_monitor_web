<script setup>
import { onMounted, reactive, ref } from 'vue'
import { Delete, Download, Edit, Plus, Search, Upload } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import { apiGet, apiPost } from '../services/api'

const loading = ref(false)
const saving = ref(false)
const importing = ref(false)
const rows = ref([])
const groups = ref([])
const kinds = ref([])
const selectedRows = ref([])
const dialogVisible = ref(false)
const extendVisible = ref(false)
const importResult = ref(null)

const filters = reactive({ true_name: '', plate_no: '', group_id: '' })
const form = reactive({
  true_name: '',
  mobile: '',
  plate_no: '',
  group_id: '',
  kind_id: '',
  begin_time: '',
  end_time: ''
})
const extendForm = reactive({ end_time: '' })

function resetForm(row = null) {
  form.true_name = row?.true_name || ''
  form.mobile = row?.mobile || ''
  form.plate_no = row?.plate_no || ''
  form.group_id = row?.group_id || ''
  form.kind_id = row?.kind_id || (kinds.value[0]?.id ?? '')
  form.begin_time = row?.begin_time || ''
  form.end_time = row?.end_time || ''
}

async function loadLookups() {
  try {
    const [groupsRes, kindsRes] = await Promise.all([apiGet('/get-user-groups'), apiGet('/get-kinds')])
    groups.value = groupsRes.data.data || []
    kinds.value = kindsRes.data.kinds || []
  } catch (error) {
    groups.value = []
    kinds.value = []
    ElMessage.error(error?.response?.data?.message || '车辆下拉数据加载失败')
  }
}

async function load() {
  loading.value = true
  try {
    const response = await apiPost('/query-car-info', filters)
    rows.value = response.data.records || []
  } catch (error) {
    rows.value = []
    ElMessage.error(error?.response?.data?.message || '车辆查询失败')
  } finally {
    loading.value = false
  }
}

function openAdd() {
  resetForm()
  dialogVisible.value = true
}

async function openEdit(row) {
  resetForm(row)
  try {
    const response = await apiPost('/get-car-group', { plate_no: row.plate_no })
    form.group_id = response.data.group_id || ''
  } catch (error) {
    // 保留列表中展示的用户组，不阻断编辑。
  }
  dialogVisible.value = true
}

async function saveCar() {
  if (!form.true_name || !form.mobile || !form.plate_no || !form.group_id || !form.kind_id || !form.begin_time || !form.end_time) {
    ElMessage.warning('请完整填写车辆信息')
    return
  }
  saving.value = true
  try {
    await apiPost('/add-car', { ...form })
    ElMessage.success('车辆保存成功')
    dialogVisible.value = false
    await load()
  } finally {
    saving.value = false
  }
}

function onSelectionChange(selection) {
  selectedRows.value = selection
}

async function deleteSelected() {
  const plateNumbers = selectedRows.value.map((item) => item.plate_no).filter(Boolean)
  if (!plateNumbers.length) {
    ElMessage.warning('请先选择车辆')
    return
  }
  await ElMessageBox.confirm(`确认删除 ${plateNumbers.length} 辆车？`, '批量删除', { type: 'warning' })
  const response = await apiPost('/deleteBatch', { plateNumbers })
  ElMessage.success(response.data.message || '删除成功')
  await load()
}

function openExtend() {
  if (!selectedRows.value.length) {
    ElMessage.warning('请先选择车辆')
    return
  }
  extendForm.end_time = ''
  extendVisible.value = true
}

async function saveExtend() {
  const plateNumbers = selectedRows.value.map((item) => item.plate_no).filter(Boolean)
  if (!plateNumbers.length || !extendForm.end_time) {
    ElMessage.warning('请选择车辆并填写新的结束时间')
    return
  }
  saving.value = true
  try {
    await apiPost('/batch-extend-cars', { plateNumbers, endTime: extendForm.end_time })
    ElMessage.success('批量延期成功')
    extendVisible.value = false
    await load()
  } finally {
    saving.value = false
  }
}

function exportVehicles() {
  const formEl = document.createElement('form')
  formEl.method = 'POST'
  formEl.action = '/export-car-info'
  Object.entries(filters).forEach(([key, value]) => {
    if (!value) return
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = key
    input.value = value
    formEl.appendChild(input)
  })
  document.body.appendChild(formEl)
  formEl.submit()
  document.body.removeChild(formEl)
}

function downloadTemplate() {
  window.location.href = '/download-car-template'
}

async function uploadImport({ file }) {
  importing.value = true
  importResult.value = null
  try {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiPost('/batch-import-cars', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    importResult.value = response.data
    ElMessage.success(`导入完成：成功 ${response.data.successCount || 0} 条，失败 ${response.data.failureCount || 0} 条`)
    await load()
  } finally {
    importing.value = false
  }
}

onMounted(async () => {
  await loadLookups()
  await load()
})
</script>

<template>
  <div class="page-shell">
    <div class="page-header">
      <div>
        <h1 class="page-title">车辆管理</h1>
        <div class="page-subtitle">维护车辆、车主、用户组、有效期和批量导入数据。</div>
      </div>
      <div class="page-actions">
        <el-button type="primary" :icon="Plus" @click="openAdd">新增车辆</el-button>
        <el-button :icon="Download" @click="exportVehicles">导出</el-button>
        <el-button :icon="Download" @click="downloadTemplate">模板</el-button>
        <el-upload :show-file-list="false" :http-request="uploadImport" accept=".xlsx,.xls">
          <el-button :icon="Upload" :loading="importing">导入</el-button>
        </el-upload>
      </div>
    </div>

    <el-card class="toolbar-card">
      <el-form class="toolbar-form" :inline="true">
        <el-form-item label="姓名"><el-input v-model="filters.true_name" clearable placeholder="车主姓名" /></el-form-item>
        <el-form-item label="车牌号"><el-input v-model="filters.plate_no" clearable placeholder="输入车牌" /></el-form-item>
        <el-form-item label="用户组">
          <el-select v-model="filters.group_id" clearable style="width: 180px">
            <el-option v-for="group in groups" :key="group.id" :label="group.group_name" :value="group.id" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" :loading="loading" @click="load">查询</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-alert
      v-if="importResult"
      :title="`导入结果：成功 ${importResult.successCount || 0} 条，失败 ${importResult.failureCount || 0} 条`"
      type="info"
      show-icon
      :closable="false"
    />

    <el-card class="panel">
      <template #header>
        <div class="page-header" style="align-items: center">
          <div class="status-line">
            <span>车辆列表</span>
            <el-tag size="small" type="info">{{ rows.length }} 辆</el-tag>
          </div>
          <div class="page-actions">
            <el-button size="small" type="danger" :icon="Delete" @click="deleteSelected">批量删除</el-button>
            <el-button size="small" @click="openExtend">批量延期</el-button>
          </div>
        </div>
      </template>
      <el-table class="data-table" :data="rows" size="small" v-loading="loading" @selection-change="onSelectionChange">
        <el-table-column type="selection" width="48" />
        <el-table-column prop="true_name" label="姓名" />
        <el-table-column prop="mobile" label="手机号" min-width="120" />
        <el-table-column prop="plate_no" label="车牌号" />
        <el-table-column prop="begin_time" label="开始时间" min-width="170" />
        <el-table-column prop="end_time" label="结束时间" min-width="170" />
        <el-table-column prop="group_name" label="用户组" />
        <el-table-column label="操作" width="100">
          <template #default="{ row }">
            <el-button link type="primary" :icon="Edit" @click="openEdit(row)">编辑</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" title="车辆信息" width="560px">
      <el-form label-width="96px">
        <el-form-item label="车主姓名"><el-input v-model="form.true_name" /></el-form-item>
        <el-form-item label="手机号"><el-input v-model="form.mobile" /></el-form-item>
        <el-form-item label="车牌号"><el-input v-model="form.plate_no" /></el-form-item>
        <el-form-item label="用户组">
          <el-select v-model="form.group_id" style="width: 100%">
            <el-option v-for="group in groups" :key="group.id" :label="group.group_name" :value="group.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="收费类型">
          <el-select v-model="form.kind_id" style="width: 100%">
            <el-option v-for="kind in kinds" :key="kind.id" :label="kind.kind_name" :value="kind.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="开始时间"><el-input v-model="form.begin_time" placeholder="YYYY-MM-DD HH:mm:ss" /></el-form-item>
        <el-form-item label="结束时间"><el-input v-model="form.end_time" placeholder="YYYY-MM-DD HH:mm:ss" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveCar">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="extendVisible" title="批量延期" width="440px">
      <el-form label-width="96px">
        <el-form-item label="结束时间"><el-input v-model="extendForm.end_time" placeholder="YYYY-MM-DD HH:mm:ss" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="extendVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveExtend">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>
