import { Router } from 'express';
import {
  createAdovationApplication,
  getAdovationApplications,
  getSingleAdovationApplication,
  checkAdovationApplication,
} from '../../controllers/events/Adovation';
import { validate } from '../../middlewares/events/validate';
import { emailPayloadSchema } from '../../validators/common.validator';
import { verifyToken } from '../../middlewares/verifyToken';
import { requireRole } from '../../middlewares/requireRole';
import { Role } from '@prisma/client';
import { adovationSchema } from '../../validators/events/advocation.validator';

const router = Router();

/**
 * @openapi
 * /api/events/adovation/register:
 *   post:
 *     tags: [Events]
 *     summary: Register a team for Adovation
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               [teamName, teamLeaderName, teamLeaderEmail, teamLeaderPhone, collegeType, teamMembers]
 *             properties:
 *               teamName: { type: string, minLength: 2 }
 *               teamLeaderName: { type: string, minLength: 2 }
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
 *                 maxItems: 5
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
router.post('/register', validate(adovationSchema), createAdovationApplication);

/**
 * @openapi
 * /api/events/adovation/all:
 *   get:
 *     tags: [Events]
 *     summary: List all Adovation applications
 *     responses:
 *       200: { description: All applications }
 */
router.get(
  '/all',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  getAdovationApplications
);
/**
 * @openapi
 * /api/events/adovation/check:
 *   post:
 *     tags: [Events]
 *     summary: Check if this email already registered for Adovation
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
  checkAdovationApplication
);
/**
 * @openapi
 * /api/events/adovation/single:
 *   post:
 *     tags: [Events]
 *     summary: Read the Adovation team of one leader email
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
  getSingleAdovationApplication
);

export default router;
