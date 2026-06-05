<script setup>
import { onMounted, reactive, ref } from 'vue'

import { apiGet, apiPost } from '../services/api'
import { ElMessage } from 'element-plus'

const loading = ref(false)
const records = ref([])
const groups = ref([])
const filters = reactive({
  plate_no: '',
  inout_flag: '',
  group_id: '',
  start_time: '',
  end_time: ''
})

async function loadLookups() {
  try {
    const response = await apiGet('/get-user-groups')
    groups.value = response.data.data || []
  } catch (error) {
    groups.value = []
  }
}

async function load() {
  loading.value = true
  try {
    const response = await apiPost('/query-records', filters)
    records.value = response.data.data || []
  } catch (error) {
    records.value = []
    ElMessage.error(error?.response?.data?.message || '进出记录查询失败')
  } finally {
    loading.value = false
  }
}

function exportRecords() {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = '/export-records'
  Object.entries(filters).forEach(([key, value]) => {
    if (!value) return
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = key
    input.value = value
    form.appendChild(input)
  })
  document.body.appendChild(form)
  form.submit()
  document.body.removeChild(form)
}

onMounted(async () => {
  await loadLookups()
  await load()
})
</script>

<template>
  <div>
    <el-card>
      <el-form :inline="true">
        <el-form-item label="车牌号"><el-input v-model="filters.plate_no" clearable /></el-form-item>
        <el-form-item label="进出状态">
          <el-select v-model="filters.inout_flag" clearable style="width: 120px">
            <el-option label="进" value="0" />
            <el-option label="出" value="1" />
          </el-select>
        </el-form-item>
        <el-form-item label="用户组">
          <el-select v-model="filters.group_id" clearable style="width: 180px">
            <el-option v-for="group in groups" :key="group.id" :label="group.group_name" :value="group.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="开始时间"><el-input v-model="filters.start_time" placeholder="YYYY-MM-DD HH:mm:ss" /></el-form-item>
        <el-form-item label="结束时间"><el-input v-model="filters.end_time" placeholder="YYYY-MM-DD HH:mm:ss" /></el-form-item>
        <el-form-item><el-button type="primary" :loading="loading" @click="load">查询</el-button></el-form-item>
        <el-form-item><el-button @click="exportRecords">导出</el-button></el-form-item>
      </el-form>
    </el-card>

    <el-card style="margin-top: 16px">
      <template #header>进出记录</template>
      <el-table :data="records" size="small" v-loading="loading">
        <el-table-column prop="plate_no" label="车牌号" />
        <el-table-column prop="true_name" label="姓名" />
        <el-table-column prop="mobile" label="手机号" />
        <el-table-column prop="group_name" label="用户组" />
        <el-table-column prop="in_out_time" label="进出时间" width="170" />
        <el-table-column prop="inout_flag" label="方向" width="80" />
        <el-table-column prop="is_open_door" label="开闸状态" width="100" />
        <el-table-column prop="door_name" label="通道" />
      </el-table>
    </el-card>
  </div>
</template>
