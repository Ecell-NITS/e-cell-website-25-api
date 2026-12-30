/** Always required, in every environment. */
export const REQUIRED_ENV_VARS = ['DATABASE_URL', 'JWT_SECRET'] as const;

/** Required in production; optional in local development. */
export const PRODUCTION_REQUIRED_ENV_VARS = [
  'CLIENT_URL',
  'BREVO_API_KEY',
  'BREVO_EMAIL',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
] as const;

export const ALL_REQUIRED_ENV_VARS = [
  ...REQUIRED_ENV_VARS,
  ...PRODUCTION_REQUIRED_ENV_VARS,
] as const;

/**
 * Returns the list of missing or empty environment variables.
 * Pure helper so it can be unit tested without touching process.env.
 */
export function findMissingEnvVars(
  source: Record<string, string | undefined>,
  required: readonly string[] = ALL_REQUIRED_ENV_VARS
): string[] {
  return required.filter(name => {
    const value = source[name];
    return typeof value !== 'string' || value.trim() === '';
  });
}

/**
 * Throws a single error that lists every missing variable, so startup fails
 * fast with an actionable message instead of failing later at request time.
 */
export function assertEnvVars(
  source: Record<string, string | undefined>,
  required: readonly string[] = ALL_REQUIRED_ENV_VARS
): void {
  const missing = findMissingEnvVars(source, required);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. ` +
        'Set them in your environment or .env file before starting the server.'
    );
  }
}
