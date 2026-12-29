import { Request, Response } from 'express';
import { prisma } from '../prisma/client';
import { DEPARTMENTS, normaliseDepartment } from '../services/departments';

const DAY = 24 * 60 * 60 * 1000;
const IST_OFFSET = 5.5 * 60 * 60 * 1000;

const parseRange = (value?: string): number => {
  if (value === '7d') return 7;
  if (value === '90d') return 90;
  return 30;
};

const istDateStr = (date: Date): string => {
  const ms = date.getTime() + IST_OFFSET;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const rangeStartUtc = (days: number): Date => {
  const now = Date.now();
  const istNow = now + IST_OFFSET;
  const istDate = new Date(istNow);
  const midnightIstUtc =
    Date.UTC(
      istDate.getUTCFullYear(),
      istDate.getUTCMonth(),
      istDate.getUTCDate()
    ) - IST_OFFSET;
  const start = midnightIstUtc - (days - 1) * DAY;
  return new Date(start);
};

// ── 60 s in-memory cache ──
const cache = new Map<string, { expires: number; data: unknown }>();

const csvEscape = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  // Block spreadsheet formula prefixes.
  const text = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
};

const toCsv = (rows: Record<string, unknown>[], columns: string[]): string => {
  const header = columns.join(',');
  const lines = rows.map(row =>
    columns.map(col => csvEscape(row[col])).join(',')
  );
  return [header, ...lines].join('\n');
};

export const getAnalytics = async (req: Request, res: Response) => {
  const rangeParam = (req.query.range as string) || '30d';
  const days = parseRange(rangeParam);
  const cacheKey = rangeParam;

  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) {
    return res.status(200).json({ status: 'success', data: cached.data });
  }

  try {
    const start = rangeStartUtc(days);

    // ── totals ──
    const [
      usersCount,
      newsletterCount,
      teamMembersCount,
      queriesCount,
      unreadQueriesCount,
      applicationsCount,
      feedbackCount,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.newsletter.count(),
      prisma.teamMember.count(),
      prisma.query.count(),
      prisma.query.count({ where: { read: false } }),
      prisma.recruitmentApplication.count(),
      prisma.feedback.count(),
    ]);

    // ── users ──
    const users = await prisma.user.findMany({
      select: { email: true, role: true, department: true, createdAt: true },
    });

    const domainMap = new Map<string, number>();
    const roleMap = new Map<string, number>();
    const userDeptMap = new Map<string, number>();
    for (const d of DEPARTMENTS) {
      userDeptMap.set(d, 0);
      roleMap.set(d, 0);
    }
    // roles zero-fill with actual roles
    for (const r of ['CLIENT', 'ADMIN', 'SUPERADMIN', 'TEAM_LEADER']) {
      roleMap.set(r, 0);
    }
    for (const u of users) {
      const domain = (u.email.split('@')[1] || '').toLowerCase().trim();
      domainMap.set(domain, (domainMap.get(domain) || 0) + 1);
      roleMap.set(u.role, (roleMap.get(u.role) || 0) + 1);
      const dept = normaliseDepartment(u.department);
      userDeptMap.set(dept, (userDeptMap.get(dept) || 0) + 1);
    }
    const usersByDomain = [...domainMap.entries()]
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count);
    const usersByRole = [...roleMap.entries()]
      .filter(([role]) =>
        ['CLIENT', 'ADMIN', 'SUPERADMIN', 'TEAM_LEADER'].includes(role)
      )
      .map(([role, count]) => ({ role, count }));
    const usersByDepartment = [...userDeptMap.entries()].map(
      ([department, count]) => ({
        department,
        count,
      })
    );

    // ── contacts (unique emails, merged department) ──
    const [newsletters, queries, applications, teamMembers] = await Promise.all(
      [
        prisma.newsletter.findMany({ select: { email: true } }),
        prisma.query.findMany({ select: { email: true } }),
        prisma.recruitmentApplication.findMany({
          select: { email: true, branch: true },
        }),
        prisma.teamMember.findMany({
          select: { email: true, department: true },
        }),
      ]
    );

    const eventModels = [
      prisma.businessHackathon,
      prisma.treasureHunt,
      prisma.bidWise,
      prisma.adovation,
      prisma.startupExpo,
    ];
    const eventRowsAll: { teamLeaderEmail?: string; department?: unknown }[] =
      [];
    for (const model of eventModels) {
      const rows = await (model as any).findMany({
        select: { teamLeaderEmail: true, department: true },
      });
      eventRowsAll.push(...(rows as any[]));
    }

    type Cand = { prio: number; dept: unknown };
    const candidates = new Map<string, Cand[]>();
    const addCandidate = (email: unknown, prio: number, dept: unknown) => {
      if (typeof email !== 'string') return;
      const key = email.trim().toLowerCase();
      if (!key || !key.includes('@')) return;
      if (!candidates.has(key)) candidates.set(key, []);
      candidates.get(key)!.push({ prio, dept });
    };

    for (const u of users) addCandidate(u.email, 1, u.department);
    for (const a of applications) addCandidate(a.email, 2, a.branch);
    for (const tm of teamMembers) addCandidate(tm.email, 3, tm.department);
    for (const e of eventRowsAll)
      addCandidate(e.teamLeaderEmail, 4, e.department);
    for (const n of newsletters) addCandidate(n.email, 99, null);
    for (const q of queries) addCandidate(q.email, 99, null);

    const contactsDeptMap = new Map<string, number>();
    for (const d of DEPARTMENTS) contactsDeptMap.set(d, 0);
    for (const [, cands] of candidates) {
      cands.sort((a, b) => a.prio - b.prio);
      let raw: unknown = null;
      for (const c of cands) {
        if (
          c.dept !== null &&
          c.dept !== undefined &&
          String(c.dept).trim() !== ''
        ) {
          raw = c.dept;
          break;
        }
      }
      const dept = normaliseDepartment(raw);
      contactsDeptMap.set(dept, (contactsDeptMap.get(dept) || 0) + 1);
    }
    const contactsByDepartment = [...contactsDeptMap.entries()].map(
      ([department, count]) => ({ department, count })
    );

    // ── signups by IST day (zero-filled) ──
    const signupMap = new Map<string, number>();
    for (let i = 0; i < days; i++) {
      const d = new Date(start.getTime() + i * DAY);
      signupMap.set(istDateStr(d), 0);
    }
    for (const u of users) {
      if (u.createdAt >= start) {
        const key = istDateStr(u.createdAt);
        if (signupMap.has(key)) {
          signupMap.set(key, (signupMap.get(key) || 0) + 1);
        }
      }
    }
    const signups = [...signupMap.entries()].map(([date, count]) => ({
      date,
      count,
    }));

    // ── recruitment ──
    const recs = await prisma.recruitmentApplication.findMany({
      select: {
        type: true,
        status: true,
        techDomain: true,
        teamSelection: true,
        branch: true,
      },
    });
    const recDraft = recs.filter(r => r.status === 'DRAFT').length;
    const recSubmitted = recs.filter(r => r.status === 'SUBMITTED').length;
    const recTech = recs.filter(r => r.type === 'TECH').length;
    const recOther = recs.filter(r => r.type === 'OTHER').length;

    const byDomainMap = new Map<string, number>();
    for (const r of recs) {
      const key = r.techDomain || 'NONE';
      byDomainMap.set(key, (byDomainMap.get(key) || 0) + 1);
    }
    const byTeamMap = new Map<string, number>();
    for (const r of recs) {
      for (const t of r.teamSelection || []) {
        byTeamMap.set(t, (byTeamMap.get(t) || 0) + 1);
      }
    }
    const recDeptMap = new Map<string, number>();
    for (const d of DEPARTMENTS) recDeptMap.set(d, 0);
    for (const r of recs) {
      const dept = normaliseDepartment(r.branch);
      recDeptMap.set(dept, (recDeptMap.get(dept) || 0) + 1);
    }

    const recruitment = {
      draft: recDraft,
      submitted: recSubmitted,
      tech: recTech,
      other: recOther,
      byDomain: [...byDomainMap.entries()].map(([domain, count]) => ({
        domain,
        count,
      })),
      byTeam: [...byTeamMap.entries()].map(([team, count]) => ({
        team,
        count,
      })),
      byDepartment: [...recDeptMap.entries()].map(([department, count]) => ({
        department,
        count,
      })),
    };

    // ── events ──
    const eventDefs: { name: string; model: any; vice?: boolean }[] = [
      { name: 'Business Hackathon', model: prisma.businessHackathon },
      { name: 'Treasure Hunt', model: prisma.treasureHunt, vice: true },
      { name: 'BID-WISE', model: prisma.bidWise },
      { name: 'Adovation', model: prisma.adovation },
      { name: 'Startup Expo', model: prisma.startupExpo },
    ];
    const events: { event: string; teams: number; people: number }[] = [];
    for (const def of eventDefs) {
      const rows = (await def.model.findMany({
        select: { teamMembers: true },
      })) as any[];
      let people = 0;
      for (const r of rows) {
        const members = Array.isArray(r.teamMembers) ? r.teamMembers.length : 0;
        people += 1 + members + (def.vice ? 1 : 0);
      }
      events.push({ event: def.name, teams: rows.length, people });
    }

    // ── queries ──
    const queriesAll = await prisma.query.findMany({
      select: { read: true, createdAt: true },
    });
    const qRead = queriesAll.filter(q => q.read).length;
    const qUnread = queriesAll.filter(q => !q.read).length;
    const sevenDaysAgo = new Date(Date.now() - 7 * DAY);
    const qLast7d = queriesAll.filter(q => q.createdAt >= sevenDaysAgo).length;

    // ── feedback ──
    const feedbacks = await prisma.feedback.findMany({
      select: { rating: true, aiSentiment: true },
    });
    const avgRating =
      feedbacks.length === 0
        ? 0
        : feedbacks.reduce((s, f) => s + (f.rating || 0), 0) / feedbacks.length;
    const byRatingMap = new Map<number, number>();
    for (let r = 1; r <= 5; r++) byRatingMap.set(r, 0);
    for (const f of feedbacks) {
      const r = f.rating;
      if (r >= 1 && r <= 5) {
        byRatingMap.set(r, (byRatingMap.get(r) || 0) + 1);
      }
    }
    const byRating = [...byRatingMap.entries()].map(([rating, count]) => ({
      rating,
      count,
    }));
    const sentimentMap = new Map<string, number>();
    for (const f of feedbacks) {
      const key = f.aiSentiment || 'UNKNOWN';
      sentimentMap.set(key, (sentimentMap.get(key) || 0) + 1);
    }
    const sentiment = [...sentimentMap.entries()].map(([sentiment, count]) => ({
      sentiment,
      count,
    }));

    // ── emails ──
    const campaignsCount = await prisma.emailCampaign.count();
    const emailLogs = await prisma.emailLog.findMany({
      select: { status: true },
    });
    const emailSent = emailLogs.filter(l => l.status === 'SENT').length;
    const emailFailed = emailLogs.filter(l => l.status === 'FAILED').length;

    const data = {
      totals: {
        users: usersCount,
        newsletter: newsletterCount,
        teamMembers: teamMembersCount,
        queries: queriesCount,
        unreadQueries: unreadQueriesCount,
        applications: applicationsCount,
        feedback: feedbackCount,
      },
      usersByDomain,
      usersByRole,
      usersByDepartment,
      contactsByDepartment,
      signups,
      recruitment,
      events,
      queries: { read: qRead, unread: qUnread, last7d: qLast7d },
      feedback: {
        averageRating: Math.round(avgRating * 100) / 100,
        byRating,
        sentiment,
      },
      emails: {
        campaigns: campaignsCount,
        sent: emailSent,
        failed: emailFailed,
      },
    };

    cache.set(cacheKey, { expires: Date.now() + 60000, data });
    return res.status(200).json({ status: 'success', data });
  } catch (error) {
    console.error('GET ANALYTICS ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch analytics',
    });
  }
};

export const exportAnalytics = async (req: Request, res: Response) => {
  const type = (req.query.type as string) || 'users';

  try {
    if (type === 'users') {
      const rows = await prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          department: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });
      const csv = toCsv(
        rows.map(r => ({
          id: r.id,
          name: r.name || '',
          email: r.email,
          role: r.role,
          department: r.department || '',
          createdAt: r.createdAt.toISOString(),
        })),
        ['id', 'name', 'email', 'role', 'department', 'createdAt']
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="users.csv"');
      return res.status(200).send(csv);
    }

    if (type === 'applications') {
      const rows = await prisma.recruitmentApplication.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          type: true,
          status: true,
          branch: true,
          techDomain: true,
          teamSelection: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });
      const csv = toCsv(
        rows.map(r => ({
          id: r.id,
          name: r.name,
          email: r.email,
          type: r.type,
          status: r.status,
          branch: r.branch || '',
          techDomain: r.techDomain || '',
          teamSelection: (r.teamSelection || []).join(';'),
          createdAt: r.createdAt.toISOString(),
        })),
        [
          'id',
          'name',
          'email',
          'type',
          'status',
          'branch',
          'techDomain',
          'teamSelection',
          'createdAt',
        ]
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="applications.csv"'
      );
      return res.status(200).send(csv);
    }

    if (type === 'team') {
      const rows = await prisma.teamMember.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          department: true,
          position: true,
          year: true,
          isActive: true,
          createdAt: true,
          team: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      const csv = toCsv(
        rows.map(r => ({
          id: r.id,
          name: r.name,
          email: r.email,
          phone: r.phone || '',
          team: r.team?.name || '',
          department: r.department || '',
          position: r.position || '',
          year: r.year || '',
          isActive: r.isActive,
          createdAt: r.createdAt.toISOString(),
        })),
        [
          'id',
          'name',
          'email',
          'phone',
          'team',
          'department',
          'position',
          'year',
          'isActive',
          'createdAt',
        ]
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="team.csv"');
      return res.status(200).send(csv);
    }

    return res
      .status(400)
      .json({ status: 'error', message: 'Unknown export type' });
  } catch (error) {
    console.error('EXPORT ANALYTICS ERROR:', error);
    return res
      .status(500)
      .json({ status: 'error', message: 'Failed to export' });
  }
};
