<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Camera, Picture, Refresh, SwitchButton, VideoCamera } from '@element-plus/icons-vue'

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
  if (previewMode.value === 'webrtc' && hasWebrtc.value) return 'WebRTC'
  if (previewMode.value === 'snapshot' || streamFailed.value) return '快照'
  return 'MJPEG'
})

const statusType = computed(() => (props.camera.status === 'online' ? 'success' : 'info'))
const statusText = computed(() => (props.camera.status === 'online' ? '在线' : props.camera.status || '未知'))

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
  <el-card class="camera-card">
    <template #header>
      <div class="camera-card__head">
        <div>
          <div class="camera-card__name">{{ camera.name || camera.gate || '摄像头' }}</div>
          <div class="camera-card__meta">{{ camera.gate || '未分组' }} · Door {{ camera.id || '-' }}</div>
        </div>
        <div class="camera-card__tags">
          <el-tag v-if="doorOpen !== null" size="small" :type="doorOpen ? 'warning' : 'info'">
            {{ doorOpen ? '闸门开启' : '闸门关闭' }}
          </el-tag>
          <el-tag size="small" :type="statusType">{{ statusText }} / {{ modeLabel }}</el-tag>
        </div>
      </div>
    </template>

    <div class="camera-stage">
      <iframe
        v-if="previewMode === 'webrtc' && hasWebrtc"
        :src="camera.webrtcUrl"
        :title="camera.name || 'camera'"
        allow="autoplay; fullscreen; picture-in-picture"
        class="camera-stage__media"
      />
      <img
        v-else-if="imageUrl"
        :src="imageUrl"
        :alt="camera.name || 'camera'"
        class="camera-stage__media"
        @load="handleImageLoad"
        @error="handleImageError"
      />
      <el-empty v-else class="camera-stage__empty" description="暂无视频流" />
      <div class="camera-stage__overlay">
        <span>{{ modeLabel }}</span>
        <span v-if="streamFailed">已切换快照</span>
      </div>
    </div>

    <div class="camera-card__footer">
      <div class="camera-card__plate">
        <span class="camera-card__plate-label">最近车牌</span>
        <strong>{{ lastPlate || '-' }}</strong>
      </div>
      <div class="camera-card__controls">
        <el-tooltip v-if="hasWebrtc" content="WebRTC 预览" placement="top">
          <el-button :icon="VideoCamera" circle @click="useWebrtc" />
        </el-tooltip>
        <el-tooltip content="MJPEG 预览" placement="top">
          <el-button :icon="Refresh" circle @click="useMjpeg" />
        </el-tooltip>
        <el-tooltip content="快照预览" placement="top">
          <el-button :icon="Picture" circle @click="useSnapshot" />
        </el-tooltip>
        <el-tooltip content="抓拍" placement="top">
          <el-button :icon="Camera" circle :loading="loading" @click="captureSnapshot" />
        </el-tooltip>
        <el-tooltip content="开闸" placement="top">
          <el-button type="primary" :icon="SwitchButton" circle :loading="loading" @click="openGate" />
        </el-tooltip>
      </div>
    </div>
  </el-card>
</template>

<style scoped>
.camera-card.el-card {
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--line-soft);
  border-radius: 8px;
  box-shadow: 0 10px 24px rgba(31, 41, 55, 0.07);
}

.camera-card :deep(.el-card__header) {
  padding: 13px 14px;
  border-bottom-color: var(--line-soft);
}

.camera-card :deep(.el-card__body) {
  padding: 0;
}

.camera-card__head {
  min-height: 42px;
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.camera-card__name {
  font-size: 15px;
  font-weight: 750;
  color: var(--text);
}

.camera-card__meta {
  margin-top: 3px;
  color: var(--muted);
  font-size: 12px;
}

.camera-card__tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}

.camera-stage {
  position: relative;
  aspect-ratio: 16 / 9;
  min-height: 220px;
  overflow: hidden;
  background: #0b1220;
}

.camera-stage__media {
  width: 100%;
  height: 100%;
  display: block;
  border: 0;
  object-fit: cover;
  background: #0b1220;
}

.camera-stage__empty {
  height: 100%;
  background: #0b1220;
}

.camera-stage__overlay {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 10px;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: #dbeafe;
  font-size: 12px;
  pointer-events: none;
}

.camera-stage__overlay span {
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
}

.camera-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-top: 1px solid var(--line-soft);
  background: var(--surface);
}

.camera-card__plate {
  min-width: 110px;
}

.camera-card__plate-label {
  display: block;
  margin-bottom: 3px;
  color: var(--muted);
  font-size: 12px;
}

.camera-card__controls {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}
</style>
