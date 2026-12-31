import { Router } from 'express';
import { Role } from '@prisma/client';
import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';
import { writeLimiter } from '../middlewares/rateLimiter';
import {
  getTeams,
  listTeamMembers,
  exportTeamMembers,
  addTeamMember,
  updateTeamMember,
  deleteTeamMember,
} from '../controllers/adminTeamController';

const router = Router();

router.get(
  '/teams',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getTeams
);

router.get(
  '/team/export',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  exportTeamMembers
);

router.get(
  '/team',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  listTeamMembers
);

router.post(
  '/team',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  writeLimiter,
  addTeamMember
);

router.patch(
  '/team/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  writeLimiter,
  updateTeamMember
);

router.delete(
  '/team/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  writeLimiter,
  deleteTeamMember
);

export default router;
