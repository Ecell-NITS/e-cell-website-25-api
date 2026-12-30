import pino from 'pino';

const level =
  process.env.LOG_LEVEL ??
  (process.env.NODE_ENV === 'test'
    ? 'silent'
    : process.env.NODE_ENV === 'production'
      ? 'info'
      : 'debug');

const pinoLogger = pino({
  level,
  base: { service: 'ecell-backend' },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'headers.authorization',
      'headers.cookie',
      'password',
      'newPassword',
      'currentPassword',
      'token',
      'refreshToken',
      'accessToken',
      '*.password',
      '*.token',
      '*.authorization',
      'err.password',
      'err.token',
    ],
    censor: '[redacted]',
  },
});

type LogFn = (first: unknown, ...rest: unknown[]) => void;

interface Logger {
  info: LogFn;
  warn: LogFn;
  error: LogFn;
  debug: LogFn;
  fatal: LogFn;
}

/**
 * Shared structured logger. Use this instead of console.* across the backend.
 * Secrets (tokens, passwords, cookies, auth headers) are redacted.
 */
export const logger: Logger = {
  info: (first, ...rest) =>
    pinoLogger.info(first as never, ...(rest as never[])),
  warn: (first, ...rest) =>
    pinoLogger.warn(first as never, ...(rest as never[])),
  error: (first, ...rest) =>
    pinoLogger.error(first as never, ...(rest as never[])),
  debug: (first, ...rest) =>
    pinoLogger.debug(first as never, ...(rest as never[])),
  fatal: (first, ...rest) =>
    pinoLogger.fatal(first as never, ...(rest as never[])),
};

export default logger;
