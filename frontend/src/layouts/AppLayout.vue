<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()

const navItems = [
  { path: '/dashboard', label: '仪表盘' },
  { path: '/records', label: '进出记录' },
  { path: '/gate-control', label: '道闸控制' },
  { path: '/reports', label: '统计报表' },
  { path: '/vehicles', label: '车辆管理' },
  { path: '/groups', label: '用户组' },
  { path: '/settings', label: '系统设置' }
]

const currentTitle = computed(() => navItems.find((item) => route.path.startsWith(item.path))?.label || '车辆道闸平台')
</script>

<template>
  <el-container class="app-frame">
    <el-aside class="app-aside" width="236px">
      <div class="brand">
        <span class="brand__mark">D</span>
        <span class="brand__content">
          <span class="brand__title">Door Monitor</span>
          <span class="brand__subtitle">Vehicle Gate Platform</span>
        </span>
      </div>
      <el-menu class="app-menu" router :default-active="$route.path">
        <el-menu-item v-for="item in navItems" :key="item.path" :index="item.path">
          <span class="nav-dot" />
          <span>{{ item.label }}</span>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="app-header">
        <div class="header-title">{{ currentTitle }}</div>
        <div class="header-meta">
          <el-tag size="small" type="success">运行中</el-tag>
          <span>localhost:3001</span>
        </div>
      </el-header>
      <el-main class="app-main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>
