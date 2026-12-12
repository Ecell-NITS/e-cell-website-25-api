/**
 * Set a user's role, or list users.
 *
 *   pnpm set-role                       list all users
 *   pnpm set-role you@nits.ac.in SUPERADMIN
 *   pnpm set-role you@nits.ac.in ADMIN
 */
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config({ path: '.env', override: true });

const ROLES = ['CLIENT', 'ADMIN', 'SUPERADMIN'];

const dbUrl = process.env.DATABASE_URL || '';
if (!dbUrl.startsWith('mongodb')) {
  console.error(
    'DATABASE_URL must be a MongoDB URL that starts with "mongodb+srv://".\n' +
    'Put it in ecell-website-backend/.env first.'
  );
  process.exit(1);
}

const prisma = new PrismaClient();
const [email, roleArg] = process.argv.slice(2);

try {
  if (!email) {
    const users = await prisma.user.findMany({
      select: { email: true, name: true, role: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    if (users.length === 0) {
      console.log('No users yet. Register on the site first.');
    } else {
      console.table(users);
    }
  } else {
    const role = (roleArg || 'SUPERADMIN').toUpperCase();
    if (!ROLES.includes(role)) {
      console.error(`Role must be one of: ${ROLES.join(', ')}`);
      process.exit(1);
    }

    const user = await prisma.user.update({
      where: { email: email.toLowerCase().trim() },
      data: { role },
      select: { email: true, name: true, role: true },
    });
    console.log('Updated:', user);
    console.log('Now log out and log in again. The role is stored in the login token.');
  }
} catch (error) {
  if (error.code === 'P2025') {
    console.error(`No user with email "${email}". Register on the site first.`);
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
