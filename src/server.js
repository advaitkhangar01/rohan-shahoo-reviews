/**
 * Buildnest Nagpur — Review & Connect Application Server
 * Lightweight Node.js server with PostgreSQL database integration.
 * Clean vanilla architecture: No ORM, No component frameworks.
 */

const express = require('express');
const path = require('path');
const cors = require('cors');
require('dotenv').config();

const reviewRoutes = require('./routes/review.routes');
const reviewController = require('./controllers/review.controller');
const { apiLimiter } = require('./middleware/rateLimiter');
const { pool } = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Trust proxy for rate limiting behind Nginx reverse proxy on VPS
app.set('trust proxy', 1);

// Security Headers & Content Security Policy (SEC-003)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // Specific CSP policy: only trusted origins, zero wildcards for fonts/scripts
  const cspPolicy = [
    "default-src 'self'",
    "font-src 'self' https://fonts.gstatic.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "script-src 'self'",
    "img-src 'self' data: https:",
    "connect-src 'self'",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'"
  ].join('; ');
  res.setHeader('Content-Security-Policy', cspPolicy);
  next();
});

// CORS Configuration
const allowedOrigin = process.env.ALLOWED_ORIGIN || '*';
app.use(cors({
  origin: allowedOrigin === '*' ? '*' : allowedOrigin.split(',').map(s => s.trim()),
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

// Body parsing with strict payload limit
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    const dbCheck = await pool.query('SELECT 1 AS ok;');
    res.json({
      status: 'ok',
      service: 'buildnest-review',
      database: dbCheck.rows[0].ok === 1 ? 'connected' : 'degraded',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      service: 'buildnest-review',
      database: 'disconnected',
      error: isProd ? 'Database unavailable' : err.message
    });
  }
});

// Direct Categories Endpoint Alias (Finding API-001)
app.get('/api/categories', apiLimiter, (req, res, next) => reviewController.getCategories(req, res, next));

// API Routes with Rate Limiting (Finding API-001 preservation)
app.use('/api', apiLimiter);
app.use('/api/reviews', reviewRoutes);

// Dedicated API 404 Guard for any undefined /api/* calls (Finding API-002)
app.all('/api/*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found.'
  });
});

// Static assets from public/ directory
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir, {
  maxAge: isProd ? '1d' : 0,
  etag: true,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
  }
}));

// Fallback to index.html for root or client navigation routes
app.get('*', (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Buildnest Server Error]', err);
  if (res.headersSent) {
    return next(err);
  }
  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message: isProd ? 'An unexpected error occurred. Please try again.' : err.message
  });
});

// Controlled Shutdown Helper (BE-001)
let server = null;

const gracefulShutdown = async (signal, exitCode = 0) => {
  console.log(`\n[Buildnest] Controlled shutdown initiated (${signal})...`);
  if (server) {
    server.close(async () => {
      try {
        await pool.end();
        console.log('[Buildnest] Database pool closed. Server terminated safely.');
        process.exit(exitCode);
      } catch (e) {
        console.error('[Buildnest] Error draining database pool:', e);
        process.exit(1);
      }
    });

    // Forced exit timeout if connections do not drain within 10s
    setTimeout(() => {
      console.error('[Buildnest] Forced shutdown: connections failed to drain within 10s.');
      process.exit(1);
    }, 10000).unref();
  } else {
    try {
      await pool.end();
    } catch (e) {}
    process.exit(exitCode);
  }
};

// Process-Level Error & Lifecycle Handling (Finding BE-001)
process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));
process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Buildnest Unhandled Rejection]', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[Buildnest Uncaught Exception]', err);
  // Do not continue execution in an undefined state; exit non-zero for PM2 restart
  gracefulShutdown('uncaughtException', 1);
});

// Start Server
if (require.main === module) {
  server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n======================================================`);
    console.log(`  BUILDNEST NAGPUR — REVIEW & CONNECT APPLICATION`);
    console.log(`======================================================`);
    console.log(`  Port:        ${PORT}`);
    console.log(`  Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`  Local URL:   http://localhost:${PORT}`);
    console.log(`  Health API:  http://localhost:${PORT}/health`);
    console.log(`  Reviews API: http://localhost:${PORT}/api/reviews`);
    console.log(`  Categories:  http://localhost:${PORT}/api/categories`);
    console.log(`======================================================\n`);
  });
}

module.exports = app;
