import { Request } from 'express';

/** MongoDB ObjectId as a 24 character hex string. */
export const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

export function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID_RE.test(value);
}

/**
 * Read a single string route param and check that it is a valid ObjectId.
 * Returns null when the param is missing, an array or malformed.
 */
export function getObjectIdParam(req: Request, name: string): string | null {
  const raw: unknown = req.params[name];
  return isObjectId(raw) ? raw : null;
}

/**
 * Read a single non-empty string route param. Returns null when missing,
 * empty, an array or longer than `maxLength`.
 */
export function getStringParam(
  req: Request,
  name: string,
  maxLength = 120
): string | null {
  const raw: unknown = req.params[name];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  return trimmed;
}
