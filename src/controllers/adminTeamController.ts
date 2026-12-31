import { Request, Response } from 'express';
import { Prisma, Role } from '@prisma/client';
import { prisma } from '../prisma/client';
import { sendEmail } from '../utils/email';
import {
  getTeamWelcomeEmailHtml,
  getTeamWelcomeEmailText,
  getTeamWelcomeSubject,
} from '../utils/teamWelcomeEmail';
import {
  addTeamMemberSchema,
  updateTeamMemberSchema,
} from '../validators/teamMember.validator';

import { logger } from '../utils/logger';
import { isObjectId } from '../utils/params';

/** Fields returned for one team member. */
const memberSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  scholarId: true,
  teamId: true,
  position: true,
  year: true,
  department: true,
  isActive: true,
  addedBy: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TeamMemberSelect;

/** Empty text clears the column. The validator already checked the code. */
const departmentValue = (value: string | null | undefined) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const text = value.trim().toUpperCase();
  return text === '' ? null : text;
};

/** Empty optional text is saved as null. Null input also clears the field. */
const optionalText = (value: string | null | undefined) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const text = value.trim();
  return text === '' ? null : text;
};

type ScopeResult =
  | { ok: true; teamId: string | null }
  | { ok: false; status: number; message: string };

/**
 * Work out which team the caller may touch.
 *
 * ADMIN / SUPERADMIN: teamId comes from the request. If it is empty:
 *   with allowAll the scope is null (all teams), else 400.
 */
const resolveTeamScope = async (
  req: Request,
  requestedTeamId: unknown,
  opts?: { allowAll?: boolean }
): Promise<ScopeResult> => {
  const user = req.user;
  if (!user) {
    return { ok: false, status: 401, message: 'Unauthorized' };
  }

  const requested =
    typeof requestedTeamId === 'string' ? requestedTeamId.trim() : '';

  // ADMIN or SUPERADMIN
  if (requested !== '') {
    if (!isObjectId(requested)) {
      return { ok: false, status: 404, message: 'Team not found' };
    }
    const team = await prisma.team.findUnique({
      where: { id: requested },
      select: { id: true },
    });
    if (!team) {
      return { ok: false, status: 404, message: 'Team not found' };
    }
    return { ok: true, teamId: requested };
  }

  if (opts?.allowAll) {
    return { ok: true, teamId: null };
  }
  return { ok: false, status: 400, message: 'teamId is required' };
};

/**
 * Check that the caller may change one member row (PATCH / DELETE).
 * Returns the member when the check passes.
 */
const resolveMemberScope = async (req: Request, memberId: string) => {
  if (!isObjectId(memberId)) {
    return { ok: false as const, status: 404, message: 'Member not found' };
  }

  const member = await prisma.teamMember.findUnique({
    where: { id: memberId },
    select: { id: true, teamId: true, email: true, isActive: true },
  });
  if (!member) {
    return { ok: false as const, status: 404, message: 'Member not found' };
  }

  const user = req.user;
  if (!user) {
    return { ok: false as const, status: 401, message: 'Unauthorized' };
  }

  return { ok: true as const, member };
};

/**
 * LIST TEAMS (ADMIN or SUPERADMIN)
 * Used by the Users page (team picker) and later by the Team page.
 */
export const getTeams = async (_req: Request, res: Response) => {
  try {
    const teams = await prisma.team.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        isActive: true,
        // Count only active members so the number matches the Team page
        // and the email audience.
        _count: { select: { members: { where: { isActive: true } } } },
      },
    });

    return res.status(200).json({
      status: 'success',
      count: teams.length,
      data: teams,
    });
  } catch (error) {
    logger.error('GET TEAMS ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch teams',
    });
  }
};

/**
 * LIST TEAM MEMBERS(ADMIN or SUPERADMIN)
 * Query: teamId (admins only), search (name or email), active=true|false|all
 */
export const listTeamMembers = async (req: Request, res: Response) => {
  const query = req.query as {
    teamId?: unknown;
    search?: unknown;
    active?: unknown;
  };

  try {
    const scope = await resolveTeamScope(req, query.teamId, {
      allowAll: true,
    });
    if (!scope.ok) {
      return res.status(scope.status).json({
        status: 'error',
        message: scope.message,
      });
    }

    const where: Prisma.TeamMemberWhereInput = {};
    if (scope.teamId) where.teamId = scope.teamId;

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search !== '') {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const active =
      typeof query.active === 'string' ? query.active.trim() : 'true';
    if (active === 'true') where.isActive = true;
    else if (active === 'false') where.isActive = false;
    // 'all' or anything else: no isActive filter

    const [members, team] = await Promise.all([
      prisma.teamMember.findMany({
        where,
        orderBy: { name: 'asc' },
        select: memberSelect,
      }),
      scope.teamId
        ? prisma.team.findUnique({
            where: { id: scope.teamId },
            select: { id: true, name: true, slug: true },
          })
        : Promise.resolve(null),
    ]);

    return res.status(200).json({
      status: 'success',
      count: members.length,
      team,
      data: members,
    });
  } catch (error) {
    logger.error('LIST TEAM MEMBERS ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch team members',
    });
  }
};

/**
 * CSV EXPORT (ADMIN or SUPERADMIN)
 * Query: teamId (optional; empty exports all teams), active=true|false|all
 */
export const exportTeamMembers = async (req: Request, res: Response) => {
  const query = req.query as { teamId?: unknown; active?: unknown };

  try {
    const scope = await resolveTeamScope(req, query.teamId, {
      allowAll: true,
    });
    if (!scope.ok) {
      return res.status(scope.status).json({
        status: 'error',
        message: scope.message,
      });
    }

    // Follow the selected status filter. Default is active only, so removed
    // members are excluded unless the caller asks for them or for all.
    const where: Prisma.TeamMemberWhereInput = {};
    if (scope.teamId) where.teamId = scope.teamId;

    const active =
      typeof query.active === 'string' ? query.active.trim() : 'true';
    if (active === 'false') where.isActive = false;
    else if (active !== 'all') where.isActive = true;

    const members = await prisma.teamMember.findMany({
      where,
      orderBy: [{ team: { name: 'asc' } }, { name: 'asc' }],
      select: {
        name: true,
        email: true,
        phone: true,
        scholarId: true,
        team: { select: { name: true } },
        position: true,
        year: true,
        department: true,
        isActive: true,
        createdAt: true,
      },
    });

    const csvCell = (value: unknown) => {
      const raw = value === null || value === undefined ? '' : String(value);
      // Block spreadsheet formula prefixes.
      const text = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${text.replace(/"/g, '""')}"`;
    };

    const header = [
      'Name',
      'Email',
      'Phone',
      'Scholar ID',
      'Team',
      'Position',
      'Year',
      'Department',
      'Active',
      'Created At',
    ];

    const lines = [
      header.map(csvCell).join(','),
      ...members.map(m =>
        [
          m.name,
          m.email,
          m.phone ?? '',
          m.scholarId ?? '',
          m.team?.name ?? '',
          m.position ?? '',
          m.year ?? '',
          m.department ?? '',
          m.isActive ? 'yes' : 'no',
          m.createdAt.toISOString(),
        ]
          .map(csvCell)
          .join(',')
      ),
    ];

    const fileName = scope.teamId ? 'team-members.csv' : 'all-team-members.csv';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.status(200).send(lines.join('\n'));
  } catch (error) {
    logger.error('EXPORT TEAM MEMBERS ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to export team members',
    });
  }
};

/**
 * ADD TEAM MEMBER(ADMIN or SUPERADMIN)
 * Same (email, teamId) again updates the existing row and returns 200.
 * A new row returns 201.
 */
export const addTeamMember = async (req: Request, res: Response) => {
  const parsed = addTeamMemberSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.join('.');
    return res.status(400).json({
      status: 'error',
      message: field ? `${field}: ${issue.message}` : issue.message,
    });
  }

  try {
    const scope = await resolveTeamScope(req, parsed.data.teamId);
    if (!scope.ok) {
      return res.status(scope.status).json({
        status: 'error',
        message: scope.message,
      });
    }
    if (!scope.teamId) {
      return res.status(400).json({
        status: 'error',
        message: 'teamId is required',
      });
    }

    const data = parsed.data;
    const fields = {
      name: data.name,
      email: data.email,
      phone: optionalText(data.phone) ?? null,
      scholarId: optionalText(data.scholarId) ?? null,
      department: departmentValue(data.department) ?? null,
      year: optionalText(data.year) ?? null,
      position: optionalText(data.position) ?? null,
    };

    const existing = await prisma.teamMember.findUnique({
      where: {
        email_teamId: { email: data.email, teamId: scope.teamId },
      },
      select: { id: true, isActive: true },
    });

    if (existing) {
      // A removed member must not come back through the add form. Only a
      // SUPERADMIN can reactivate them with the explicit status toggle.
      if (!existing.isActive) {
        return res.status(409).json({
          status: 'error',
          message:
            'This member was removed from the team and cannot be re-added.',
        });
      }

      // Re-adding an active member updates the details they sent, but empty
      // optional values keep the saved data instead of wiping it to null.
      const update: Prisma.TeamMemberUpdateInput = {
        name: data.name,
        email: data.email,
      };
      const phone = optionalText(data.phone);
      if (phone) update.phone = phone;
      const scholarId = optionalText(data.scholarId);
      if (scholarId) update.scholarId = scholarId;
      const department = departmentValue(data.department);
      if (department) update.department = department;
      const year = optionalText(data.year);
      if (year) update.year = year;
      const position = optionalText(data.position);
      if (position) update.position = position;

      const updated = await prisma.teamMember.update({
        where: { id: existing.id },
        data: update,
        select: memberSelect,
      });
      return res.status(200).json({
        status: 'success',
        message: 'Member already exists in this team. Details updated.',
        data: updated,
      });
    }

    const created = await prisma.teamMember.create({
      data: {
        ...fields,
        teamId: scope.teamId,
        isActive: true,
        addedBy: req.user?.id ?? null,
      },
      select: memberSelect,
    });

    // Welcome email. Fail soft: a mail error never removes the member.
    let emailSent = false;
    let warning: string | undefined;
    try {
      const team = await prisma.team.findUnique({
        where: { id: scope.teamId },
        select: { name: true },
      });
      const welcome = {
        name: created.name,
        email: created.email,
        teamName: team?.name ?? 'E-Cell',
        position: created.position,
      };
      await sendEmail({
        email: created.email,
        subject: getTeamWelcomeSubject(welcome.teamName),
        message: getTeamWelcomeEmailText(welcome),
        html: getTeamWelcomeEmailHtml(welcome),
      });
      emailSent = true;
    } catch (error) {
      logger.error('TEAM WELCOME EMAIL ERROR:', error);
      warning = 'Member added, but the welcome email could not be sent.';
    }

    return res.status(201).json({
      status: 'success',
      message: 'Member added.',
      data: created,
      emailSent,
      ...(warning ? { warning } : {}),
    });
  } catch (error) {
    logger.error('ADD TEAM MEMBER ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to add team member',
    });
  }
};

/**
 * EDIT TEAM MEMBER(ADMIN or SUPERADMIN)
 * A member stays in their team. Only the sent fields change.
 */
export const updateTeamMember = async (req: Request, res: Response) => {
  const memberId = req.params.id as string;

  // Team leads (ADMIN) may edit details, but only a SUPERADMIN may
  // deactivate or reactivate a member.
  if (
    req.body &&
    typeof req.body === 'object' &&
    'isActive' in req.body &&
    req.user?.role !== Role.SUPERADMIN
  ) {
    return res.status(403).json({
      status: 'error',
      message: 'Only a SUPERADMIN can change member status',
    });
  }

  const parsed = updateTeamMemberSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.join('.');
    return res.status(400).json({
      status: 'error',
      message: field ? `${field}: ${issue.message}` : issue.message,
    });
  }

  try {
    const scope = await resolveMemberScope(req, memberId);
    if (!scope.ok) {
      return res.status(scope.status).json({
        status: 'error',
        message: scope.message,
      });
    }
    const member = scope.member;
    const data = parsed.data;

    // Keep emails unique inside one team.
    if (data.email && data.email !== member.email) {
      const clash = await prisma.teamMember.findFirst({
        where: {
          teamId: member.teamId,
          email: data.email,
          NOT: { id: memberId },
        },
        select: { id: true },
      });
      if (clash) {
        return res.status(409).json({
          status: 'error',
          message: 'Another member in this team uses this email',
        });
      }
    }

    const update: Prisma.TeamMemberUpdateInput = {};
    if (data.name !== undefined) update.name = data.name;
    if (data.email !== undefined) update.email = data.email;
    if (data.phone !== undefined) update.phone = optionalText(data.phone);
    if (data.scholarId !== undefined)
      update.scholarId = optionalText(data.scholarId);
    if (data.department !== undefined)
      update.department = departmentValue(data.department);
    if (data.year !== undefined) update.year = optionalText(data.year);
    if (data.position !== undefined)
      update.position = optionalText(data.position);
    if (data.isActive !== undefined) update.isActive = data.isActive;

    const updated = await prisma.teamMember.update({
      where: { id: memberId },
      data: update,
      select: memberSelect,
    });

    return res.status(200).json({
      status: 'success',
      message: 'Member updated.',
      data: updated,
    });
  } catch (error) {
    logger.error('UPDATE TEAM MEMBER ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update team member',
    });
  }
};

/**
 * SOFT DELETE TEAM MEMBER (ADMIN or SUPERADMIN only)
 * Sets isActive = false. The row is never removed.
 */
export const deleteTeamMember = async (req: Request, res: Response) => {
  const memberId = req.params.id as string;
  if (req.user?.role !== Role.SUPERADMIN) {
    return res.status(403).json({
      status: 'error',
      message: 'Only a SUPERADMIN can remove members',
    });
  }
  try {
    const scope = await resolveMemberScope(req, memberId);
    if (!scope.ok) {
      return res.status(scope.status).json({
        status: 'error',
        message: scope.message,
      });
    }
    if (!scope.member.isActive) {
      return res.status(400).json({
        status: 'error',
        message: 'Member is already inactive',
      });
    }

    const updated = await prisma.teamMember.update({
      where: { id: memberId },
      data: { isActive: false },
      select: memberSelect,
    });

    return res.status(200).json({
      status: 'success',
      message: 'Member removed.',
      data: updated,
    });
  } catch (error) {
    logger.error('DELETE TEAM MEMBER ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to remove team member',
    });
  }
};
