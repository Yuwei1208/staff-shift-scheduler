const serverless = require('serverless-http');
const { createApp } = require('./app');
const router = require('./routes/swapRoutes');

module.exports.handler = serverless(createApp([router]));
