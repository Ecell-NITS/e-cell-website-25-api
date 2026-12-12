import { Router } from 'express';
import { protect, restrictTo } from '../middlewares/authMiddleware';
import { optionalAuth } from '../middlewares/optionalAuth';
import { validate } from '../middlewares/events/validate';
import {
  techDraftSchema,
  techSubmitSchema,
  otherTeamsSchema,
} from '../validators/recruitment.validator';
import {
  getMyApplications,
  saveTechDraft,
  submitTechApplication,
  submitOtherApplication,
  getAllApplications,
  getApplicationById,
} from '../controllers/recruitment.controller';

const router = Router();

// User routes — no auth required
/**
 * @openapi
 * /api/recruitment/my-applications:
 *   get:
 *     tags: [Recruitment]
 *     summary: List the applications that use this email
 *     parameters:
 *       - name: email
 *         in: query
 *         required: false
 *         schema: { type: string, format: email }
 *     responses:
 *       200: { description: Applications, or an empty list when email is missing }
 */
router.get('/my-applications', getMyApplications);
/**
 * @openapi
 * /api/recruitment/apply/tech/save-draft:
 *   post:
 *     tags: [Recruitment]
 *     summary: Save a Tech Team draft (CLOSED)
 *     description: Registration for all Technical domains is closed. This route always answers 403.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, scholarId, whatsappNumber, resumeLink, githubProfileLink]
 *             properties:
 *               name: { type: string }
 *               email: { type: string, format: email }
 *               scholarId: { type: string }
 *               whatsappNumber: { type: string, minLength: 10, maxLength: 10 }
 *               techDomain: { type: string, enum: [WEB, AI, UIUX] }
 *               domainOfPriorProject: { type: string }
 *               resumeLink: { type: string, format: uri }
 *               githubProfileLink: { type: string, format: uri }
 *     responses:
 *       403: { description: Registration is closed }
 *       400: { description: Invalid body }
 */
router.post(
  '/apply/tech/save-draft',
  optionalAuth,
  validate(techDraftSchema),
  saveTechDraft
);
/**
 * @openapi
 * /api/recruitment/apply/tech/submit:
 *   post:
 *     tags: [Recruitment]
 *     summary: Submit a Tech Team application (CLOSED)
 *     description: Registration for all Technical domains is closed. This route always answers 403.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, scholarId, whatsappNumber, resumeLink, githubProfileLink]
 *             properties:
 *               name: { type: string }
 *               email: { type: string, format: email }
 *               scholarId: { type: string }
 *               whatsappNumber: { type: string, minLength: 10, maxLength: 10 }
 *               techDomain: { type: string, enum: [WEB, AI, UIUX] }
 *               domainOfPriorProject: { type: string }
 *               resumeLink: { type: string, format: uri }
 *               githubProfileLink: { type: string, format: uri }
 *               taskPreviewLink: { type: string, format: uri }
 *               taskGithubRepoLink: { type: string, format: uri }
 *               taskSelection: { type: string, enum: [PORTFOLIO, LANDING_PAGE, AUTH_SYSTEM] }
 *     responses:
 *       403: { description: Registration is closed }
 *       400: { description: Invalid body }
 */
router.post(
  '/apply/tech/submit',
  optionalAuth,
  validate(techSubmitSchema),
  submitTechApplication
);
/**
 * @openapi
 * /api/recruitment/apply/other/submit:
 *   post:
 *     tags: [Recruitment]
 *     summary: Submit a non-tech team application (CLOSED)
 *     description: Registration for all Non-Technical teams is closed. This route always answers 403.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               [name, email, scholarId, branch, whatsappNumber, instituteEmail, whyJoinECell, teamSelection]
 *             properties:
 *               name: { type: string }
 *               email: { type: string, format: email }
 *               scholarId: { type: string }
 *               branch: { type: string }
 *               whatsappNumber: { type: string, minLength: 10, maxLength: 10 }
 *               instituteEmail: { type: string, format: email }
 *               whyJoinECell: { type: string, description: 80 words at most }
 *               teamSelection:
 *                 type: array
 *                 minItems: 1
 *                 items:
 *                   type: string
 *                   enum:
 *                     - Marketing Team
 *                     - Design Team
 *                     - Videography Team
 *                     - Publicity Team
 *                     - Content Team
 *                     - Curation X Startup Team
 *                     - Event Management Team
 *                     - Collaboration and Outreach Team
 *               pastContributions: { type: string, description: 250 words at most }
 *               otherClubs: { type: string }
 *     responses:
 *       403: { description: Registration is closed }
 *       400: { description: Invalid body }
 */
router.post(
  '/apply/other/submit',
  optionalAuth,
  validate(otherTeamsSchema),
  submitOtherApplication
);

// Admin routes — require auth + role
/**
 * @openapi
 * /api/recruitment/admin/applications:
 *   get:
 *     tags: [Recruitment]
 *     summary: List all applications (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: status
 *         in: query
 *         required: false
 *         schema: { type: string, enum: [DRAFT, SUBMITTED] }
 *       - name: type
 *         in: query
 *         required: false
 *         schema: { type: string, enum: [TECH, OTHER] }
 *       - name: search
 *         in: query
 *         required: false
 *         description: Text to look for in name, email or scholar id
 *         schema: { type: string }
 *       - name: page
 *         in: query
 *         required: false
 *         schema: { type: integer, default: 1 }
 *       - name: limit
 *         in: query
 *         required: false
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       200: { description: Applications with pagination data }
 *       403: { description: Wrong role }
 */
router.get(
  '/admin/applications',
  protect,
  restrictTo('ADMIN', 'SUPERADMIN'),
  getAllApplications
);
/**
 * @openapi
 * /api/recruitment/admin/applications/{id}:
 *   get:
 *     tags: [Recruitment]
 *     summary: Read one application (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: The application with its user }
 *       403: { description: Wrong role }
 *       404: { description: Application not found }
 */
router.get(
  '/admin/applications/:id',
  protect,
  restrictTo('ADMIN', 'SUPERADMIN'),
  getApplicationById
);

export default router;
