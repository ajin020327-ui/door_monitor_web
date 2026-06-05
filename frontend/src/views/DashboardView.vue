<script setup>
import { computed, onMounted, ref } from 'vue'
import { Refresh } from '@element-plus/icons-vue'

import { apiGet } from '../services/api'
import CameraPreviewCard from '../components/camera/CameraPreviewCard.vue'

const loading = ref(false)
const stats = ref({})
const recent = ref([])
const streams = ref([])

const metrics = computed(() => [
  { label: '车辆总数', value: stats.value.totalVehicles, hint: '已登记车辆', tone: 'metric-card--primary' },
  { label: '当前在场', value: stats.value.currentIn, hint: '场内车辆', tone: 'metric-card--teal' },
  { label: '今日入场', value: stats.value.todayIn, hint: '入场记录', tone: '' },
  { label: '今日出场', value: stats.value.todayOut, hint: '出场记录', tone: 'metric-card--amber' },
  { label: '通道总数', value: stats.value.totalDoors, hint: '道闸/摄像头', tone: '' },
  { label: '用户组', value: stats.value.totalGroups, hint: '权限分组', tone: '' }
])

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
  <div class="page-shell">
    <div class="page-header">
      <div>
        <h1 class="page-title">仪表盘</h1>
        <div class="page-subtitle">汇总车辆、通道、今日通行和摄像头状态。</div>
      </div>
      <div class="page-actions">
        <el-button type="primary" :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
      </div>
    </div>

    <section class="metric-grid" v-loading="loading">
      <div v-for="metric in metrics" :key="metric.label" class="metric-card" :class="metric.tone">
        <div class="metric-card__label">{{ metric.label }}</div>
        <div class="metric-card__value">{{ metric.value ?? '-' }}</div>
        <div class="metric-card__hint">{{ metric.hint }}</div>
      </div>
    </section>

    <el-card class="panel">
      <template #header>最近进出记录</template>
      <el-table class="data-table" :data="recent" size="small">
        <el-table-column prop="plate_no" label="车牌号" />
        <el-table-column prop="in_out_time" label="时间" min-width="160" />
        <el-table-column prop="door_name" label="通道" />
        <el-table-column prop="inout_flag" label="方向" width="90" />
      </el-table>
    </el-card>

    <el-card class="panel">
      <template #header>
        <div class="status-line">
          <span>摄像头预览</span>
          <el-tag size="small" type="info">{{ streams.length }} 路</el-tag>
        </div>
      </template>
      <div v-if="streams.length" class="camera-grid">
        <CameraPreviewCard v-for="camera in streams" :key="camera.id" :camera="camera" />
      </div>
      <el-empty v-else description="暂无摄像头" />
    </el-card>
  </div>
</template>
