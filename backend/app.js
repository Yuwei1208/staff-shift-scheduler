const express = require('express');
const cors = require('cors');

function createApp(routers) {
  const app = express();

  const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:8080')
    .split(',')
    .map((origin) => origin.trim());
  app.use(cors({ origin: allowedOrigins }));

  app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl}`);
    next();
  });

  app.use(express.json({ limit: '50kb' }));

  app.use((req, res, next) => {
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8');
      if (text && req.is('application/json')) {
        try {
          req.body = JSON.parse(text);
        } catch (error) {
          error.type = 'entity.parse.failed';
          return next(error);
        }
      } else {
        req.body = {};
      }
    }
    next();
  });

  app.get('/api/health', (req, res) => {
    const runtime = process.env.AWS_LAMBDA_FUNCTION_NAME ? 'lambda' : 'pc';
    res.status(200).json({
      status: 'ok',
      service: process.env.SERVICE_NAME || 'all-services',
      environment: process.env.NODE_ENV || 'development',
      runtime
    });
  });

  routers.forEach((router) => app.use(router));

  app.use((req, res) => {
    res.status(404).json({ error: { code: 'ROUTE_NOT_FOUND', message: 'Route not found.' } });
  });

  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Request body is not valid JSON.' } });
    }
    console.error(error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' } });
  });

  return app;
}

module.exports = { createApp };
