import { Router } from 'express';
import { Role } from '@prisma/client';
import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';
import {
  listWebinars,
  createWebinar,
  updateWebinar,
  closeWebinar,
  deleteWebinar,
} from '../controllers/webinarController';

const router = Router();

/**
 * @openapi
 * /api/webinars:
 *   get:
 *     tags: [Webinars]
 *     summary: List all webinars (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: List of webinars }
 *       403: { description: Wrong role }
 */
router.get(
  '/',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  listWebinars
);

/**
 * @openapi
 * /api/webinars:
 *   post:
 *     tags: [Webinars]
 *     summary: Create a webinar (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Webinar created }
 *       400: { description: Invalid data }
 *       403: { description: Wrong role }
 */
router.post(
  '/',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  createWebinar
);

/**
 * @openapi
 * /api/webinars/{id}:
 *   put:
 *     tags: [Webinars]
 *     summary: Update a webinar (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Webinar updated }
 *       400: { description: Invalid data }
 *       404: { description: Webinar not found }
 */
router.put(
  '/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  updateWebinar
);

/**
 * @openapi
 * /api/webinars/{id}/close:
 *   patch:
 *     tags: [Webinars]
 *     summary: Close registration for a webinar (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Registration closed }
 *       404: { description: Webinar not found }
 */
router.patch(
  '/:id/close',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  closeWebinar
);

/**
 * @openapi
 * /api/webinars/{id}:
 *   delete:
 *     tags: [Webinars]
 *     summary: Delete a webinar (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Webinar deleted }
 *       404: { description: Webinar not found }
 */
router.delete(
  '/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  deleteWebinar
);

export default router;
