<script setup>
import { onMounted, ref } from 'vue'

import { apiGet, apiPost } from '../services/api'

const loading = ref(false)
const groups = ref([])
const doors = ref([])
const form = ref({ group_name: '', allowed_door_codes: '' })

async function load() {
  loading.value = true
  try {
    const [groupsRes, doorsRes] = await Promise.all([apiGet('/api/user-groups'), apiGet('/api/doors')])
    groups.value = groupsRes.data.data || []
    doors.value = doorsRes.data.data || []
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
  <div>
    <el-card>
      <el-form :inline="true">
        <el-form-item label="用户组名称"><el-input v-model="form.group_name" /></el-form-item>
        <el-form-item label="允许通道代码"><el-input v-model="form.allowed_door_codes" placeholder="逗号分隔" /></el-form-item>
        <el-form-item><el-button type="primary" @click="save">保存</el-button></el-form-item>
      </el-form>
    </el-card>

    <el-card style="margin-top: 16px">
      <el-table :data="groups" size="small">
        <el-table-column prop="group_name" label="用户组" />
        <el-table-column prop="allowed_door_codes" label="通道代码" />
        <el-table-column prop="allowed_doors" label="允许通道" />
      </el-table>
    </el-card>
  </div>
</template>
