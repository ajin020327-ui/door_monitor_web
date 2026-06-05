<script setup>
import { ref } from 'vue'

const username = ref('')
const password = ref('')
</script>

<template>
  <div style="max-width: 360px; margin: 120px auto">
    <el-card>
      <h2>登录</h2>
      <el-form method="post" action="/login">
        <el-form-item>
          <el-input v-model="username" name="username" placeholder="用户名" />
        </el-form-item>
        <el-form-item>
          <el-input v-model="password" name="password" type="password" placeholder="密码" />
        </el-form-item>
        <el-button type="primary" native-type="submit">登录</el-button>
      </el-form>
    </el-card>
  </div>
</template>
