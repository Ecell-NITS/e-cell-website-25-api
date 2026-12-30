import dotenv from 'dotenv';
import path from 'path';
import {
  ALL_REQUIRED_ENV_VARS,
  assertEnvVars,
  findMissingEnvVars,
  REQUIRED_ENV_VARS,
} from './validateEnv';

// override: true, so the project .env wins over a DATABASE_URL set in the shell.
dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: true });

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProd = nodeEnv === 'production';

// Validate env vars once at startup. Production fails fast on any missing var.
assertEnvVars(process.env, isProd ? ALL_REQUIRED_ENV_VARS : REQUIRED_ENV_VARS);

const optionalMissing = findMissingEnvVars(
  process.env,
  ALL_REQUIRED_ENV_VARS
).filter(name => !(REQUIRED_ENV_VARS as readonly string[]).includes(name));
if (!isProd && optionalMissing.length > 0 && nodeEnv !== 'test') {
  // Local development can run without email/Cloudinary until those features
  // are used. Production refuses to start instead.
  process.stderr.write(
    `[env] optional vars not set (needed for email/upload/production): ${optionalMissing.join(', ')}\n`
  );
}

export const env = {
  NODE_ENV: nodeEnv,
  PORT: Number(process.env.PORT) || 4000,
  CLIENT_URL: process.env.CLIENT_URL ?? 'http://localhost:3000',
  BACKEND_URL:
    process.env.BACKEND_URL ?? `http://localhost:${process.env.PORT || 4000}`,
  DATABASE_URL: process.env.DATABASE_URL as string,

  // JWT
  JWT_SECRET: process.env.JWT_SECRET as string,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? '7d',

  // Google (optional: only needed for Google sign-in)
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ?? '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET ?? '',

  // Email (Brevo)
  BREVO_API_KEY: process.env.BREVO_API_KEY ?? '',
  BREVO_EMAIL: process.env.BREVO_EMAIL ?? '',

  // Cloudinary
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME ?? '',
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY ?? '',
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET ?? '',
} as const;

export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
