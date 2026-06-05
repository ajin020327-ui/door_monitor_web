<script setup>
import { onMounted, ref } from 'vue'
import { Plus, Refresh } from '@element-plus/icons-vue'

import { apiGet, apiPost } from '../services/api'

const loading = ref(false)
const groups = ref([])
const form = ref({ group_name: '', allowed_door_codes: '' })

async function load() {
  loading.value = true
  try {
    const [groupsRes] = await Promise.all([apiGet('/api/user-groups'), apiGet('/api/doors')])
    groups.value = groupsRes.data.data || []
  } finally {
    loading.value = false
  }
}

async function save() {
  await apiPost('/api/user-groups', form.value)
  form.value = { group_name: '', allowed_door_codes: '' }
  await load()
}

onMounted(load)
</script>

<template>
  <div class="page-shell">
    <div class="page-header">
      <div>
        <h1 class="page-title">用户组</h1>
        <div class="page-subtitle">配置用户组可通行的通道代码，用于车辆权限控制。</div>
      </div>
      <div class="page-actions">
        <el-button :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
      </div>
    </div>

    <el-card class="toolbar-card">
      <el-form class="toolbar-form" :inline="true">
        <el-form-item label="用户组名称"><el-input v-model="form.group_name" placeholder="例如：月租车" /></el-form-item>
        <el-form-item label="允许通道代码"><el-input v-model="form.allowed_door_codes" placeholder="逗号分隔，例如：1,2" /></el-form-item>
        <el-form-item><el-button type="primary" :icon="Plus" @click="save">保存</el-button></el-form-item>
      </el-form>
    </el-card>

    <el-card class="panel">
      <template #header>
        <div class="status-line">
          <span>用户组列表</span>
          <el-tag size="small" type="info">{{ groups.length }} 个</el-tag>
        </div>
      </template>
      <el-table class="data-table" :data="groups" size="small" v-loading="loading">
        <el-table-column prop="group_name" label="用户组" />
        <el-table-column prop="allowed_door_codes" label="通道代码" />
        <el-table-column prop="allowed_doors" label="允许通道" min-width="180" />
      </el-table>
    </el-card>
  </div>
</template>
