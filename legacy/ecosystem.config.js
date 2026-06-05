// PM2 进程配置——替代原先脆弱的 start_service.bat + 自动生成的 start_server.vbs + schtasks(SYSTEM/onstart) 链路。
// 端口、会话密钥、管理员哈希、数据库配置等仍由 .env / db-config.json 提供
// （src/config 会通过 dotenv 从本目录加载 .env）。
// 安装与开机自启见 docs/DEPLOYMENT.md。
module.exports = {
  apps: [
    {
      name: 'parking-system',
      script: 'src/server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production'
      }
    }
  ]
};
