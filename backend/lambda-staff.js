const serverless = require('serverless-http');
const { createApp } = require('./app');
const router = require('./routes/staffRoutes');

module.exports.handler = serverless(createApp([router]));
