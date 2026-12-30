import type { CookieOptions, Response } from 'express';
import { env } from '../config/env';

const isProd = env.NODE_ENV === 'production';

/**
 * One cookie policy for the refresh token. In production the frontend and API
 * can live on different sites, so the cookie needs SameSite=None + Secure.
 * Locally we use Lax over plain HTTP.
 */
export const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: isProd ? 'none' : 'lax',
  path: '/',
};

export const setRefreshCookie = (
  res: Response,
  token: string,
  maxAgeMs: number
): void => {
  res.cookie('refreshToken', token, {
    ...refreshCookieOptions,
    maxAge: maxAgeMs,
  });
};

export const clearRefreshCookie = (res: Response): void => {
  res.clearCookie('refreshToken', { ...refreshCookieOptions });
};
