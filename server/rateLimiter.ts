import { Request, Response, NextFunction } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  message?: string;
  statusCode?: number;
}

interface ClientRecord {
  timestamps: number[];
}

/**
 * Robust, zero-dependency in-memory sliding-window rate limiter.
 * Protects authentication, workspace unlock, uploads, and admin endpoints.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const clients = new Map<string, ClientRecord>();
  const {
    windowMs,
    maxRequests,
    message = 'Too many requests. Please slow down and try again later.',
    statusCode = 429
  } = options;

  // Clean expired timestamps every 5 minutes
  setInterval(() => {
    const now = Date.now();
    for (const [key, record] of clients.entries()) {
      record.timestamps = record.timestamps.filter(t => now - t < windowMs);
      if (record.timestamps.length === 0) {
        clients.delete(key);
      }
    }
  }, 5 * 60 * 1000).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    // In test environment, bypass to keep automated integration suites deterministic
    if (process.env.NODE_ENV === 'test' || process.env.TEST_DB === 'true') {
      return next();
    }

    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
    const key = `${req.baseUrl || ''}${req.path}_${ip}`;
    const now = Date.now();

    let client = clients.get(key);
    if (!client) {
      client = { timestamps: [] };
      clients.set(key, client);
    }

    client.timestamps = client.timestamps.filter(t => now - t < windowMs);

    if (client.timestamps.length >= maxRequests) {
      const oldest = client.timestamps[0];
      const retryAfterSeconds = Math.ceil((windowMs - (now - oldest)) / 1000);
      res.setHeader('Retry-After', retryAfterSeconds);
      return res.status(statusCode).json({
        error: message,
        retryAfter: retryAfterSeconds
      });
    }

    client.timestamps.push(now);
    next();
  };
}

// 1. Auth Limiter: 20 attempts per 15 minutes per IP
export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: 'Too many authentication attempts. Please wait 15 minutes before trying again.'
});

// 2. Workspace PIN Unlock Limiter: 10 attempts per 10 minutes per IP
export const pinRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 10,
  message: 'Too many PIN entry attempts. Workspace unlock paused for 10 minutes for your security.'
});

// 3. File Upload Limiter: 30 uploads per hour per IP
export const uploadRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxRequests: 30,
  message: 'Upload frequency limit reached. Please wait before uploading further media.'
});

// 4. Admin Endpoint Limiter: 25 attempts per 15 minutes per IP
export const adminRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  message: 'Too many administrative requests. Access temporarily paused.'
});

// 5. General API Limiter: 300 requests per 15 minutes per IP (prevents scraping/flooding)
export const apiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 300,
  message: 'Request limit reached. Please pause briefly and try again.'
});
