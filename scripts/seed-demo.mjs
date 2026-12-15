/**
 * Add demo data for the analytics dashboard (Phase C).
 *
 *   pnpm seed:demo          add demo rows (removes old demo rows first)
 *   pnpm seed:demo --clean  remove all demo rows and stop
 *
 * Demo rows are marked:
 *   - emails that start with "demo." or "demo-"
 *   - teams with the description "Demo team for analytics"
 *   - email campaigns whose subject starts with "[DEMO]"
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

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const daysAgo = d => new Date(now - d * DAY);
const demoOnly = process.argv.includes('--clean');

const TEAMS = [
  { name: 'Tech', slug: 'tech' },
  { name: 'Content', slug: 'content' },
  { name: 'Collaboration and Outreach', slug: 'collaboration-outreach' },
  { name: 'Curation X Startup', slug: 'curation-x-startup' },
  { name: 'Marketing', slug: 'marketing' },
  { name: 'Publicity', slug: 'publicity' },
  { name: 'Design', slug: 'design' },
  { name: 'Event Management', slug: 'event-management' },
  { name: 'Videography', slug: 'videography' },
];

async function cleanDemo() {
  const demoCampaigns = await prisma.emailCampaign.findMany({
    where: { subject: { startsWith: '[DEMO]' } },
    select: { id: true },
  });
  if (demoCampaigns.length > 0) {
    await prisma.emailLog.deleteMany({
      where: { campaignId: { in: demoCampaigns.map(c => c.id) } },
    });
    await prisma.emailCampaign.deleteMany({
      where: { id: { in: demoCampaigns.map(c => c.id) } },
    });
  }

  await prisma.teamMember.deleteMany({
    where: { email: { startsWith: 'demo.' } },
  });
  await prisma.team.deleteMany({
    where: { description: 'Demo team for analytics' },
  });

  await prisma.user.deleteMany({ where: { email: { startsWith: 'demo.' } } });
  await prisma.newsletter.deleteMany({
    where: { email: { startsWith: 'demo.' } },
  });
  await prisma.query.deleteMany({ where: { email: { startsWith: 'demo.' } } });
  await prisma.recruitmentApplication.deleteMany({
    where: { email: { startsWith: 'demo.' } },
  });
  await prisma.feedback.deleteMany({
    where: { email: { startsWith: 'demo.' } },
  });

  const eventWhere = { teamLeaderEmail: { startsWith: 'demo.' } };
  await prisma.businessHackathon.deleteMany({ where: eventWhere });
  await prisma.treasureHunt.deleteMany({ where: eventWhere });
  await prisma.bidWise.deleteMany({ where: eventWhere });
  await prisma.adovation.deleteMany({ where: eventWhere });
  await prisma.startupExpo.deleteMany({ where: eventWhere });
}

async function seedTeams() {
  const teams = [];
  for (const t of TEAMS) {
    const team = await prisma.team.upsert({
      where: { slug: t.slug },
      update: {},
      create: {
        name: t.name,
        slug: t.slug,
        description: 'Demo team for analytics',
        isActive: true,
        createdAt: daysAgo(45),
      },
    });
    teams.push(team);
  }
  return teams;
}

// 25 users with mixed departments, domains, roles and signup dates.
async function seedUsers(teams) {
  const people = [
    ['Aarav', 'Sharma', 'CSE', 'cse.nits.ac.in', 'CLIENT', 1],
    ['Diya', 'Patel', 'ECE', 'ece.nits.ac.in', 'TEAM_LEADER', 2],
    ['Rohan', 'Das', 'CSE', 'gmail.com', 'CLIENT', 3],
    ['Ananya', 'Bora', 'EE', 'ee.nits.ac.in', 'CLIENT', 4],
    ['Kabir', 'Ahmed', 'ME', 'gmail.com', 'CLIENT', 5],
    ['Ishita', 'Roy', 'CSE', 'gmail.com', 'CLIENT', 6],
    ['Vivaan', 'Singh', 'ECE', 'outlook.com', 'CLIENT', 8],
    ['Meera', 'Nair', 'CE', 'ce.nits.ac.in', 'CLIENT', 9],
    ['Arjun', 'Verma', 'EIE', 'eie.nits.ac.in', 'CLIENT', 10],
    ['Sara', 'Khan', 'MBA', 'mba.nits.ac.in', 'CLIENT', 11],
    ['Neel', 'Gogoi', 'CSE', 'gmail.com', 'CLIENT', 12],
    ['Tara', 'Deb', 'ECE', 'yahoo.com', 'CLIENT', 13],
    ['Aditya', 'Rao', 'ME', 'me.nits.ac.in', 'CLIENT', 14],
    ['Riya', 'Sen', 'CHE', 'che.nits.ac.in', 'CLIENT', 15],
    ['Karan', 'Mishra', 'CSE', 'gmail.com', 'CLIENT', 16],
    ['Nisha', 'Kalita', null, 'gmail.com', 'CLIENT', 17],
    ['Dev', 'Choudhury', 'EE', 'gmail.com', 'CLIENT', 18],
    ['Pooja', 'Sarma', 'OTHER', 'gmail.com', 'ADMIN', 19],
    ['Yash', 'Jain', 'ECE', 'ece.nits.ac.in', 'CLIENT', 20],
    ['Kiara', 'Bhatt', 'CSE', 'cse.nits.ac.in', 'CLIENT', 21],
    ['Manav', 'Talukdar', null, 'outlook.com', 'CLIENT', 22],
    ['Sneha', 'Paul', 'ME', 'gmail.com', 'CLIENT', 24],
    ['Rahul', 'Barman', 'CE', 'gmail.com', 'CLIENT', 26],
    ['Zoya', 'Ali', 'EIE', 'gmail.com', 'CLIENT', 28],
    ['Om', 'Prakash', 'CSE', 'nits.ac.in', 'CLIENT', 0],
  ];

  const users = [];
  for (let i = 0; i < people.length; i++) {
    const [first, last, department, domain, role, ago] = people[i];
    const num = String(i + 1).padStart(2, '0');
    const user = await prisma.user.create({
      data: {
        email: `demo.user${num}@${domain}`,
        name: `${first} ${last}`,
        role,
        department,
        year: i % 3 === 0 ? '2nd Year' : i % 3 === 1 ? '3rd Year' : '1st Year',
        teamId: role === 'TEAM_LEADER' ? teams[0].id : null,
        isVerified: true,
        createdAt: daysAgo(ago),
      },
      select: { id: true },
    });
    users.push(user);
  }
  return users;
}

async function seedNewsletter() {
  const domains = ['gmail.com', 'cse.nits.ac.in', 'ec.nits.ac.in', 'yahoo.com', 'outlook.com'];
  const rows = [];
  for (let i = 1; i <= 16; i++) {
    rows.push({
      email: `demo.news${String(i).padStart(2, '0')}@${domains[i % domains.length]}`,
      createdAt: daysAgo((i * 3) % 29),
    });
  }
  await prisma.newsletter.createMany({ data: rows });
  return rows.length;
}

async function seedQueries() {
  const rows = [
    { name: 'Aarav Sharma', email: 'demo.q01@gmail.com', message: 'When is the next event?', read: false, createdAt: daysAgo(0.2) },
    { name: 'Diya Patel', email: 'demo.q02@gmail.com', message: 'How can I join E-Cell?', read: false, createdAt: daysAgo(1) },
    { name: 'Rohan Das', email: 'demo.q03@gmail.com', message: 'Sponsorship details please.', read: false, createdAt: daysAgo(3) },
    { name: 'Ananya Bora', email: 'demo.q04@gmail.com', message: 'I want to volunteer.', read: true, createdAt: daysAgo(5) },
    { name: 'Kabir Ahmed', email: 'demo.q05@gmail.com', message: 'Where do I submit my application?', read: true, createdAt: daysAgo(9) },
    { name: 'Ishita Roy', email: 'demo.q06@gmail.com', message: 'Can I get a certificate?', read: false, createdAt: daysAgo(14) },
    { name: 'Vivaan Singh', email: 'demo.q07@gmail.com', message: 'Please share the brochure.', read: true, createdAt: daysAgo(21) },
    { name: 'Meera Nair', email: 'demo.q08@gmail.com', message: 'Any internship openings?', read: true, createdAt: daysAgo(27) },
  ];
  await prisma.query.createMany({ data: rows });
  return rows.length;
}

async function seedRecruitment() {
  const teams = ['Tech', 'Design', 'Content', 'Marketing', 'Publicity', 'Event Management'];
  const branches = [
    'CSE',
    'Computer Science and Engineering',
    'ECE',
    'Electronics and Instrumentation',
    'Mechanical Engineering',
    'Civil',
    'Electrical',
    'Chemical Engineering',
    'MBA',
    'Mathematics',
    null,
    'CSE',
  ];
  const rows = [];
  for (let i = 1; i <= 12; i++) {
    const num = String(i).padStart(2, '0');
    const isTech = i <= 6;
    rows.push({
      type: isTech ? 'TECH' : 'OTHER',
      status: isTech ? (i <= 3 ? 'SUBMITTED' : 'DRAFT') : i <= 10 ? 'SUBMITTED' : 'DRAFT',
      name: `Demo Applicant ${num}`,
      email: `demo.app${num}@gmail.com`,
      scholarId: `2024EC${num}00`,
      branch: branches[i - 1],
      whatsappNumber: `70000000${num}`,
      techDomain: isTech ? (i % 3 === 1 ? 'WEB' : i % 3 === 2 ? 'AI' : 'UIUX') : null,
      teamSelection: isTech ? [] : [teams[i % teams.length]],
      whyJoinECell: isTech ? null : 'I want to build and learn with E-Cell.',
      createdAt: daysAgo((i * 4) % 29),
    });
  }
  await prisma.recruitmentApplication.createMany({ data: rows });
  return rows.length;
}

function teamMembers(count, prefix) {
  const out = [];
  for (let i = 1; i <= count; i++) {
    out.push({
      name: `${prefix} Member ${i}`,
      phone: `90000000${String(i).padStart(2, '0')}`,
      scholarId: `2023EC${String(i).padStart(2, '0')}9`,
    });
  }
  return out;
}

async function seedEvents() {
  let total = 0;
  const departments = ['CSE', 'ECE', 'EE', 'ME', 'CE', 'EIE', 'MBA', null];

  for (let i = 1; i <= 5; i++) {
    const num = String(i).padStart(2, '0');
    await prisma.businessHackathon.create({
      data: {
        teamName: `Demo BH Team ${num}`,
        teamLeaderName: `Demo Leader ${num}`,
        teamLeaderEmail: `demo.bh${num}@gmail.com`,
        teamLeaderPhone: `80000000${num}`,
        collegeType: i % 2 === 0 ? 'other' : 'nit_silchar',
        collegeName: i % 2 === 0 ? 'Demo College' : null,
        department: departments[i % departments.length],
        teamMembers: teamMembers(3, `BH${num}`),
        createdAt: daysAgo((i * 5) % 28),
      },
    });
    total++;
  }

  for (let i = 1; i <= 3; i++) {
    const num = String(i).padStart(2, '0');
    await prisma.treasureHunt.create({
      data: {
        teamName: `Demo TH Team ${num}`,
        teamLeaderName: `Demo TH Leader ${num}`,
        teamLeaderEmail: `demo.th${num}@gmail.com`,
        teamLeaderPhone: `81000000${num}`,
        teamViceCaptainName: `Demo TH Vice ${num}`,
        teamViceCaptainPhone: `82000000${num}`,
        collegeType: 'nit_silchar',
        department: departments[i % departments.length],
        teamMembers: [
          { name: `TH ${num} Member 1`, scholarId: '2024EC0101' },
          { name: `TH ${num} Member 2`, scholarId: '2024EC0102' },
        ],
        createdAt: daysAgo((i * 6) % 28),
      },
    });
    total++;
  }

  for (let i = 1; i <= 3; i++) {
    const num = String(i).padStart(2, '0');
    await prisma.bidWise.create({
      data: {
        teamName: `Demo BW Team ${num}`,
        teamLeaderName: `Demo BW Leader ${num}`,
        teamLeaderEmail: `demo.bw${num}@gmail.com`,
        teamLeaderPhone: `83000000${num}`,
        collegeType: i === 2 ? 'other' : 'nit_silchar',
        collegeName: i === 2 ? 'Demo College' : null,
        department: departments[i % departments.length],
        teamMembers: [
          { name: `BW ${num} Member 1`, phone: '9300000001' },
          { name: `BW ${num} Member 2`, phone: '9300000002' },
        ],
        createdAt: daysAgo((i * 7) % 28),
      },
    });
    total++;
  }

  for (let i = 1; i <= 4; i++) {
    const num = String(i).padStart(2, '0');
    await prisma.adovation.create({
      data: {
        teamName: `Demo AD Team ${num}`,
        teamLeaderName: `Demo AD Leader ${num}`,
        teamLeaderEmail: `demo.ad${num}@gmail.com`,
        teamLeaderPhone: `84000000${num}`,
        collegeType: 'nit_silchar',
        department: departments[i % departments.length],
        teamMembers: teamMembers(2, `AD${num}`),
        createdAt: daysAgo((i * 4) % 28),
      },
    });
    total++;
  }

  for (let i = 1; i <= 4; i++) {
    const num = String(i).padStart(2, '0');
    await prisma.startupExpo.create({
      data: {
        teamName: `Demo SE Team ${num}`,
        teamLeaderName: `Demo SE Leader ${num}`,
        teamLeaderEmail: `demo.se${num}@gmail.com`,
        teamLeaderPhone: `85000000${num}`,
        businessDescription: `Demo startup idea ${num} for the expo.`,
        collegeType: 'nit_silchar',
        department: departments[i % departments.length],
        teamMembers: teamMembers(3, `SE${num}`),
        createdAt: daysAgo((i * 5) % 28),
      },
    });
    total++;
  }

  return total;
}

async function seedTeamMembers(teams) {
  const departments = [
    'CSE',
    'ECE',
    'EE',
    'ME',
    'CE',
    'EIE',
    'CHE',
    'MBA',
    'OTHER',
    null,
  ];
  const positions = ['Lead', 'Co-lead', 'Member'];
  let count = 0;
  let memberNum = 0;

  for (let t = 0; t < teams.length; t++) {
    const size = 2 + (t % 3); // 2, 3 or 4 per team
    for (let m = 0; m < size; m++) {
      memberNum++;
      const num = String(memberNum).padStart(2, '0');
      await prisma.teamMember.create({
        data: {
          name: `Demo Member ${num}`,
          email: `demo.member${num}@gmail.com`,
          phone: `86000000${num}`,
          scholarId: `2023EC${num}77`,
          teamId: teams[t].id,
          position: positions[m],
          year: m % 2 === 0 ? '2nd Year' : '3rd Year',
          department: departments[memberNum % departments.length],
          isActive: memberNum % 7 !== 0,
          createdAt: daysAgo(30 + (memberNum % 10)),
        },
      });
      count++;
    }
  }
  return count;
}

async function seedFeedback() {
  const rows = [
    { rating: 5, sentiment: 'POSITIVE', status: 'REVIEWED', ago: 1, message: 'Great workshop, very useful.' },
    { rating: 5, sentiment: 'POSITIVE', status: 'NEW', ago: 2, message: 'Loved the event organisation.' },
    { rating: 4, sentiment: 'POSITIVE', status: 'REVIEWED', ago: 4, message: 'Good session, nice speakers.' },
    { rating: 4, sentiment: 'NEUTRAL', status: 'NEW', ago: 6, message: 'Good, but the room was small.' },
    { rating: 3, sentiment: 'NEUTRAL', status: 'NEW', ago: 8, message: 'It was okay. Could be shorter.' },
    { rating: 3, sentiment: 'NEUTRAL', status: 'REVIEWED', ago: 11, message: 'Average experience overall.' },
    { rating: 2, sentiment: 'NEGATIVE', status: 'NEW', ago: 13, message: 'Started very late.' },
    { rating: 1, sentiment: 'NEGATIVE', status: 'NEW', ago: 16, message: 'Could not hear the speaker.' },
    { rating: 5, sentiment: 'POSITIVE', status: 'ARCHIVED', ago: 19, message: 'Best event this semester.' },
    { rating: 4, sentiment: 'POSITIVE', status: 'REVIEWED', ago: 22, message: 'Well planned and fun.' },
    { rating: 2, sentiment: 'NEGATIVE', status: 'REVIEWED', ago: 25, message: 'Too crowded and no seats.' },
    { rating: 5, sentiment: 'POSITIVE', status: 'NEW', ago: 28, message: 'Very helpful mentors.' },
  ];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const num = String(i + 1).padStart(2, '0');
    await prisma.feedback.create({
      data: {
        name: `Demo Guest ${num}`,
        email: `demo.fb${num}@gmail.com`,
        role: i % 2 === 0 ? 'Student' : 'Participant',
        rating: r.rating,
        message: r.message,
        status: r.status,
        aiSummary: r.message,
        aiSentiment: r.sentiment,
        aiTopics: ['event'],
        aiModel: 'demo',
        aiAnalyzedAt: daysAgo(r.ago),
        createdAt: daysAgo(r.ago),
      },
    });
  }
  return rows.length;
}

async function seedEmailCampaigns() {
  const campaigns = [
    { subject: '[DEMO] Recruitment open', status: 'SENT', total: 120, sentCount: 118, failedCount: 2, ago: 2 },
    { subject: '[DEMO] Webinar invite', status: 'SENT', total: 80, sentCount: 80, failedCount: 0, ago: 6 },
    { subject: '[DEMO] Event reminder', status: 'FAILED', total: 50, sentCount: 10, failedCount: 40, ago: 10 },
    { subject: '[DEMO] Newsletter draft', status: 'DRAFT', total: 0, sentCount: 0, failedCount: 0, ago: 0.5 },
  ];

  const logs = [
    { campaign: 0, sent: 20, failed: 2 },
    { campaign: 1, sent: 15, failed: 0 },
    { campaign: 2, sent: 5, failed: 5 },
  ];

  const created = [];
  for (const c of campaigns) {
    const row = await prisma.emailCampaign.create({
      data: {
        subject: c.subject,
        html: '<p>Demo campaign for analytics.</p>',
        segment: { sources: ['users'], departments: ['CSE', 'ECE'] },
        status: c.status,
        total: c.total,
        sentCount: c.sentCount,
        failedCount: c.failedCount,
        createdAt: daysAgo(c.ago),
        finishedAt: c.status === 'DRAFT' ? null : daysAgo(c.ago - 0.1),
      },
    });
    created.push(row);
  }

  for (const group of logs) {
    const campaign = created[group.campaign];
    const rows = [];
    for (let i = 1; i <= group.sent; i++) {
      rows.push({
        campaignId: campaign.id,
        email: `demo.mail${String(i).padStart(2, '0')}@gmail.com`,
        status: 'SENT',
        createdAt: daysAgo(2 + (i % 3)),
      });
    }
    for (let i = 1; i <= group.failed; i++) {
      rows.push({
        campaignId: campaign.id,
        email: `demo.bad${String(i).padStart(2, '0')}@gmail.com`,
        status: 'FAILED',
        error: 'Mailbox not found',
        createdAt: daysAgo(2 + (i % 3)),
      });
    }
    if (rows.length > 0) await prisma.emailLog.createMany({ data: rows });
  }

  return created.length;
}

async function main() {
  console.log(demoOnly ? 'Removing demo data...' : 'Removing old demo data...');
  await cleanDemo();
  if (demoOnly) {
    console.log('Demo data removed.');
    return;
  }

  const teams = await seedTeams();
  const users = await seedUsers(teams);
  const newsletter = await seedNewsletter();
  const queries = await seedQueries();
  const applications = await seedRecruitment();
  const events = await seedEvents();
  const teamMembers = await seedTeamMembers(teams);
  const feedback = await seedFeedback();
  const campaigns = await seedEmailCampaigns();

  console.log('Demo data added:');
  console.table({
    teams: teams.length,
    users: users.length,
    newsletter,
    queries,
    applications,
    eventTeams: events,
    teamMembers,
    feedback,
    emailCampaigns: campaigns,
  });
}

try {
  await main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
