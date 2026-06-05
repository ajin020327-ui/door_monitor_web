<script setup>
import { ref } from 'vue'

const username = ref('')
const password = ref('')
</script>

<template>
  <div class="login-page">
    <div class="login-panel">
      <div class="login-card">
        <div class="brand" style="height: auto; padding: 0 0 28px; border: 0">
          <span class="brand__mark">D</span>
          <span class="brand__content">
            <span class="brand__title" style="color: var(--text)">Door Monitor</span>
            <span class="brand__subtitle">Vehicle Gate Platform</span>
          </span>
        </div>
        <h1 class="page-title" style="font-size: 28px">登录</h1>
        <div class="page-subtitle" style="margin-bottom: 22px">进入车辆道闸管理后台。</div>
        <el-form method="post" action="/login">
          <el-form-item>
            <el-input v-model="username" name="username" placeholder="用户名" size="large" />
          </el-form-item>
          <el-form-item>
            <el-input v-model="password" name="password" type="password" placeholder="密码" size="large" show-password />
          </el-form-item>
          <el-button type="primary" native-type="submit" size="large" style="width: 100%">登录</el-button>
        </el-form>
      </div>
    </div>
    <div class="login-visual">
      <h1>车辆道闸监控与通行管理</h1>
      <p>统一查看摄像头预览、通行记录、车辆权限和报表数据。</p>
    </div>
  </div>
</template>
