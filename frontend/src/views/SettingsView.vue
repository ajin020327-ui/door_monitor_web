<script setup>
import { onMounted, ref } from 'vue'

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
  <el-card>
    <el-form label-width="100px">
      <el-form-item label="Host"><el-input v-model="form.host" /></el-form-item>
      <el-form-item label="Port"><el-input v-model="form.port" /></el-form-item>
      <el-form-item label="用户名"><el-input v-model="form.username" /></el-form-item>
      <el-form-item label="密码"><el-input v-model="form.password" type="password" /></el-form-item>
      <el-form-item label="数据库"><el-input v-model="form.database" /></el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="save">保存</el-button>
        <el-button :loading="loading" @click="testConnection">测试连接</el-button>
      </el-form-item>
      <el-form-item><span>{{ result }}</span></el-form-item>
    </el-form>
  </el-card>
</template>
