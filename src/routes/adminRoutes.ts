import { Router } from 'express';
import {
  getUsers,
  updateUserRole,
  updateUserDepartment,
} from '../controllers/adminController';
import {
  getAnalytics,
  exportAnalytics,
} from '../controllers/adminAnalyticsController';
import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';
import { writeLimiter } from '../middlewares/rateLimiter';

import { Role } from '@prisma/client';

const router = Router();

/**
 * @openapi
 * /api/admin/users:
 *   get:
 *     tags: [Admin]
 *     summary: List all users (SUPERADMIN only)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Count and list of users }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not a SUPERADMIN }
 */
router.get('/users', verifyToken, requireRole(Role.SUPERADMIN), getUsers);

/**
 * @openapi
 * /api/admin/make-admin/{userId}:
 *   put:
 *     tags: [Admin]
 *     summary: Give a user the ADMIN role (SUPERADMIN only)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Role changed to ADMIN }
 *       400: { description: User already has this role }
 *       403: { description: Not a SUPERADMIN }
 *       404: { description: User not found }
 */
router.put(
  '/make-admin/:userId',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  writeLimiter,
  (req, res) => updateUserRole(req, res, Role.ADMIN)
);

/**
 * @openapi
 * /api/admin/make-client/{userId}:
 *   put:
 *     tags: [Admin]
 *     summary: Set a user back to CLIENT (SUPERADMIN only)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Role changed to CLIENT }
 *       400: { description: User already has this role }
 *       403: { description: Not a SUPERADMIN, or this is the last SUPERADMIN }
 *       404: { description: User not found }
 */
router.put(
  '/make-client/:userId',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  writeLimiter,
  (req, res) => updateUserRole(req, res, Role.CLIENT)
);

router.patch(
  '/users/:userId/department',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  writeLimiter,
  updateUserDepartment
);

router.get(
  '/analytics',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  getAnalytics
);

router.get(
  '/analytics/export',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  exportAnalytics
);

export default router;
