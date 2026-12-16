/**
 * Seed the 9 permanent E-Cell teams (Phase D, task D-01).
 *
 *   pnpm seed:teams            add/refresh the 9 teams + demo team members
 *   pnpm seed:teams --no-demo  add/refresh the 9 teams only
 *
 * Safe to run many times. Teams are matched by slug, demo members by
 * (email, teamId), so no duplicates are made.
 *
 * Demo members use emails that start with "demo." so
 * `pnpm seed:demo --clean` removes them.
 *
 * It loads .env first (override: true), so a machine-wide DATABASE_URL
 * does not win.
 */
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config({ path: '.env', override: true });

const url = process.env.DATABASE_URL || '';
if (!url.startsWith('mongodb')) {
  console.error(
    'DATABASE_URL must be a MongoDB URL that starts with "mongodb".\n' +
      'Put it in ecell-website-backend/.env first.'
  );
  process.exit(1);
}

const prisma = new PrismaClient();
const noDemo = process.argv.includes('--no-demo');

const TEAMS = [
  {
    name: 'Tech',
    slug: 'tech',
    description: 'Builds and maintains the E-Cell website, tools and tech events.',
  },
  {
    name: 'Content',
    slug: 'content',
    description: 'Writes posts, captions and scripts for E-Cell.',
  },
  {
    name: 'Collaboration and Outreach',
    slug: 'collaboration-outreach',
    description: 'Finds partners, sponsors and speakers for E-Cell.',
  },
  {
    name: 'Curation X Startup',
    slug: 'curation-x-startup',
    description: 'Works with startups and curates startup programmes.',
  },
  {
    name: 'Marketing',
    slug: 'marketing',
    description: 'Plans campaigns and grows the reach of E-Cell events.',
  },
  {
    name: 'Publicity',
    slug: 'publicity',
    description: 'Promotes E-Cell events across campus and online.',
  },
  {
    name: 'Design',
    slug: 'design',
    description: 'Creates posters, visuals and brand assets for E-Cell.',
  },
  {
    name: 'Event Management',
    slug: 'event-management',
    description: 'Plans and runs E-Cell events on the ground.',
  },
  {
    name: 'Videography',
    slug: 'videography',
    description: 'Shoots and edits videos for E-Cell events and posts.',
  },
];

async function seedTeams() {
  const teams = [];
  for (const t of TEAMS) {
    const team = await prisma.team.upsert({
      where: { slug: t.slug },
      update: { name: t.name, description: t.description, isActive: true },
      create: {
        name: t.name,
        slug: t.slug,
        description: t.description,
        isActive: true,
      },
    });
    teams.push(team);
  }
  return teams;
}

async function seedDemoMembers(teams) {
  let count = 0;
  for (const team of teams) {
    const rows = [
      {
        name: `Demo Lead ${team.name}`,
        email: `demo.lead.${team.slug}@gmail.com`,
        position: 'Lead',
        year: '3rd Year',
      },
      {
        name: `Demo Member ${team.name}`,
        email: `demo.member.${team.slug}@gmail.com`,
        position: 'Member',
        year: '2nd Year',
      },
    ];
    for (const row of rows) {
      await prisma.teamMember.upsert({
        where: {
          email_teamId: { email: row.email, teamId: team.id },
        },
        update: {},
        create: {
          name: row.name,
          email: row.email,
          phone: '8600000000',
          scholarId: '2023EC00000',
          teamId: team.id,
          position: row.position,
          year: row.year,
          department: 'CSE',
          isActive: true,
        },
      });
      count++;
    }
  }
  return count;
}

async function main() {
  const teams = await seedTeams();
  console.log(`Teams ready: ${teams.length}`);
  for (const team of teams) {
    console.log(`  - ${team.name} (${team.slug})`);
  }

  if (!noDemo) {
    const members = await seedDemoMembers(teams);
    console.log(`Demo team members ready: ${members}`);
  }
}

main()
  .catch(err => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
