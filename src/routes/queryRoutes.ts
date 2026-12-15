import { Router } from 'express';
import {
  sendQuery,
  getQueries,
  getUnreadCount,
  getQueryById,
  markRead,
  markUnread,
  deleteQuery,
} from '../controllers/queryController';
import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';
import { publicLimiter } from '../middlewares/rateLimiter';
import { Role } from '@prisma/client';

const router = Router();

// Public
/**
 * @openapi
 * /api/query/send:
 *   post:
 *     tags: [Query]
 *     summary: Send a contact message
 *     description: Saves the message and mails the user and the admin inbox.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, message]
 *             properties:
 *               name: { type: string }
 *               email: { type: string, format: email }
 *               message: { type: string }
 *     responses:
 *       201: { description: Query saved }
 *       400: { description: Invalid body }
 */
router.post('/send', publicLimiter, sendQuery);

// Admin-only
/**
 * @openapi
 * /api/query:
 *   get:
 *     tags: [Query]
 *     summary: List all contact messages (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Queries, newest first }
 *       403: { description: Wrong role }
 */
router.get(
  '/',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getQueries
);

/**
 * @openapi
 * /api/query/unread-count:
 *   get:
 *     tags: [Query]
 *     summary: Count unread contact messages (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "{ count: number }" }
 *       403: { description: Wrong role }
 */
router.get(
  '/unread-count',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getUnreadCount
);

/**
 * @openapi
 * /api/query/{id}:
 *   get:
 *     tags: [Query]
 *     summary: Read one contact message (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: The query }
 *       404: { description: Query not found }
 */
router.get(
  '/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getQueryById
);

/**
 * @openapi
 * /api/query/{id}/read:
 *   patch:
 *     tags: [Query]
 *     summary: Mark a message as read (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Updated query }
 */
router.patch(
  '/:id/read',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  markRead
);

/**
 * @openapi
 * /api/query/{id}/unread:
 *   patch:
 *     tags: [Query]
 *     summary: Mark a message as unread (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Updated query }
 */
router.patch(
  '/:id/unread',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  markUnread
);

/**
 * @openapi
 * /api/query/{id}:
 *   delete:
 *     tags: [Query]
 *     summary: Delete a contact message (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Query deleted }
 */
router.delete(
  '/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  deleteQuery
);

export default router;
