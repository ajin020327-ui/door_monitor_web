<script setup>
import { onMounted, ref } from 'vue'

import { apiGet } from '../services/api'
import CameraPreviewCard from '../components/camera/CameraPreviewCard.vue'

const loading = ref(false)
const stats = ref({})
const recent = ref([])
const streams = ref([])

async function load() {
  loading.value = true
  try {
    const [overviewRes, streamsRes] = await Promise.all([
      apiGet('/api/dashboard/overview'),
      apiGet('/api/camera/streams')
    ])
    const overview = overviewRes.data
    stats.value = overview.stats || {}
    recent.value = overview.recent || []
    streams.value = streamsRes.data.streams || []
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <el-button :loading="loading" @click="load">刷新</el-button>
    <el-row :gutter="12" style="margin-top: 12px">
      <el-col :span="4"><el-card>车辆总数：{{ stats.totalVehicles ?? '-' }}</el-card></el-col>
      <el-col :span="4"><el-card>当前在场：{{ stats.currentIn ?? '-' }}</el-card></el-col>
      <el-col :span="4"><el-card>今日入场：{{ stats.todayIn ?? '-' }}</el-card></el-col>
      <el-col :span="4"><el-card>今日出场：{{ stats.todayOut ?? '-' }}</el-card></el-col>
      <el-col :span="4"><el-card>通道总数：{{ stats.totalDoors ?? '-' }}</el-card></el-col>
      <el-col :span="4"><el-card>用户组：{{ stats.totalGroups ?? '-' }}</el-card></el-col>
    </el-row>

    <el-card style="margin-top: 16px">
      <template #header>最近记录</template>
      <el-table :data="recent" size="small">
        <el-table-column prop="plate_no" label="车牌号" />
        <el-table-column prop="in_out_time" label="时间" />
        <el-table-column prop="door_name" label="通道" />
        <el-table-column prop="inout_flag" label="状态" width="80" />
      </el-table>
    </el-card>

    <el-card style="margin-top: 16px">
      <template #header>摄像头预览</template>
      <el-row :gutter="12">
        <el-col v-for="camera in streams" :key="camera.id" :span="8" style="margin-bottom: 12px">
          <CameraPreviewCard :camera="camera" />
        </el-col>
      </el-row>
    </el-card>
  </div>
</template>
