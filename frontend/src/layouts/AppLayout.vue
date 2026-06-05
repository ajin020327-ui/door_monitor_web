<template>
  <el-container style="min-height: 100vh">
    <el-aside width="220px">
      <el-menu router :default-active="$route.path">
        <el-menu-item index="/dashboard">仪表盘</el-menu-item>
        <el-menu-item index="/records">进出记录</el-menu-item>
        <el-menu-item index="/gate-control">道闸控制</el-menu-item>
        <el-menu-item index="/reports">统计报表</el-menu-item>
        <el-menu-item index="/vehicles">车辆管理</el-menu-item>
        <el-menu-item index="/groups">用户组</el-menu-item>
        <el-menu-item index="/settings">系统设置</el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-header>车辆道闸平台</el-header>
      <el-main>
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>
