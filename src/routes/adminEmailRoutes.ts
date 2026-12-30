import { Router } from 'express';
import { Role } from '@prisma/client';
import {
  cancelEmailCampaign,
  getAudiences,
  getEmailCampaign,
  listEmailCampaigns,
  previewAudience,
  retryEmailCampaign,
  sendCampaign,
  sendTest,
} from '../controllers/adminEmailController';
import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';
import { emailLimiter } from '../middlewares/rateLimiter';

const router = Router();

/**
 * @openapi
 * /api/admin/email/audiences:
 *   get:
 *     tags: [Admin Email]
 *     summary: Audience counts by source, role, domain and department (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Audience counts }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 */
router.get(
  '/audiences',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  getAudiences
);

/**
 * @openapi
 * /api/admin/email/preview:
 *   post:
 *     tags: [Admin Email]
 *     summary: Preview audience count, sample and skipped emails (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               sources: { type: array, items: { type: string } }
 *               roles: { type: array, items: { type: string } }
 *               emailDomains: { type: array, items: { type: string } }
 *               recruitmentType: { type: string }
 *               recruitmentStatus: { type: string }
 *               techDomain: { type: string }
 *               teams: { type: array, items: { type: string } }
 *               departments: { type: array, items: { type: string } }
 *               event: { type: string }
 *               search: { type: string }
 *     responses:
 *       200: { description: Count, first 10 recipients and skipped emails }
 *       400: { description: Invalid segment }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 */
router.post(
  '/preview',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  previewAudience
);

/**
 * @openapi
 * /api/admin/email/test:
 *   post:
 *     tags: [Admin Email]
 *     summary: Send one test copy to the logged-in admin (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [subject, html]
 *             properties:
 *               subject: { type: string }
 *               html: { type: string }
 *               segment: { type: object }
 *     responses:
 *       200: { description: Test email sent }
 *       400: { description: Invalid subject, body or segment }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 */
router.post(
  '/test',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  emailLimiter,
  sendTest
);

/**
 * @openapi
 * /api/admin/email/send:
 *   post:
 *     tags: [Admin Email]
 *     summary: Create a campaign and start sending in batches (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [subject, html]
 *             properties:
 *               subject: { type: string }
 *               html: { type: string }
 *               segment: { type: object }
 *     responses:
 *       202: { description: Campaign started }
 *       400: { description: Invalid input or no recipients }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 *       409: { description: Another campaign is already sending }
 */
router.post(
  '/send',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  emailLimiter,
  sendCampaign
);

/**
 * @openapi
 * /api/admin/email/campaigns:
 *   get:
 *     tags: [Admin Email]
 *     summary: List campaigns with progress (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Campaign list, newest first }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 */
router.get(
  '/campaigns',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  listEmailCampaigns
);

/**
 * @openapi
 * /api/admin/email/campaigns/{id}:
 *   get:
 *     tags: [Admin Email]
 *     summary: Campaign detail, log counts and failed list (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Campaign detail }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 *       404: { description: Campaign not found }
 */
router.get(
  '/campaigns/:id',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  getEmailCampaign
);

/**
 * @openapi
 * /api/admin/email/campaigns/{id}/retry:
 *   post:
 *     tags: [Admin Email]
 *     summary: Retry failed addresses of a campaign (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       202: { description: Retry started }
 *       400: { description: Not SENT/FAILED or no failed emails }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 *       404: { description: Campaign not found }
 *       409: { description: Another campaign is sending }
 */
router.post(
  '/campaigns/:id/retry',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  emailLimiter,
  retryEmailCampaign
);

/**
 * @openapi
 * /api/admin/email/campaigns/{id}/cancel:
 *   post:
 *     tags: [Admin Email]
 *     summary: Cancel a sending campaign (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Campaign cancelled }
 *       400: { description: Campaign is not sending }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 *       404: { description: Campaign not found }
 */
router.post(
  '/campaigns/:id/cancel',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  emailLimiter,
  cancelEmailCampaign
);

export default router;
