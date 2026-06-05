// 集中读取环境变量与项目路径，是配置的唯一来源。
// 业务代码一律从这里取值，不再各处散读 process.env / 拼路径。
require('dotenv').config();
const path = require('path');

// 项目根目录：本文件位于 src/config/ 下，向上两级即根。
// 视图、静态资源、db-config.json、temp 都挂在根，统一从这里解析。
const rootDir = path.resolve(__dirname, '..', '..');

module.exports = {
  port: process.env.PORT || 3001,
  sessionSecret: process.env.SESSION_SECRET || 'parking-system-secret-key',
  admin: {
    username: process.env.ADMIN_USERNAME || 'admin',
    passwordHash: process.env.ADMIN_PASSWORD_HASH || ''
  },
  saltRounds: 10,
  rootDir,
  paths: {
    views: path.join(rootDir, 'views'),
    public: path.join(rootDir, 'public'),
    dbConfigFile: path.join(rootDir, 'db-config.json'),
    tempDir: path.join(rootDir, 'temp')
  }
};
