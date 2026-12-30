import { Request, Response, NextFunction } from 'express';
import { updateProfileSchema } from '../../validators/auth.validator';
import { AppError } from '../../utils/AppError';
import prisma from '../../utils/prisma';
import { normaliseDepartment } from '../../services/departments';
import { isObjectId } from '../../utils/params';
import { clearRefreshCookie } from '../../utils/cookies';

/* =======================
   GET CURRENT USER
======================= */
export const getMe = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      bio: true,
      role: true,
      department: true,
      userimg: true,
      picture: true,
      linkedin: true,
      github: true,
      instagram: true,
      facebook: true,
      isVerified: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!user) {
    throw new AppError('User not found', 404);
  }

  // Return a unified 'picture' field — prefer userimg over Google picture
  const unifiedUser = {
    ...user,
    picture: user.userimg || user.picture || '',
  };

  res.status(200).json({
    status: 'success',
    data: { user: unifiedUser },
  });
};

/* =======================
   GET PUBLIC PROFILE
======================= */
export const getPublicProfile = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    if (!isObjectId(id)) {
      throw new AppError('Invalid user id', 400);
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        bio: true,
        picture: true,
        linkedin: true,
        github: true,
      },
    });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    res.status(200).json({
      status: 'success',
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

/* =======================
   UPDATE PROFILE
======================= */
export const updateProfile = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const data = updateProfileSchema.parse(req.body);

    // Only a SUPERADMIN may change roles, and never demote the last SUPERADMIN.
    if (data.role) {
      if (req.user.role !== 'SUPERADMIN') {
        throw new AppError(
          'Only a superadmin can update the position/role',
          403
        );
      }
      if (!['CLIENT', 'ADMIN', 'SUPERADMIN'].includes(data.role)) {
        throw new AppError('Invalid role', 400);
      }
      if (data.role !== 'SUPERADMIN') {
        const superAdminCount = await prisma.user.count({
          where: { role: 'SUPERADMIN' },
        });
        if (superAdminCount <= 1) {
          throw new AppError('Cannot demote the last SUPERADMIN', 403);
        }
      }
    }

    // If a picture URL is provided, save it to 'userimg' (user-uploaded) field
    // and clear the Google 'picture' field to avoid duplicates
    const prismaData: Record<string, unknown> = { ...data };
    if (data.picture) {
      prismaData.userimg = data.picture;
      delete prismaData.picture;
    }
    if (data.department !== undefined) {
      prismaData.department =
        data.department.trim() === ''
          ? null
          : normaliseDepartment(data.department);
    }

    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: prismaData,
      select: {
        id: true,
        name: true,
        email: true,
        bio: true,
        department: true,
        picture: true,
        userimg: true,
        linkedin: true,
        github: true,
        instagram: true,
        facebook: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Return unified picture field
    const unifiedUser = {
      ...updatedUser,
      picture: updatedUser.userimg || updatedUser.picture || '',
    };

    res.status(200).json({
      status: 'success',
      data: { user: unifiedUser },
    });
  } catch (error) {
    next(error);
  }
};

/* =======================
   DELETE ACCOUNT
======================= */
export const deleteAccount = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    // Never allow the last SUPERADMIN to delete their own account.
    if (req.user.role === 'SUPERADMIN') {
      const superAdminCount = await prisma.user.count({
        where: { role: 'SUPERADMIN' },
      });
      if (superAdminCount <= 1) {
        throw new AppError(
          'You cannot delete the last SUPERADMIN account',
          400
        );
      }
    }

    // Remove sessions before deleting the account.
    await prisma.refreshToken.deleteMany({ where: { userId: req.user.id } });
    await prisma.user.delete({
      where: { id: req.user.id },
    });
    clearRefreshCookie(res);

    res.status(200).json({
      status: 'success',
      message: 'Account deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

/* =======================
   ADMIN: GET ALL USERS
======================= */
export const getAllUsers = async (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        picture: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.status(200).json({
      status: 'success',
      results: users.length,
      users,
    });
  } catch (error) {
    next(error);
  }
};
