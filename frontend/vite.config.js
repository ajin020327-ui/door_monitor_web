import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3001',
      '/login': 'http://localhost:3001',
      '/logout': 'http://localhost:3001',
      '/query-records': 'http://localhost:3001',
      '/export-records': 'http://localhost:3001',
      '/query-car-info': 'http://localhost:3001',
      '/export-car-info': 'http://localhost:3001',
      '/get-kinds': 'http://localhost:3001',
      '/get-user-groups': 'http://localhost:3001',
      '/add-car': 'http://localhost:3001',
      '/deleteBatch': 'http://localhost:3001',
      '/batch-extend-cars': 'http://localhost:3001',
      '/get-car-group': 'http://localhost:3001',
      '/update-car-time': 'http://localhost:3001',
      '/download-car-template': 'http://localhost:3001',
      '/batch-import-cars': 'http://localhost:3001',
      '/save-config': 'http://localhost:3001',
      '/test-connection': 'http://localhost:3001'
    }
  }
})
