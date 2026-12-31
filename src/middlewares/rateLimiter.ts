import rateLimit from 'express-rate-limit';
import { Request } from 'express';

export const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
});

export const eventRegistrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: (req: Request) => req.user?.id || req.ip || 'unknown',
  validate: { keyGeneratorIpFallback: false },
  message: {
    status: 'error',
    message: 'Too many registration requests. Please try again later.',
  },
});

export const teamUpdateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: (req: Request) => req.user?.id || req.ip || 'unknown',
  validate: { keyGeneratorIpFallback: false },
  message: {
    status: 'error',
    message: 'Too many team update requests. Please try again later.',
  },
});
