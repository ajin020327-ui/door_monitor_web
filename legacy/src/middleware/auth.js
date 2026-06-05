// 身份验证中间件（统一、唯一来源）。
// 受保护路由一律挂这个；未登录重定向到登录页。
function authenticate(req, res, next) {
  if (req.session && req.session.authenticated) {
    return next();
  }
  return res.redirect('/login');
}

module.exports = authenticate;
