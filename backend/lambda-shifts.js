const serverless = require('serverless-http');
const { createApp } = require('./app');
const router = require('./routes/shiftRoutes');

module.exports.handler = serverless(createApp([router]));
