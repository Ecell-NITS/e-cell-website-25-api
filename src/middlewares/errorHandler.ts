import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

import { logger } from '../utils/logger';
export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
) => {
  let statusCode = 500;
  let message = 'Internal Server Error';
  let errors: unknown[] | undefined = undefined;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation Error';
    // Provide detailed field-level errors
    errors = err.issues.map(e => ({
      field: e.path.join('.'),
      message: e.message,
    }));
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    statusCode = 400;
    if (err.code === 'P2002') {
      message = 'Duplicate field value entered';
    } else if (err.code === 'P2025') {
      message = 'Record not found';
    }
  }

  // Log only unexpected (non-operational) errors; skip routine AppErrors like 401s
  if (err instanceof AppError && err.isOperational) {
    // Operational errors (bad input, auth failures, etc.) — no need to log
  } else if (process.env.NODE_ENV === 'development') {
    logger.error('💥 Error:', err);
  } else {
    logger.error('💥 Unexpected Error:', {
      message: err.message,
      stack: err.stack,
      timestamp: new Date().toISOString(),
    });
  }

  res.status(statusCode).json({
    status: 'error',
    message,
    ...(errors && { errors }),
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
