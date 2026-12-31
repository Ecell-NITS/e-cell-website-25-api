import { Request, Response } from 'express';
import { prisma } from '../prisma/client';
import { Role } from '@prisma/client';
import { normaliseDepartment } from '../services/departments';

import { logger } from '../utils/logger';
import { isObjectId } from '../utils/params';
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
    logger.error('GET USERS ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch users',
    });
  }
};

/**
 * UPDATE USER ROLE (SUPERADMIN only)
 */
/**
 * UPDATE USER DEPARTMENT (ADMIN or SUPERADMIN)
 * Empty text clears the value. Other text is normalised to one of the 10 codes.
 */
export const updateUserDepartment = async (req: Request, res: Response) => {
  const userId = req.params.userId as string;
  const raw = (req.body as { department?: unknown }).department;

  if (!isObjectId(userId)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid user ID',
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
    logger.error('UPDATE DEPARTMENT ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update user department',
    });
  }
};

export const updateUserRole = async (
  req: Request,
  res: Response,
  role: Role
) => {
  const userId = req.params.userId as string;

  if (!isObjectId(userId)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid user ID',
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

    // No one may demote a SUPERADMIN, not even another SUPERADMIN.
    if (user.role === Role.SUPERADMIN && role !== Role.SUPERADMIN) {
      return res.status(403).json({
        status: 'error',
        message: 'Cannot demote a SUPERADMIN',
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
    logger.error('UPDATE ROLE ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update user role',
    });
  }
};
