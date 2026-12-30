import rateLimit, { Options } from 'express-rate-limit';
import { Request } from 'express';

const isTestEnv = () => process.env.NODE_ENV === 'test';

const baseOptions: Partial<Options> = {
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTestEnv(),
  handler: (_req, res) => {
    res.status(429).json({
      status: 'error',
      message: 'Too many requests, please try again later',
    });
  },
};

/** Applies to every API request. Health checks are excluded. */
export const globalLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * 60 * 1000,
  max: 600,
  skip: (req: Request) =>
    isTestEnv() || req.path === '/health' || req.path === '/version',
});

/** Public read/write endpoints that do not require login (15 min window). */
export const publicLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * 60 * 1000,
  max: 100,
});

/** Admin write endpoints (create/update/delete/publish). */
export const writeLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * 60 * 1000,
  max: 120,
});

/** Image uploads. */
export const uploadLimiter = rateLimit({
  ...baseOptions,
  windowMs: 60 * 60 * 1000,
  max: 30,
  message: 'Too many uploads, please try again later',
});

/** Bulk email test/send/retry/cancel. */
export const emailLimiter = rateLimit({
  ...baseOptions,
  windowMs: 60 * 60 * 1000,
  max: 20,
});
