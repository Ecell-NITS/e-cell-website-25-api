import { Request, Response, NextFunction } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { env } from '../config/env';
import prisma from '../utils/prisma';
import { isObjectId } from '../utils/params';
import { logger } from '../utils/logger';

interface TokenPayload extends JwtPayload {
  id: string;
  email: string;
  role: string;
}

/**
 * Verify the access token AND load the user from the database.
 * This way a deleted account or a changed role takes effect immediately,
 * instead of staying valid until the token expires.
 */
export const verifyToken = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!env.JWT_SECRET) {
      logger.error('JWT_SECRET is missing');
      return res.status(500).json({ error: 'Server configuration error' });
    }

    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ error: 'Authorization header missing' });
    }

    const [scheme, token] = authHeader.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'Invalid authorization format' });
    }

    const decoded = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
    }) as TokenPayload;

    if (!decoded?.id || !isObjectId(decoded.id)) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, email: true, role: true },
    });

    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists' });
    }

    req.user = user;
    return next();
  } catch {
    // Do not log every invalid or expired token as a server error.
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};
