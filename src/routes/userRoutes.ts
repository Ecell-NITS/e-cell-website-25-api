import { Router } from 'express';
import { getDashboard } from '../controllers/userController';
import { verifyToken } from '../middlewares/verifyToken';

const router = Router();

/**
 * @openapi
 * /api/user/dashboard:
 *   get:
 *     tags: [Admin]
 *     summary: Read the dashboard data of the logged-in user
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Name, email, bio, picture, social links and role }
 *       401: { description: Missing or invalid token }
 *       404: { description: User not found }
 */
router.get('/dashboard', verifyToken, getDashboard);

export default router;
