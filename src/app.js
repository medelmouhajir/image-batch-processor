const express = require('express');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const { sendError } = require('./errors');
const { createUpload } = require('./middleware/multer');
const { registerHealth } = require('./routes/health');
const { registerProcessRoutes } = require('./routes/process');

/**
 * @param {string[] | null} allowedOrigins
 */
function corsMiddleware(allowedOrigins) {
  return (req, res, next) => {
    if (!allowedOrigins || allowedOrigins.length === 0) {
      return next();
    }
    const origin = req.get('Origin');
    if (!origin) {
      return next();
    }
    if (!allowedOrigins.includes(origin)) {
      return res.status(403).json({
        error: true,
        code: 'FORBIDDEN_ORIGIN',
        message: 'Origin not allowed.',
      });
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      return res.status(204).end();
    }
    next();
  };
}

/**
 * @param {ReturnType<typeof import('./config').loadConfig>} config
 */
function createApp(config) {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(corsMiddleware(config.allowedOrigins));
  app.use(
    rateLimit({
      windowMs: config.rateLimitWindowMs,
      max: config.rateLimitMax,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  const upload = createUpload(config);
  registerHealth(app);
  registerProcessRoutes(app, config, upload);

  app.use((err, req, res, next) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return sendError(
          res,
          413,
          'FILE_TOO_LARGE',
          'One or more files exceed the maximum allowed size.'
        );
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_PART_COUNT') {
        return sendError(res, 400, 'TOO_MANY_FILES', 'Too many files or parts in this request.');
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return sendError(res, 400, 'INVALID_OPTIONS', 'Unexpected file field. Use field name `images`.');
      }
    }
    console.error(err);
    return sendError(res, 500, 'PROCESSING_FAILED', err.message || 'Unexpected server error.');
  });

  app.use((req, res) => {
    res.status(404).json({ error: true, code: 'NOT_FOUND', message: 'Not found.' });
  });

  return app;
}

module.exports = { createApp, corsMiddleware };
