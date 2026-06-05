// Express 装配：中间件 -> 路由挂载 -> 兜底错误处理。不负责 listen()。
const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const fileUpload = require('express-fileupload');

const config = require('./config');
const cors = require('./middleware/cors');
const { errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const pagesRoutes = require('./routes/pages.routes');
const settingsRoutes = require('./routes/settings.routes');
const recordsRoutes = require('./routes/records.routes');
const carsRoutes = require('./routes/cars.routes');
const groupsRoutes = require('./routes/groups.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const cameraRoutes = require('./routes/camera.routes');

const app = express();

// 会话
app.use(session({
  secret: config.sessionSecret,
  resave: true,
  saveUninitialized: true,
  rolling: true,
  cookie: {
    maxAge: 3600000, // 1 小时
    httpOnly: true,
    sameSite: 'lax',
    secure: false
  }
}));

// CORS（含预检处理）
app.use(cors);

// 解析 body + 文件上传
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(fileUpload());

// 静态资源与视图
app.use(express.static(config.paths.public));
app.set('view engine', 'ejs');
app.set('views', config.paths.views);

// 路由（auth/pages 不带前缀，其余均为既有的扁平路径）
app.use('/', authRoutes);
app.use('/', pagesRoutes);
app.use('/', settingsRoutes);
app.use('/', recordsRoutes);
app.use('/', carsRoutes);
app.use('/', groupsRoutes);
app.use('/', dashboardRoutes);
app.use('/', cameraRoutes);

// 兜底错误处理（须最后挂载）
app.use(errorHandler);

module.exports = app;
