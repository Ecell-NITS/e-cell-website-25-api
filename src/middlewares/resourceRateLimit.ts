import { rateLimit } from 'express-rate-limit';

const createResourceLimiter = (limit: number, message: string) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      message,
    },
  });

export const publicResourceLimiter = createResourceLimiter(
  100,
  'Too many public resource requests. Please try again later.'
);

export const adminResourceLimiter = createResourceLimiter(
  120,
  'Too many admin resource requests. Please try again later.'
);

export const adminResourceWriteLimiter = createResourceLimiter(
  30,
  'Too many resource modifications. Please try again later.'
);
