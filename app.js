require('dotenv').config();
const {APP_NAME} = process.env;
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const logger = require('morgan');

const indexRouter = require('./routes/index');
const proxyRouter = require('./routes/proxy');
const authenticate = require('./routes/authenticate')(process.env.JWT_SECRET);
console.log(`App Name: ${APP_NAME}`);

const app = express();

app.use(logger('dev'));
app.use('/pengguna', (req, res, next) => {
  if (req.method === 'POST' && req.path === '/login') return next();
  return authenticate(req, res, next);
}, proxyRouter(process.env.URL_SERVICE_USER || 'http://localhost:3001'));
app.use('/products', authenticate, proxyRouter(process.env.URL_SERVICE_PRODUCT || 'http://localhost:3002'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/', indexRouter);

module.exports = app;
