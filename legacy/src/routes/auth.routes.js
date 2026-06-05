// 认证相关路由：登录页、登录处理、登出。
const express = require('express');
const bcrypt = require('bcryptjs');
const { admin } = require('../config');

const router = express.Router();

router.get('/login', (req, res) => {
  res.render('login', { errorMessage: null });
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (username !== admin.username) {
      return res.render('login', { errorMessage: '用户名或密码错误' });
    }

    // bcrypt 校验密码哈希（不接受任何明文降级）
    let isValid = false;
    if (password && admin.passwordHash) {
      isValid = await bcrypt.compare(password, admin.passwordHash);
    }

    if (isValid) {
      req.session.authenticated = true;
      req.session.username = username;
      return res.redirect('/');
    }
    return res.render('login', { errorMessage: '用户名或密码错误' });
  } catch (error) {
    console.error('登录验证错误:', error);
    return res.render('login', { errorMessage: '登录过程中发生错误，请稍后重试' });
  }
});

router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/login');
});

module.exports = router;
