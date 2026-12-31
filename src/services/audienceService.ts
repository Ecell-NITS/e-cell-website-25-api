// Resolve an email audience from the 5 data sources.
// Why: the same person can exist in users, newsletter, recruitment forms,
// event forms and the team list. This file merges them into one clean list.
// Each email appears once, and the department is picked by a fixed order.

import { prisma } from '../prisma/client';
import {
  Department,
  deriveDepartmentFromEmail,
  normaliseDepartment,
} from './departments';

/** The places we can collect emails from. */
export const AUDIENCE_SOURCES = [
  'users',
  'newsletter',
  'recruitment',
  'event',
  'team',
] as const;

export type AudienceSource = (typeof AUDIENCE_SOURCES)[number];

/** The 5 event models, by their key in the admin UI. */
export const EVENT_KEYS = [
  'businessHackathon',
  'treasureHunt',
  'bidWise',
  'adovation',
  'startupExpo',
] as const;

export type EventKey = (typeof EVENT_KEYS)[number];

/** Filters chosen by the admin. Every field is optional. */
export interface AudienceSegment {
  sources?: string[];
  roles?: string[];
  emailDomains?: string[];
  recruitmentType?: string;
  recruitmentStatus?: string;
  techDomain?: string;
  teams?: string[];
  departments?: string[];
  event?: string;
  search?: string;
}

export interface AudienceRecipient {
  email: string;
  name: string | null;
  department: Department;
  team: string | null;
  sources: AudienceSource[];
}

export interface SkippedEmail {
  email: string;
  source: AudienceSource;
  reason: string;
}

export interface AudienceResult {
  recipients: AudienceRecipient[];
  skipped: SkippedEmail[];
}

// Simple check only. We are not proving the mailbox exists.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Priority for the department merge. Lower number wins.
const PRIORITY = {
  user: 1,
  recruitment: 2,
  team: 3,
  event: 4,
};

interface Candidate {
  priority: number;
  department: unknown;
}

interface Entry {
  email: string;
  name: string | null;
  team: string | null;
  teamPriority: number;
  sources: Set<AudienceSource>;
  candidates: Candidate[];
}

const emailDomain = (email: string): string => {
  const at = email.lastIndexOf('@');
  return at === -1 ? '' : email.slice(at + 1).toLowerCase();
};

const hasText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/** Add one email to the entry map, or record it as skipped. */
const addRecipient = (
  entries: Map<string, Entry>,
  skipped: SkippedEmail[],
  rawEmail: unknown,
  name: unknown,
  source: AudienceSource,
  priority: number,
  department: unknown,
  team: unknown = null,
  teamPriority = 99
): void => {
  // Optional fields can be empty. Do not treat them as an error.
  if (!hasText(rawEmail)) return;

  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    skipped.push({ email: rawEmail.trim(), source, reason: 'Invalid email' });
    return;
  }

  let entry = entries.get(email);
  if (!entry) {
    entry = {
      email,
      name: null,
      team: null,
      teamPriority: 99,
      sources: new Set(),
      candidates: [],
    };
    entries.set(email, entry);
  }

  // Keep the first name we find in source priority order.
  if (entry.name === null && hasText(name)) {
    entry.name = name.trim();
  }

  // Keep the team with the best priority. Used for the {{team}} merge tag.
  if (hasText(team) && teamPriority < entry.teamPriority) {
    entry.team = team.trim();
    entry.teamPriority = teamPriority;
  }

  entry.sources.add(source);
  entry.candidates.push({ priority, department });
};

/** Read only the keys we know and make them clean string lists. */
const listOf = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map(item => item.trim())
    .filter(item => item !== '');
};

const uniqueLower = (values: string[]): string[] => [
  ...new Set(values.map(v => v.toLowerCase())),
];

/**
 * Compare team names in one form. "Marketing Team" and "Marketing" are the
 * same team, and case or extra spaces do not matter.
 */
const canonicalTeamName = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s+team$/, '');

const resolveEventRecipients = async (
  eventKeys: string[],
  entries: Map<string, Entry>,
  skipped: SkippedEmail[],
  allowedDomains: string[]
): Promise<void> => {
  const wants = (key: EventKey) =>
    eventKeys.length === 0 || eventKeys.includes(key);

  const accept = (row: {
    email: unknown;
    name: unknown;
    department: unknown;
  }) => {
    if (!hasText(row.email)) return;
    const email = row.email.trim().toLowerCase();
    if (
      allowedDomains.length > 0 &&
      !allowedDomains.includes(emailDomain(email))
    ) {
      return;
    }
    addRecipient(
      entries,
      skipped,
      email,
      row.name,
      'event',
      PRIORITY.event,
      row.department
    );
  };

  if (wants('businessHackathon')) {
    const [leaders, members] = await Promise.all([
      prisma.businessHackathon.findMany({
        select: {
          teamLeaderEmail: true,
          teamLeaderName: true,
          department: true,
        },
      }),
      prisma.businessHackathonMembers.findMany({
        select: { memberEmail: true, memberName: true },
      }),
    ]);
    for (const row of leaders) {
      accept({
        email: row.teamLeaderEmail,
        name: row.teamLeaderName,
        department: row.department,
      });
    }
    for (const row of members) {
      accept({
        email: row.memberEmail,
        name: row.memberName,
        department: null,
      });
    }
  }

  if (wants('treasureHunt')) {
    const [leaders, members] = await Promise.all([
      prisma.treasureHunt.findMany({
        select: {
          teamLeaderEmail: true,
          teamLeaderName: true,
          department: true,
        },
      }),
      prisma.treasureHuntMembers.findMany({
        select: { memberEmail: true, memberName: true },
      }),
    ]);
    for (const row of leaders) {
      accept({
        email: row.teamLeaderEmail,
        name: row.teamLeaderName,
        department: row.department,
      });
    }
    for (const row of members) {
      accept({
        email: row.memberEmail,
        name: row.memberName,
        department: null,
      });
    }
  }

  if (wants('bidWise')) {
    const [leaders, members] = await Promise.all([
      prisma.bidWise.findMany({
        select: {
          teamLeaderEmail: true,
          teamLeaderName: true,
          department: true,
        },
      }),
      prisma.bidWiseMembers.findMany({
        select: { memberEmail: true, memberName: true },
      }),
    ]);
    for (const row of leaders) {
      accept({
        email: row.teamLeaderEmail,
        name: row.teamLeaderName,
        department: row.department,
      });
    }
    for (const row of members) {
      accept({
        email: row.memberEmail,
        name: row.memberName,
        department: null,
      });
    }
  }

  if (wants('adovation')) {
    const [leaders, members] = await Promise.all([
      prisma.adovation.findMany({
        select: {
          teamLeaderEmail: true,
          teamLeaderName: true,
          department: true,
        },
      }),
      prisma.adovationMembers.findMany({
        select: { memberEmail: true, memberName: true },
      }),
    ]);
    for (const row of leaders) {
      accept({
        email: row.teamLeaderEmail,
        name: row.teamLeaderName,
        department: row.department,
      });
    }
    for (const row of members) {
      accept({
        email: row.memberEmail,
        name: row.memberName,
        department: null,
      });
    }
  }

  if (wants('startupExpo')) {
    // Startup Expo has no member email collection. Only leaders have email.
    const leaders = await prisma.startupExpo.findMany({
      select: {
        teamLeaderEmail: true,
        teamLeaderName: true,
        department: true,
      },
    });
    for (const row of leaders) {
      accept({
        email: row.teamLeaderEmail,
        name: row.teamLeaderName,
        department: row.department,
      });
    }
  }
};

export const resolveAudience = async (
  segment: AudienceSegment = {}
): Promise<AudienceResult> => {
  const sources = listOf(segment.sources);
  const wants = (source: AudienceSource) =>
    sources.length === 0 || sources.includes(source);

  const roles = listOf(segment.roles);
  const emailDomains = uniqueLower(listOf(segment.emailDomains)).map(d =>
    d.replace(/^@/, '')
  );
  const teams = [
    ...new Set(listOf(segment.teams).map(canonicalTeamName).filter(Boolean)),
  ];
  const departments = listOf(segment.departments).map(d =>
    normaliseDepartment(d)
  );
  const search = hasText(segment.search)
    ? segment.search.trim().toLowerCase()
    : '';
  const recruitmentType = hasText(segment.recruitmentType)
    ? segment.recruitmentType.trim()
    : '';
  const recruitmentStatus = hasText(segment.recruitmentStatus)
    ? segment.recruitmentStatus.trim()
    : '';
  const techDomain = hasText(segment.techDomain)
    ? segment.techDomain.trim()
    : '';
  const eventKeys = hasText(segment.event)
    ? [segment.event.trim()]
    : listOf(segment.event);

  const entries = new Map<string, Entry>();
  const skipped: SkippedEmail[] = [];

  const acceptEmail = (email: unknown): boolean => {
    if (!hasText(email)) return false;
    if (emailDomains.length === 0) return true;
    return emailDomains.includes(emailDomain(email.trim().toLowerCase()));
  };

  // 1. User accounts.
  if (wants('users')) {
    const users = await prisma.user.findMany({
      select: {
        email: true,
        name: true,
        role: true,
        department: true,
        ledTeam: { select: { name: true } },
      },
    });
    for (const user of users) {
      if (roles.length > 0 && !roles.includes(user.role)) continue;
      if (teams.length > 0) {
        const ledTeam = canonicalTeamName(user.ledTeam?.name ?? '');
        if (!ledTeam || !teams.includes(ledTeam)) continue;
      }
      if (!acceptEmail(user.email)) continue;
      addRecipient(
        entries,
        skipped,
        user.email,
        user.name,
        'users',
        PRIORITY.user,
        user.department,
        user.ledTeam?.name,
        PRIORITY.user
      );
    }
  }

  // 2. Newsletter subscribers.
  if (wants('newsletter')) {
    const subscribers = await prisma.newsletter.findMany({
      select: { email: true },
    });
    for (const row of subscribers) {
      if (!acceptEmail(row.email)) continue;
      addRecipient(entries, skipped, row.email, null, 'newsletter', 99, null);
    }
  }

  // 3. Recruitment applications.
  if (wants('recruitment')) {
    const applications = await prisma.recruitmentApplication.findMany({
      select: {
        email: true,
        name: true,
        type: true,
        status: true,
        techDomain: true,
        teamSelection: true,
        branch: true,
      },
    });
    for (const app of applications) {
      if (recruitmentType && app.type !== recruitmentType) continue;
      if (recruitmentStatus && app.status !== recruitmentStatus) continue;
      if (techDomain && app.techDomain !== techDomain) continue;
      if (teams.length > 0) {
        const appTeams = app.teamSelection
          .map(canonicalTeamName)
          .filter(Boolean);
        if (!appTeams.some(t => teams.includes(t))) continue;
      }
      if (!acceptEmail(app.email)) continue;
      addRecipient(
        entries,
        skipped,
        app.email,
        app.name,
        'recruitment',
        PRIORITY.recruitment,
        app.branch,
        app.teamSelection.length > 0 ? app.teamSelection.join(', ') : null,
        PRIORITY.recruitment
      );
    }
  }

  // 4. Event forms: team leaders and members.
  if (wants('event')) {
    await resolveEventRecipients(eventKeys, entries, skipped, emailDomains);
  }

  // 5. Team members.
  if (wants('team')) {
    const members = await prisma.teamMember.findMany({
      where: { isActive: true },
      select: {
        email: true,
        name: true,
        department: true,
        team: { select: { name: true } },
      },
    });
    for (const member of members) {
      if (teams.length > 0) {
        const teamName = canonicalTeamName(member.team.name);
        if (!teams.includes(teamName)) continue;
      }
      if (!acceptEmail(member.email)) continue;
      addRecipient(
        entries,
        skipped,
        member.email,
        member.name,
        'team',
        PRIORITY.team,
        member.department,
        member.team.name,
        PRIORITY.team
      );
    }
  }

  // Merge candidates and apply the final filters.
  const recipients: AudienceRecipient[] = [];
  for (const entry of entries.values()) {
    const sorted = [...entry.candidates].sort(
      (a, b) => a.priority - b.priority
    );

    // Department order: user -> recruitment branch -> team member -> event.
    let rawDepartment: unknown = null;
    for (const candidate of sorted) {
      if (hasText(candidate.department)) {
        rawDepartment = candidate.department;
        break;
      }
    }

    // Fallback: read the department from the college email domain.
    // Example: rahul@cse.nits.ac.in -> CSE. Never from the part before "@".
    // A saved value that maps to UNKNOWN also falls back to the email domain.
    const fromText = normaliseDepartment(rawDepartment);
    const department =
      fromText !== 'UNKNOWN'
        ? fromText
        : deriveDepartmentFromEmail(entry.email);

    if (departments.length > 0 && !departments.includes(department)) {
      continue;
    }

    if (search) {
      const inEmail = entry.email.includes(search);
      const inName = (entry.name ?? '').toLowerCase().includes(search);
      if (!inEmail && !inName) continue;
    }

    recipients.push({
      email: entry.email,
      name: entry.name,
      department,
      team: entry.team,
      sources: [...entry.sources],
    });
  }

  return { recipients, skipped };
};
