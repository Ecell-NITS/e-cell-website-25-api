import { Router } from 'express';
import {
  createBusinessHackathonApplication,
  getBusinessHackathonApplications,
  checkBusinessHackathonApplication,
  getSingleBusinessHackathonApplication,
} from '../../controllers/events/BusinessApply';

import { validate } from '../../middlewares/events/validate';
import { emailPayloadSchema } from '../../validators/common.validator';
import { verifyToken } from '../../middlewares/verifyToken';
import { requireRole } from '../../middlewares/requireRole';
import { Role } from '@prisma/client';
import { businessHackathonSchema } from '../../validators/events/businessHackathon.validator';

const router = Router();

/**
 * @openapi
 * /api/events/businesshackathon/register:
 *   post:
 *     tags: [Events]
 *     summary: Register a team for the Business Hackathon
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               [teamName, teamLeaderName, teamLeaderEmail, teamLeaderPhone, collegeType, teamMembers]
 *             properties:
 *               teamName: { type: string }
 *               teamLeaderName: { type: string }
 *               teamLeaderEmail: { type: string, format: email }
 *               teamLeaderPhone: { type: string, minLength: 10, maxLength: 10 }
 *               teamLeaderScholarId: { type: string, description: Required for NIT Silchar }
 *               collegeType: { type: string, enum: [nit_silchar, other] }
 *               collegeName: { type: string, description: Required when collegeType is other }
 *               department: { type: string }
 *               year: { type: string }
 *               teamMembers:
 *                 type: array
 *                 minItems: 2
 *                 maxItems: 4
 *                 items:
 *                   type: object
 *                   required: [name, phone]
 *                   properties:
 *                     name: { type: string }
 *                     phone: { type: string, minLength: 10, maxLength: 10 }
 *                     scholarId: { type: string }
 *     responses:
 *       201: { description: Team registered }
 *       400: { description: Invalid body, or the team is already registered }
 */
router.post(
  '/register',
  validate(businessHackathonSchema),
  createBusinessHackathonApplication
);

/**
 * @openapi
 * /api/events/businesshackathon/all:
 *   get:
 *     tags: [Events]
 *     summary: List all Business Hackathon applications
 *     responses:
 *       200: { description: All applications }
 */
router.get(
  '/all',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  getBusinessHackathonApplications
);
/**
 * @openapi
 * /api/events/businesshackathon/check:
 *   post:
 *     tags: [Events]
 *     summary: Check if this email already registered for the Business Hackathon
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
 *       200: { description: Registration state for this email }
 */
router.post(
  '/check',
  verifyToken,
  validate(emailPayloadSchema),
  checkBusinessHackathonApplication
);
/**
 * @openapi
 * /api/events/businesshackathon/single:
 *   post:
 *     tags: [Events]
 *     summary: Read the team of one leader email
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
 *       200: { description: The application, or null }
 */
router.post(
  '/single',
  verifyToken,
  validate(emailPayloadSchema),
  getSingleBusinessHackathonApplication
);

export default router;
