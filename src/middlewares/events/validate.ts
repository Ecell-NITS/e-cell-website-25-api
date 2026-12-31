import { z, ZodError } from 'zod';
import { Request, Response, NextFunction } from 'express';
import { isValidObjectId } from '../../utils/events/formEngine';

export const validateObjectIdParams =
  (...paramNames: string[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    for (const paramName of paramNames) {
      const raw = req.params[paramName];
      const value = Array.isArray(raw) ? raw[0] : raw;
      if (!value || !isValidObjectId(value)) {
        return res.status(400).json({
          status: 'error',
          message: `Invalid ${paramName}`,
        });
      }
    }
    return next();
  };

export const validate =
  (schema: z.ZodTypeAny) =>
  (req: Request, res: Response, next: NextFunction) => {
    try {
      schema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        return res.status(400).json({
          message: 'Validation failed',
          errors: err.issues,
        });
      }
      next(err);
    }
  };

export const validateParsed =
  (schema: z.ZodTypeAny) =>
  (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        return res.status(400).json({
          message: 'Validation failed',
          errors: err.issues,
        });
      }
      next(err);
    }
  };
