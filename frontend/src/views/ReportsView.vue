<script setup>
import { computed, onMounted, ref } from 'vue'

import { apiGet } from '../services/api'

const loading = ref(false)
const days = ref(7)
const summary = ref({})
const daily = ref([])

const maxValue = computed(() => {
  const values = daily.value.flatMap((item) => [item.in || 0, item.out || 0])
  return Math.max(...values, 1)
})

async function load() {
  loading.value = true
  try {
    const response = await apiGet('/api/dashboard/traffic', { params: { days: days.value } })
    summary.value = response.data.summary || {}
    daily.value = response.data.daily || []
  } finally {
    loading.value = false
  }
}

function barWidth(value) {
  return `${Math.max(4, Math.round(((value || 0) / maxValue.value) * 100))}%`
}

onMounted(load)
</script>

<template>
  <div>
    <el-card>
      <el-space>
        <span>统计范围</span>
        <el-select v-model="days" style="width: 140px" @change="load">
          <el-option :value="7" label="最近 7 天" />
          <el-option :value="30" label="最近 30 天" />
          <el-option :value="90" label="最近 90 天" />
        </el-select>
        <el-button type="primary" :loading="loading" @click="load">刷新</el-button>
      </el-space>
    </el-card>

    <el-row :gutter="12" style="margin-top: 16px">
      <el-col :span="6"><el-card>入场总数：{{ summary.totalIn ?? '-' }}</el-card></el-col>
      <el-col :span="6"><el-card>出场总数：{{ summary.totalOut ?? '-' }}</el-card></el-col>
      <el-col :span="6"><el-card>日均流量：{{ summary.avgPerDay ?? '-' }}</el-card></el-col>
      <el-col :span="6"><el-card>通道数量：{{ summary.totalDoors ?? '-' }}</el-card></el-col>
    </el-row>

    <el-card style="margin-top: 16px" v-loading="loading">
      <template #header>每日进出趋势</template>
      <div v-if="daily.length" style="display: flex; flex-direction: column; gap: 10px">
        <div v-for="item in daily" :key="item.date" style="display: grid; grid-template-columns: 70px 1fr 1fr; gap: 12px; align-items: center">
          <strong>{{ item.date }}</strong>
          <div>
            <div style="font-size: 12px; margin-bottom: 2px">入 {{ item.in }}</div>
            <div style="height: 10px; background: #edf2ff; border-radius: 6px">
              <div :style="{ width: barWidth(item.in), height: '10px', background: '#409eff', borderRadius: '6px' }" />
            </div>
          </div>
          <div>
            <div style="font-size: 12px; margin-bottom: 2px">出 {{ item.out }}</div>
            <div style="height: 10px; background: #fef0f0; border-radius: 6px">
              <div :style="{ width: barWidth(item.out), height: '10px', background: '#f56c6c', borderRadius: '6px' }" />
            </div>
          </div>
        </div>
      </div>
      <el-empty v-else description="暂无数据" />
    </el-card>

    <el-card style="margin-top: 16px">
      <template #header>每日进出明细</template>
      <el-table :data="daily" size="small">
        <el-table-column prop="date" label="日期" />
        <el-table-column prop="in" label="入场" />
        <el-table-column prop="out" label="出场" />
      </el-table>
    </el-card>
  </div>
</template>
