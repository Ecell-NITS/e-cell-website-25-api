import { Router } from 'express';
import {
  subscribe,
  getSubscribers,
  checkEmail,
  unsubscribe,
} from '../controllers/newsletterController';
import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';
import { publicLimiter } from '../middlewares/rateLimiter';
import { Role } from '@prisma/client';

const router = Router();

// Public
/**
 * @openapi
 * /api/newsletter/subscribe:
 *   post:
 *     tags: [Newsletter]
 *     summary: Add an email to the newsletter list
 *     description: Also sends a welcome mail. A mail failure does not fail the request.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       201: { description: Subscribed }
 *       400: { description: Invalid email }
 *       409: { description: Email is already subscribed }
 */
router.post('/subscribe', publicLimiter, subscribe);
/**
 * @openapi
 * /api/newsletter/check-email:
 *   post:
 *     tags: [Newsletter]
 *     summary: Check if an email is subscribed
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: Returns `subscribed` true or false }
 *       400: { description: Invalid email }
 */
router.post('/check-email', publicLimiter, checkEmail);

// Admin-only
/**
 * @openapi
 * /api/newsletter:
 *   get:
 *     tags: [Newsletter]
 *     summary: List all subscribers (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Subscribers, newest first }
 *       403: { description: Wrong role }
 */
router.get(
  '/',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getSubscribers
);

/**
 * @openapi
 * /api/newsletter/unsubscribe:
 *   post:
 *     tags: [Newsletter]
 *     summary: Remove an email from the list (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: Unsubscribed }
 *       400: { description: Invalid email }
 *       500: { description: Email not found or already removed }
 */
router.post(
  '/unsubscribe',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  unsubscribe
);

export default router;
