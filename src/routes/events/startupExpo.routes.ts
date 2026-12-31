import { Router } from 'express';
import {
  createStartupExpoApplication,
  getStartupExpoApplications,
  checkStartupExpoApplication,
  getSingleStartupExpoApplication,
} from '../../controllers/events/StartupExpo';
import { validate } from '../../middlewares/events/validate';
import { emailPayloadSchema } from '../../validators/common.validator';
import { verifyToken } from '../../middlewares/verifyToken';
import { requireRole } from '../../middlewares/requireRole';
import { Role } from '@prisma/client';
import { startupExpoSchema } from '../../validators/events/startupExpo.validator';

const router = Router();

/**
 * @openapi
 * /api/events/startupexpo/register:
 *   post:
 *     tags: [Events]
 *     summary: Register a startup for the Startup Expo
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               [teamName, teamLeaderName, teamLeaderEmail, teamLeaderPhone, businessDescription, collegeType]
 *             properties:
 *               teamName: { type: string }
 *               teamLeaderName: { type: string }
 *               teamLeaderEmail: { type: string, format: email }
 *               teamLeaderPhone: { type: string, minLength: 10, maxLength: 10 }
 *               teamLeaderScholarId: { type: string, description: Required for NIT Silchar }
 *               businessDescription: { type: string, minLength: 10 }
 *               driveLink: { type: string, format: uri }
 *               collegeType: { type: string, enum: [nit_silchar, other] }
 *               collegeName: { type: string, description: Required when collegeType is other }
 *               department: { type: string }
 *               year: { type: string }
 *               teamMembers:
 *                 type: array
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
  validate(startupExpoSchema),
  createStartupExpoApplication
);

/**
 * @openapi
 * /api/events/startupexpo/all:
 *   get:
 *     tags: [Events]
 *     summary: List all Startup Expo applications
 *     responses:
 *       200: { description: All applications }
 */
router.get(
  '/all',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  getStartupExpoApplications
);
/**
 * @openapi
 * /api/events/startupexpo/check:
 *   post:
 *     tags: [Events]
 *     summary: Check if this email already registered for the Startup Expo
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
  checkStartupExpoApplication
);
/**
 * @openapi
 * /api/events/startupexpo/single:
 *   post:
 *     tags: [Events]
 *     summary: Read the startup of one leader email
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
  getSingleStartupExpoApplication
);

export default router;
