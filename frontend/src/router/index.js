import { createRouter, createWebHistory } from 'vue-router'

import AppLayout from '../layouts/AppLayout.vue'
import DashboardView from '../views/DashboardView.vue'
import RecordsView from '../views/RecordsView.vue'
import GateControlView from '../views/GateControlView.vue'
import ReportsView from '../views/ReportsView.vue'
import VehiclesView from '../views/VehiclesView.vue'
import GroupsView from '../views/GroupsView.vue'
import SettingsView from '../views/SettingsView.vue'
import LoginView from '../views/LoginView.vue'

const routes = [
  { path: '/login', component: LoginView },
  {
    path: '/',
    component: AppLayout,
    children: [
      { path: '', redirect: '/dashboard' },
      { path: 'dashboard', component: DashboardView },
      { path: 'records', component: RecordsView },
      { path: 'gate-control', component: GateControlView },
      { path: 'reports', component: ReportsView },
      { path: 'vehicles', component: VehiclesView },
      { path: 'groups', component: GroupsView },
      { path: 'settings', component: SettingsView }
    ]
  }
]

export default createRouter({
  history: createWebHistory(),
  routes
})
