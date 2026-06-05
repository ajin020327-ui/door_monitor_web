// 统一错误处理，替代散落在各路由里的重复 try/catch 模板。
//
// 兼容性约定（重要）：
// 现有前端 public/script.js 一律按 HTTP 200 + { success:false } 解析，且取错误文案时
// 既有用 result.error 的，也有用 result.message 的（个别处还是 result.error || result.message）。
// 因此这里统一返回 200，并同时写入 error 与 message 两个字段，保证不破坏任何调用点。
// （未来 Phase 4 引入前端 api.js 后，可改为规范的 4xx/5xx 状态码。）

// 把 async 路由处理器的异常导流到 errorHandler，免去每个路由手写 try/catch。
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function errorHandler(err, req, res, next) {
  // 数据库未配置：还原成原有的友好文案
  const message = err.code === 'NO_DB_CONFIG' ? '数据库配置未设置' : err.message;

  console.error(`[${req.method} ${req.originalUrl}]`, err);

  res.status(200).json({ success: false, error: message, message });
}

module.exports = { errorHandler, asyncHandler };
