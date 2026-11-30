/**
 * Lightweight In-Memory Sliding-Window Rate Limiter
 * Zero dependencies, highly efficient, safe memory cleanup.
 */

function createRateLimiter(options = {}) {
  const windowMs = options.windowMs || 60 * 1000; // 1 minute default
  const max = options.max || 120; // 120 requests default
  const message = options.message || { success: false, message: 'Too many requests, please try again shortly.' };

  const hits = new Map();

  // Periodic cleanup of stale IPs every 5 minutes to prevent memory leak
  setInterval(() => {
    const now = Date.now();
    for (const [ip, record] of hits.entries()) {
      if (now - record.resetTime > windowMs) {
        hits.delete(ip);
      }
    }
  }, 5 * 60 * 1000).unref();

  return function rateLimiter(req, res, next) {
    // Use Express trusted req.ip (honors trust proxy: 1 configured in server.js) (Finding SEC-002)
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();

    let record = hits.get(ip);
    if (!record || (now > record.resetTime)) {
      record = {
        count: 1,
        resetTime: now + windowMs
      };
      hits.set(ip, record);
    } else {
      record.count++;
    }

    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - record.count));
    res.setHeader('X-RateLimit-Reset', Math.ceil(record.resetTime / 1000));

    if (record.count > max) {
      return res.status(429).json(message);
    }

    next();
  };
}

const apiLimiter = createRateLimiter({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '120', 10)
});

const copyLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30, // 30 copy operations per minute per IP
  message: { success: false, message: 'Too many review selections. Please slow down.' }
});

module.exports = {
  createRateLimiter,
  apiLimiter,
  copyLimiter
};
