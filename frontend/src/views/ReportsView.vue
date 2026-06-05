<script setup>
import { computed, onMounted, ref } from 'vue'
import { Refresh } from '@element-plus/icons-vue'

import { apiGet } from '../services/api'

const loading = ref(false)
const days = ref(7)
const summary = ref({})
const daily = ref([])

const maxValue = computed(() => {
  const values = daily.value.flatMap((item) => [item.in || 0, item.out || 0])
  return Math.max(...values, 1)
})

const metrics = computed(() => [
  { label: '入场总数', value: summary.value.totalIn, hint: `${days.value} 天累计`, tone: 'metric-card--primary' },
  { label: '出场总数', value: summary.value.totalOut, hint: `${days.value} 天累计`, tone: 'metric-card--amber' },
  { label: '日均流量', value: summary.value.avgPerDay, hint: '入出合计均值', tone: 'metric-card--teal' },
  { label: '通道数量', value: summary.value.totalDoors, hint: '已配置通道', tone: '' }
])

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
  <div class="page-shell">
    <div class="page-header">
      <div>
        <h1 class="page-title">统计报表</h1>
        <div class="page-subtitle">查看最近通行趋势、入出场对比和通道规模。</div>
      </div>
      <div class="page-actions">
        <el-select v-model="days" style="width: 140px" @change="load">
          <el-option :value="7" label="最近 7 天" />
          <el-option :value="30" label="最近 30 天" />
          <el-option :value="90" label="最近 90 天" />
        </el-select>
        <el-button type="primary" :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
      </div>
    </div>

    <section class="metric-grid" style="grid-template-columns: repeat(4, minmax(140px, 1fr))" v-loading="loading">
      <div v-for="metric in metrics" :key="metric.label" class="metric-card" :class="metric.tone">
        <div class="metric-card__label">{{ metric.label }}</div>
        <div class="metric-card__value">{{ metric.value ?? '-' }}</div>
        <div class="metric-card__hint">{{ metric.hint }}</div>
      </div>
    </section>

    <el-card class="panel" v-loading="loading">
      <template #header>每日进出趋势</template>
      <div v-if="daily.length" class="report-bars">
        <div v-for="item in daily" :key="item.date" class="report-row">
          <strong>{{ item.date }}</strong>
          <div>
            <div class="bar-label">入场 {{ item.in }}</div>
            <div class="bar-track">
              <div class="bar-fill bar-fill--in" :style="{ width: barWidth(item.in) }" />
            </div>
          </div>
          <div>
            <div class="bar-label">出场 {{ item.out }}</div>
            <div class="bar-track">
              <div class="bar-fill bar-fill--out" :style="{ width: barWidth(item.out) }" />
            </div>
          </div>
        </div>
      </div>
      <el-empty v-else description="暂无数据" />
    </el-card>

    <el-card class="panel">
      <template #header>每日进出明细</template>
      <el-table class="data-table" :data="daily" size="small">
        <el-table-column prop="date" label="日期" />
        <el-table-column prop="in" label="入场" />
        <el-table-column prop="out" label="出场" />
      </el-table>
    </el-card>
  </div>
</template>
