import { Router } from 'express';
import {
  getUsers,
  makeTeamLead,
  updateUserDepartment,
  updateUserRole,
} from '../controllers/adminController';
import {
  getAnalytics,
  exportAnalytics,
} from '../controllers/adminAnalyticsController';
import {
  addTeamMember,
  deleteTeamMember,
  exportTeamMembers,
  getTeams,
  listTeamMembers,
  updateTeamMember,
} from '../controllers/adminTeamController';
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
 * /api/admin/users/{userId}/department:
 *   patch:
 *     tags: [Admin]
 *     summary: Save a user's department (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               department: { type: string, description: Empty text clears the value }
 *     responses:
 *       200: { description: User department updated }
 *       400: { description: User ID missing or department is not text }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 *       404: { description: User not found }
 */
router.patch(
  '/users/:userId/department',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  updateUserDepartment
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

/**
 * @openapi
 * /api/admin/make-team-lead/{userId}:
 *   put:
 *     tags: [Admin]
 *     summary: Make a user the lead of one team (SUPERADMIN only)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [teamId]
 *             properties:
 *               teamId: { type: string }
 *     responses:
 *       200: { description: User is now team lead for the team }
 *       400: { description: teamId missing, admin user, or already lead of this team }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not a SUPERADMIN, or target is a SUPERADMIN }
 *       404: { description: User or team not found }
 */
router.put(
  '/make-team-lead/:userId',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  makeTeamLead
);

/**
 * @openapi
 * /api/admin/teams:
 *   get:
 *     tags: [Admin]
 *     summary: List teams (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Count and list of teams }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 */
router.get(
  '/teams',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getTeams
);

/**
 * @openapi
 * /api/admin/team/export:
 *   get:
 *     tags: [Admin Team]
 *     summary: Export team members as CSV (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: teamId
 *         in: query
 *         schema: { type: string }
 *       - name: active
 *         in: query
 *         schema: { type: string, enum: [true, false, all] }
 *     responses:
 *       200: { description: CSV file }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 */
router.get(
  '/team/export',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  exportTeamMembers
);

/**
 * @openapi
 * /api/admin/team:
 *   get:
 *     tags: [Admin Team]
 *     summary: List team members (TEAM_LEADER gets own team only)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: teamId
 *         in: query
 *         schema: { type: string }
 *       - name: search
 *         in: query
 *         schema: { type: string }
 *       - name: active
 *         in: query
 *         schema: { type: string, enum: [true, false, all] }
 *     responses:
 *       200: { description: Team, count and member list (all teams if admin sends no teamId) }
 *       401: { description: Missing or invalid token }
 *       403: { description: Lead asked for another team, or no team assigned }
 *       404: { description: Team not found }
 */
router.get(
  '/team',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN, Role.TEAM_LEADER),
  listTeamMembers
);

/**
 * @openapi
 * /api/admin/team:
 *   post:
 *     tags: [Admin Team]
 *     summary: Add a team member (TEAM_LEADER adds to own team only)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Existing member updated (same email and team) }
 *       201: { description: Member added. emailSent tells if the welcome email went out; warning is set if it failed }
 *       400: { description: Invalid field, or teamId missing for admins }
 *       401: { description: Missing or invalid token }
 *       403: { description: Lead asked for another team, or no team assigned }
 */
router.post(
  '/team',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN, Role.TEAM_LEADER),
  addTeamMember
);

/**
 * @openapi
 * /api/admin/team/{id}:
 *   patch:
 *     tags: [Admin Team]
 *     summary: Edit a team member (TEAM_LEADER own team only)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Member updated }
 *       400: { description: Invalid field or no fields to update }
 *       401: { description: Missing or invalid token }
 *       403: { description: Lead asked for another team, or no team assigned }
 *       404: { description: Member not found }
 *       409: { description: Another member in this team uses this email }
 */
router.patch(
  '/team/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN, Role.TEAM_LEADER),
  updateTeamMember
);

/**
 * @openapi
 * /api/admin/team/{id}:
 *   delete:
 *     tags: [Admin Team]
 *     summary: Soft delete a team member (ADMIN or SUPERADMIN only)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Member set to inactive (row kept) }
 *       400: { description: Member is already inactive }
 *       401: { description: Missing or invalid token }
 *       403: { description: Not an ADMIN or SUPERADMIN }
 *       404: { description: Member not found }
 */
router.delete(
  '/team/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  deleteTeamMember
);

/**
 * @openapi
 * /api/admin/analytics:
 *   get:
 *     tags: [Admin]
 *     summary: Analytics for the admin dashboard (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: range
 *         in: query
 *         schema: { type: string, enum: [7d, 30d, 90d] }
 *     responses:
 *       200: { description: Analytics JSON }
 */
router.get(
  '/analytics',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getAnalytics
);

/**
 * @openapi
 * /api/admin/analytics/export:
 *   get:
 *     tags: [Admin]
 *     summary: Export users, applications or team members as CSV
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: type
 *         in: query
 *         schema: { type: string, enum: [users, applications, team] }
 *     responses:
 *       200: { description: CSV file }
 */
router.get(
  '/analytics/export',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  exportAnalytics
);

export default router;
