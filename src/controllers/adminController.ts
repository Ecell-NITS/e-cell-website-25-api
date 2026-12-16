import { Request, Response } from 'express';
import { prisma } from '../prisma/client';
import { Role } from '@prisma/client';
import { normaliseDepartment } from '../services/departments';

/**
 * GET ALL USERS (Admin / Superadmin)
 */
export const getUsers = async (_req: Request, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        teamId: true,
        ledTeam: { select: { id: true, name: true, slug: true } },
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({
      status: 'success',
      count: users.length,
      data: users,
    });
  } catch (error) {
    console.error('GET USERS ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch users',
    });
  }
};

/**
 * UPDATE USER ROLE (ADMIN or SUPERADMIN)
 */
/**
 * UPDATE USER DEPARTMENT (ADMIN or SUPERADMIN)
 * Empty text clears the value. Other text is normalised to one of the 10 codes.
 */
export const updateUserDepartment = async (req: Request, res: Response) => {
  const userId = req.params.userId as string;
  const raw = (req.body as { department?: unknown }).department;

  if (!userId) {
    return res.status(400).json({
      status: 'error',
      message: 'User ID is required',
    });
  }

  if (raw !== null && raw !== undefined && typeof raw !== 'string') {
    return res.status(400).json({
      status: 'error',
      message: 'Department must be text',
    });
  }

  const text = typeof raw === 'string' ? raw.trim() : '';
  const department = text === '' ? null : normaliseDepartment(text);

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      return res.status(404).json({
        status: 'error',
        message: 'User not found',
      });
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { department },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        createdAt: true,
      },
    });

    return res.status(200).json({
      status: 'success',
      message: 'User department updated',
      data: updated,
    });
  } catch (error) {
    console.error('UPDATE DEPARTMENT ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update user department',
    });
  }
};

/**
 * MAKE TEAM LEAD (SUPERADMIN only)
 * Sets role = TEAM_LEADER and teamId for one user.
 * The lead must log in again to get a token with the new role.
 */
export const makeTeamLead = async (req: Request, res: Response) => {
  const userId = req.params.userId as string;
  const rawTeamId = (req.body as { teamId?: unknown }).teamId;

  if (!userId) {
    return res.status(400).json({
      status: 'error',
      message: 'User ID is required',
    });
  }

  if (typeof rawTeamId !== 'string' || rawTeamId.trim() === '') {
    return res.status(400).json({
      status: 'error',
      message: 'teamId is required',
    });
  }

  const teamId = rawTeamId.trim();
  const OBJECT_ID = /^[a-f\d]{24}$/i;

  try {
    // A malformed id cannot match any user. Treat it as not found.
    if (!OBJECT_ID.test(userId)) {
      return res.status(404).json({
        status: 'error',
        message: 'User not found',
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, teamId: true },
    });

    if (!user) {
      return res.status(404).json({
        status: 'error',
        message: 'User not found',
      });
    }

    if (user.role === Role.SUPERADMIN) {
      return res.status(403).json({
        status: 'error',
        message: 'Cannot change a SUPERADMIN to team lead from here',
      });
    }

    if (user.role === Role.ADMIN) {
      return res.status(400).json({
        status: 'error',
        message: 'Remove admin role first',
      });
    }

    if (!OBJECT_ID.test(teamId)) {
      return res.status(404).json({
        status: 'error',
        message: 'Team not found',
      });
    }

    const team = await prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true, name: true, slug: true, isActive: true },
    });

    if (!team || !team.isActive) {
      return res.status(404).json({
        status: 'error',
        message: 'Team not found',
      });
    }

    if (user.role === Role.TEAM_LEADER && user.teamId === team.id) {
      return res.status(400).json({
        status: 'error',
        message: 'User is already team lead for this team',
      });
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { role: Role.TEAM_LEADER, teamId: team.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        teamId: true,
        ledTeam: {
          select: { id: true, name: true, slug: true },
        },
      },
    });

    return res.status(200).json({
      status: 'success',
      message: `User is now team lead for ${team.name}`,
      data: updated,
    });
  } catch (error) {
    console.error('MAKE TEAM LEAD ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to make team lead',
    });
  }
};

export const updateUserRole = async (
  req: Request,
  res: Response,
  role: Role
) => {
  const userId = req.params.userId as string;

  if (!userId) {
    return res.status(400).json({
      status: 'error',
      message: 'User ID is required',
    });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    if (!user) {
      return res.status(404).json({
        status: 'error',
        message: 'User not found',
      });
    }

    // Prevent unnecessary update
    if (user.role === role) {
      return res.status(400).json({
        status: 'error',
        message: `User is already ${role}`,
      });
    }

    // Prevent demoting last SUPERADMIN
    if (user.role === Role.SUPERADMIN && role !== Role.SUPERADMIN) {
      const superAdminCount = await prisma.user.count({
        where: { role: Role.SUPERADMIN },
      });

      if (superAdminCount <= 1) {
        return res.status(403).json({
          status: 'error',
          message: 'Cannot demote the last SUPERADMIN',
        });
      }
    }

    // A stale teamId would keep the old team link after a role change.
    await prisma.user.update({
      where: { id: userId },
      data: { role, teamId: null },
    });

    return res.status(200).json({
      status: 'success',
      message: `User role updated to ${role}`,
    });
  } catch (error) {
    console.error('UPDATE ROLE ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update user role',
    });
  }
};
