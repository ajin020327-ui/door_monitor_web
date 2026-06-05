<script setup>
import { computed, onMounted, ref } from 'vue'
import { Refresh } from '@element-plus/icons-vue'

import { apiGet } from '../services/api'
import CameraPreviewCard from '../components/camera/CameraPreviewCard.vue'
import { useCameraEvents } from '../composables/useCameraEvents'

const loading = ref(false)
const streams = ref([])
const gates = ref([])
const currentGate = ref('')

const { events, connected } = useCameraEvents()

const filteredStreams = computed(() => {
  if (!currentGate.value) return streams.value
  return streams.value.filter((item) => item.gate === currentGate.value)
})

async function load() {
  loading.value = true
  try {
    const response = await apiGet('/api/camera/streams')
    streams.value = response.data.streams || []
    gates.value = (response.data.gates || []).map((item) => item.gate)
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
        <h1 class="page-title">道闸控制</h1>
        <div class="page-subtitle">按出入口查看摄像头，执行抓拍、开闸和实时事件监控。</div>
      </div>
      <div class="page-actions">
        <el-tag :type="connected ? 'success' : 'info'">
          事件总线：{{ connected ? '已连接' : '未连接' }}
        </el-tag>
        <el-button type="primary" :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
      </div>
    </div>

    <el-card class="toolbar-card">
      <el-space wrap>
        <span>通道筛选</span>
        <el-radio-group v-model="currentGate">
          <el-radio-button label="">全部</el-radio-button>
          <el-radio-button v-for="gate in gates" :key="gate" :label="gate">{{ gate }}</el-radio-button>
        </el-radio-group>
      </el-space>
    </el-card>

    <div v-if="filteredStreams.length" class="camera-grid" v-loading="loading">
      <CameraPreviewCard v-for="camera in filteredStreams" :key="camera.id" :camera="camera" :events="events" />
    </div>
    <el-card v-else class="panel">
      <el-empty description="暂无可用摄像头" />
    </el-card>

    <el-card class="panel">
      <template #header>
        <div class="status-line">
          <span>实时事件</span>
          <el-tag size="small" type="info">{{ events.length }} 条</el-tag>
        </div>
      </template>
      <el-table class="data-table" :data="events.slice(0, 20)" size="small">
        <el-table-column prop="type" label="类型" width="150" />
        <el-table-column prop="gate" label="通道" width="140" />
        <el-table-column prop="door_id" label="Door" width="80" />
        <el-table-column prop="plate_no" label="车牌" />
        <el-table-column prop="door_open" label="开闸" width="90" />
        <el-table-column prop="ts" label="时间戳" min-width="160" />
      </el-table>
    </el-card>
  </div>
</template>
