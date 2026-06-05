// CORS 中间件。
// 注意：当前保持既有行为（允许全部来源 + 携带凭证），以免破坏现有访问方式。
// 安全收口见 ARCHITECTURE.md §2.4：同源部署可直接关掉 CORS，跨域则把 allowedOrigins 改成白名单。
const allowedOrigins = ['*'];

function cors(req, res, next) {
  const origin = req.headers.origin;

  if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  // 预检请求直接结束
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  next();
}

module.exports = cors;
