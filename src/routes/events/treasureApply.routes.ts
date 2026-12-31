import { Router } from 'express';
import {
  createTreasureHuntApplication,
  getTreasureHuntApplications,
  checkTreasureHuntApplication,
  getSingleTreasureHuntApplication,
} from '../../controllers/events/treasureApply';
import { validate } from '../../middlewares/events/validate';
import { emailPayloadSchema } from '../../validators/common.validator';
import { verifyToken } from '../../middlewares/verifyToken';
import { requireRole } from '../../middlewares/requireRole';
import { Role } from '@prisma/client';
import { treasureHuntSchema } from '../../validators/events/treasureApply.validator';

const router = Router();

/**
 * @openapi
 * /api/events/treasurehunt/register:
 *   post:
 *     tags: [Events]
 *     summary: Register a team for the Treasure Hunt
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               [teamName, teamLeaderName, teamLeaderEmail, teamLeaderPhone, teamViceCaptainName, teamViceCaptainPhone, collegeType, teamMembers]
 *             properties:
 *               teamName: { type: string }
 *               teamLeaderName: { type: string }
 *               teamLeaderEmail: { type: string, format: email }
 *               teamLeaderPhone: { type: string, minLength: 10, maxLength: 10 }
 *               teamLeaderScholarId: { type: string, description: Required for NIT Silchar }
 *               teamViceCaptainName: { type: string }
 *               teamViceCaptainPhone: { type: string, minLength: 10, maxLength: 10 }
 *               teamViceCaptainScholarId: { type: string, description: Required for NIT Silchar }
 *               collegeType: { type: string, enum: [nit_silchar, other] }
 *               collegeName: { type: string, description: Required when collegeType is other }
 *               department: { type: string }
 *               year: { type: string }
 *               teamMembers:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 3
 *                 items:
 *                   type: object
 *                   required: [name]
 *                   properties:
 *                     name: { type: string }
 *                     scholarId: { type: string }
 *     responses:
 *       201: { description: Team registered }
 *       400: { description: Invalid body, or the team is already registered }
 */
router.post(
  '/register',
  validate(treasureHuntSchema),
  createTreasureHuntApplication
);

/**
 * @openapi
 * /api/events/treasurehunt/all:
 *   get:
 *     tags: [Events]
 *     summary: List all Treasure Hunt applications
 *     responses:
 *       200: { description: All applications }
 */
router.get(
  '/all',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  getTreasureHuntApplications
);
/**
 * @openapi
 * /api/events/treasurehunt/check:
 *   post:
 *     tags: [Events]
 *     summary: Check if this email already registered for the Treasure Hunt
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
  checkTreasureHuntApplication
);
/**
 * @openapi
 * /api/events/treasurehunt/single:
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
  getSingleTreasureHuntApplication
);

export default router;
