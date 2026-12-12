import { Router } from 'express';
import { getUsers, updateUserRole } from '../controllers/adminController';
import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';

import { Role } from '@prisma/client';

const router = Router();

/**
 * @openapi
 * /api/admin/users:
 *   get:
 *     tags: [Admin]
 *     summary: List all users (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Count and list of users }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 */
router.get(
  '/users',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getUsers
);

/**
 * @openapi
 * /api/admin/make-admin/{userId}:
 *   put:
 *     tags: [Admin]
 *     summary: Give a user the ADMIN role (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Role changed to ADMIN }
 *       400: { description: User already has this role }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 *       404: { description: User not found }
 */
router.put(
  '/make-admin/:userId',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  (req, res) => updateUserRole(req, res, Role.ADMIN)
);

/**
 * @openapi
 * /api/admin/make-client/{userId}:
 *   put:
 *     tags: [Admin]
 *     summary: Set a user back to CLIENT (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Role changed to CLIENT }
 *       400: { description: User already has this role }
 *       403: { description: Not an ADMIN or SUPERADMIN, or this is the last SUPERADMIN }
 *       404: { description: User not found }
 */
router.put(
  '/make-client/:userId',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  (req, res) => updateUserRole(req, res, Role.CLIENT)
);

export default router;
