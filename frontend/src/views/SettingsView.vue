<script setup>
import { onMounted, ref } from 'vue'
import { Connection, Finished } from '@element-plus/icons-vue'

import { apiGet, apiPost } from '../services/api'

const form = ref({ host: '', port: 3306, username: '', password: '', database: '' })
const loading = ref(false)
const result = ref('')

async function load() {
  const response = await apiGet('/api/settings')
  form.value = { ...form.value, ...(response.data.config || {}) }
}

async function save() {
  loading.value = true
  try {
    const response = await apiPost('/save-config', form.value)
    result.value = response.data.saved ? '保存成功' : '保存失败'
  } finally {
    loading.value = false
  }
}

async function testConnection() {
  loading.value = true
  try {
    const response = await apiPost('/test-connection', form.value)
    result.value = response.data.connected ? '连接成功' : '连接失败'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="page-shell">
    <div class="page-header">
      <div>
        <h1 class="page-title">系统设置</h1>
        <div class="page-subtitle">维护数据库连接参数并进行连接测试。</div>
      </div>
      <div v-if="result" class="page-actions">
        <el-tag :type="result.includes('成功') ? 'success' : 'danger'">{{ result }}</el-tag>
      </div>
    </div>

    <el-card class="panel" style="max-width: 760px">
      <template #header>数据库配置</template>
      <el-form label-width="110px">
        <el-form-item label="Host"><el-input v-model="form.host" placeholder="127.0.0.1" /></el-form-item>
        <el-form-item label="Port"><el-input v-model="form.port" /></el-form-item>
        <el-form-item label="用户名"><el-input v-model="form.username" /></el-form-item>
        <el-form-item label="密码"><el-input v-model="form.password" type="password" show-password /></el-form-item>
        <el-form-item label="数据库"><el-input v-model="form.database" /></el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Finished" :loading="loading" @click="save">保存</el-button>
          <el-button :icon="Connection" :loading="loading" @click="testConnection">测试连接</el-button>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>
