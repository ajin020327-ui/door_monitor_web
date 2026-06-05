<script setup>
import { computed, onMounted, ref } from 'vue'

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
  <div>
    <el-card>
      <el-space>
        <el-button :loading="loading" @click="load">刷新</el-button>
        <el-radio-group v-model="currentGate">
          <el-radio-button label="">全部</el-radio-button>
          <el-radio-button v-for="gate in gates" :key="gate" :label="gate">{{ gate }}</el-radio-button>
        </el-radio-group>
        <el-tag :type="connected ? 'success' : 'info'" size="small">
          事件总线：{{ connected ? '已连接' : '未连接' }}
        </el-tag>
      </el-space>
    </el-card>

    <el-row :gutter="12" style="margin-top: 16px">
      <el-col v-for="camera in filteredStreams" :key="camera.id" :span="12" style="margin-bottom: 12px">
        <CameraPreviewCard :camera="camera" :events="events" />
      </el-col>
    </el-row>

    <el-card style="margin-top: 16px">
      <template #header>实时事件</template>
      <el-table :data="events.slice(0, 20)" size="small">
        <el-table-column prop="type" label="类型" width="140" />
        <el-table-column prop="gate" label="通道" width="120" />
        <el-table-column prop="door_id" label="door" width="80" />
        <el-table-column prop="plate_no" label="车牌" />
        <el-table-column prop="door_open" label="开闸" width="80" />
        <el-table-column prop="ts" label="时间戳" />
      </el-table>
    </el-card>
  </div>
</template>
