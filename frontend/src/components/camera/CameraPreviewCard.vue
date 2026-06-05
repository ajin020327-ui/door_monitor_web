<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { apiPost } from '../../services/api'

const props = defineProps({
  camera: {
    type: Object,
    required: true
  },
  events: {
    type: Array,
    default: () => []
  },
  mode: {
    type: String,
    default: 'mjpeg'
  },
  refreshInterval: {
    type: Number,
    default: 2000
  }
})

const loading = ref(false)
const streamFailed = ref(false)
const snapshotKey = ref(Date.now())
const lastPlate = ref('')
const doorOpen = ref(null)
const previewMode = ref('webrtc')
const mjpegKey = ref(Date.now())
let mjpegTimeout = null

const hasWebrtc = computed(() => props.mode !== 'snapshot' && !!props.camera?.webrtcUrl)

const imageUrl = computed(() => {
  if (!props.camera?.id) return ''
  if (previewMode.value === 'mjpeg' && props.mode !== 'snapshot' && props.camera.mjpegUrl && !streamFailed.value) return `${props.camera.mjpegUrl}?t=${mjpegKey.value}`
  if (props.camera.snapshotUrl) return `${props.camera.snapshotUrl}?t=${snapshotKey.value}`
  return ''
})

const modeLabel = computed(() => {
  if (previewMode.value === 'webrtc' && hasWebrtc.value) return 'webrtc'
  if (previewMode.value === 'snapshot' || streamFailed.value) return 'snapshot'
  return 'mjpeg'
})

const timer = window.setInterval(() => {
  if ((previewMode.value === 'snapshot' || props.mode === 'snapshot' || streamFailed.value) && props.camera?.snapshotUrl) {
    snapshotKey.value = Date.now()
  }
}, props.refreshInterval)

function clearMjpegTimeout() {
  if (mjpegTimeout) {
    window.clearTimeout(mjpegTimeout)
    mjpegTimeout = null
  }
}

function armMjpegTimeout() {
  clearMjpegTimeout()
  if (previewMode.value !== 'mjpeg' || props.mode === 'snapshot' || !props.camera?.mjpegUrl || streamFailed.value) return
  mjpegTimeout = window.setTimeout(() => {
    if (previewMode.value === 'mjpeg') {
      streamFailed.value = true
      previewMode.value = 'snapshot'
      snapshotKey.value = Date.now()
    }
  }, 8000)
}

onBeforeUnmount(() => {
  window.clearInterval(timer)
  clearMjpegTimeout()
})

watch(imageUrl, armMjpegTimeout, { immediate: true })

watch(
  () => props.camera?.id,
  () => {
    streamFailed.value = false
    previewMode.value = hasWebrtc.value ? 'webrtc' : 'mjpeg'
    mjpegKey.value = Date.now()
    snapshotKey.value = Date.now()
  }
)

watch(
  () => props.events,
  (events) => {
    if (!events || !events.length || !props.camera?.id) return
    const newest = events.find((evt) => Number(evt.door_id) === Number(props.camera.id))
    if (!newest) return
    if (newest.type === 'vehicle_arrival' && newest.plate_no) {
      lastPlate.value = newest.plate_no
      snapshotKey.value = Date.now()
    } else if (newest.type === 'door_state') {
      doorOpen.value = !!newest.door_open
    }
  },
  { deep: true }
)

function handleImageError() {
  if (previewMode.value === 'mjpeg' && props.camera?.snapshotUrl) {
    clearMjpegTimeout()
    streamFailed.value = true
    previewMode.value = 'snapshot'
    snapshotKey.value = Date.now()
  }
}

function handleImageLoad() {
  if (previewMode.value === 'mjpeg') {
    clearMjpegTimeout()
  }
}

function useWebrtc() {
  if (!hasWebrtc.value) return
  streamFailed.value = false
  previewMode.value = 'webrtc'
}

function useMjpeg() {
  streamFailed.value = false
  previewMode.value = 'mjpeg'
  mjpegKey.value = Date.now()
}

function useSnapshot() {
  previewMode.value = 'snapshot'
  snapshotKey.value = Date.now()
}

async function captureSnapshot() {
  if (!props.camera?.id) return
  loading.value = true
  try {
    await apiPost(`/api/camera/${props.camera.id}/capture`)
    ElMessage.success('抓拍命令已发送')
    previewMode.value = 'snapshot'
    snapshotKey.value = Date.now()
    if (!streamFailed.value && props.mode !== 'snapshot' && !hasWebrtc.value) {
      window.setTimeout(() => {
        previewMode.value = 'mjpeg'
        mjpegKey.value = Date.now()
      }, 2500)
    }
  } finally {
    loading.value = false
  }
}

async function openGate() {
  if (!props.camera?.id) return
  loading.value = true
  try {
    await apiPost(`/api/camera/${props.camera.id}/open-gate`)
    ElMessage.success('开闸命令已发送')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <el-card>
    <template #header>
      <el-space style="width: 100%; justify-content: space-between">
        <span>{{ camera.name || camera.gate || '摄像头' }}</span>
        <el-space>
          <el-tag v-if="doorOpen !== null" size="small" :type="doorOpen ? 'warning' : 'info'">
            {{ doorOpen ? '开闸中' : '已落杆' }}
          </el-tag>
          <el-tag size="small" :type="camera.status === 'online' ? 'success' : 'info'">
            {{ camera.status || '-' }} / {{ modeLabel }}
          </el-tag>
        </el-space>
      </el-space>
    </template>

    <iframe
      v-if="previewMode === 'webrtc' && hasWebrtc"
      :src="camera.webrtcUrl"
      :title="camera.name || 'camera'"
      allow="autoplay; fullscreen; picture-in-picture"
      style="width: 100%; height: 220px; border: 0; background: #111a2e"
    />
    <img
      v-else-if="imageUrl"
      :src="imageUrl"
      :alt="camera.name || 'camera'"
      style="width: 100%; height: 220px; object-fit: cover; background: #111a2e"
      @load="handleImageLoad"
      @error="handleImageError"
    />
    <el-empty v-else description="暂无视频流" />

    <div v-if="lastPlate" style="margin-top: 8px; font-size: 13px; color: #4f8cf7">
      最近车牌：{{ lastPlate }}
    </div>

    <el-space style="margin-top: 12px">
      <el-button v-if="hasWebrtc" size="small" @click="useWebrtc">WebRTC</el-button>
      <el-button size="small" @click="useMjpeg">MJPEG</el-button>
      <el-button size="small" @click="useSnapshot">快照</el-button>
      <el-button size="small" :loading="loading" @click="captureSnapshot">抓拍</el-button>
      <el-button size="small" type="primary" :loading="loading" @click="openGate">开闸</el-button>
    </el-space>
  </el-card>
</template>
