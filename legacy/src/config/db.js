// 数据访问基础设施：db-config.json 读写 + 共享连接池 + 事务封装。
// 所有 repository/service 通过 getConn()/withTransaction() 拿连接，杜绝每请求建连。
const mysql = require('mysql2/promise');
const fs = require('fs');
const { paths } = require('./index');

const CONFIG_FILE = paths.dbConfigFile;

// 读取数据库配置（闸机厂商库 pk_box 的连接参数）
function readDbConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
    return null;
  } catch (error) {
    console.error('读取数据库配置失败:', error);
    return null;
  }
}

// 保存数据库配置
function saveDbConfig(config) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
    return true;
  } catch (error) {
    console.error('保存数据库配置失败:', error);
    return false;
  }
}

// 一次性连接，仅用于 /test-connection 测试用户在设置页填写的参数（不走池）
async function createDbConnection(config) {
  return mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.username,
    password: config.password,
    database: config.database
  });
}

// ---------- 连接池 ----------
// 基于已保存的 db-config.json 维护一个共享池，全程复用。
let pool = null;

function getPool() {
  if (!pool) {
    const config = readDbConfig();
    if (!config) return null;
    pool = mysql.createPool({
      host: config.host,
      port: config.port,
      user: config.username,
      password: config.password,
      database: config.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });
  }
  return pool;
}

// 从池中获取一个连接；配置缺失时抛出统一错误，由 errorHandler 翻译为「数据库配置未设置」。
async function getConn() {
  const p = getPool();
  if (!p) {
    const err = new Error('数据库配置未设置');
    err.code = 'NO_DB_CONFIG';
    throw err;
  }
  return p.getConnection();
}

// 配置变更后重建池，使新配置立即生效（/save-config 调用）。
function resetPool() {
  if (pool) {
    const old = pool;
    pool = null;
    old.end().catch(() => {});
  }
}

// 事务封装：自动获取连接、提交/回滚、释放，杜绝忘记 release。
async function withTransaction(fn) {
  const connection = await getConn();
  try {
    await connection.beginTransaction();
    const result = await fn(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  readDbConfig,
  saveDbConfig,
  createDbConnection,
  getPool,
  getConn,
  resetPool,
  withTransaction
};
