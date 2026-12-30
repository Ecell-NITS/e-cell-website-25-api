import { Router } from 'express';
import { Role } from '@prisma/client';
import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';
import { writeLimiter } from '../middlewares/rateLimiter';
import {
  listBlogs,
  createBlog,
  updateBlog,
  publishBlog,
  deleteBlog,
} from '../controllers/adminBlogController';

const router = Router();

/**
 * @openapi
 * /api/admin/blogs:
 *   get:
 *     tags: [Blog]
 *     summary: List all blogs (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: List of blogs }
 *       403: { description: Wrong role }
 */
router.get('/', verifyToken, requireRole(Role.SUPERADMIN), listBlogs);

/**
 * @openapi
 * /api/admin/blogs:
 *   post:
 *     tags: [Blog]
 *     summary: Create a blog (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Blog created }
 *       400: { description: Invalid data }
 *       403: { description: Wrong role }
 */
router.post(
  '/',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  writeLimiter,
  createBlog
);

/**
 * @openapi
 * /api/admin/blogs/{id}:
 *   put:
 *     tags: [Blog]
 *     summary: Update a blog (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Blog updated }
 *       400: { description: Invalid data }
 *       404: { description: Blog not found }
 */
router.put(
  '/:id',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  writeLimiter,
  updateBlog
);

/**
 * @openapi
 * /api/admin/blogs/{id}/publish:
 *   patch:
 *     tags: [Blog]
 *     summary: Approve and publish a blog (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Blog published }
 *       404: { description: Blog not found }
 */
router.patch(
  '/:id/publish',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  writeLimiter,
  publishBlog
);

/**
 * @openapi
 * /api/admin/blogs/{id}:
 *   delete:
 *     tags: [Blog]
 *     summary: Delete a blog (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Blog deleted }
 *       404: { description: Blog not found }
 */
router.delete(
  '/:id',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  writeLimiter,
  deleteBlog
);

export default router;
