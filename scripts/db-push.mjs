/**
 * Push the Prisma schema to MongoDB.
 *
 *   npm run db:push
 *
 * It loads .env first (override: true), so a DATABASE_URL set in the shell
 * (for example the machine-wide Postgres URL) does not win.
 */
import { spawnSync } from 'node:child_process';
import dotenv from 'dotenv';

dotenv.config({ path: '.env', override: true });

const url = process.env.DATABASE_URL || '';
if (!url.startsWith('mongodb')) {
  console.error(
    'DATABASE_URL must be a MongoDB URL that starts with "mongodb".\n' +
      'Put it in ecell-website-backend/.env first.'
  );
  process.exit(1);
}

const args = ['prisma', 'db', 'push', '--skip-generate', ...process.argv.slice(2)];
const result = spawnSync('npx', args, { stdio: 'inherit', env: process.env, shell: true });

process.exit(result.status ?? 1);
