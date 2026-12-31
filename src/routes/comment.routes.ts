import { Router } from 'express';
import {
  getApiComments,
  createApiComment,
} from '../controllers/comment.controller';
import { verifyToken } from '../middlewares/verifyToken';
import { writeLimiter } from '../middlewares/rateLimiter';

const commentRoutes = Router();

/**
 * @openapi
 * /api/comment/apiComment/{postId}:
 *   get:
 *     tags: [Comment]
 *     summary: List the comments of a blog post
 *     parameters:
 *       - name: postId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Comments, newest first }
 *       400: { description: postId is missing }
 */
commentRoutes.get('/apiComment/:postId', getApiComments);

/**
 * @openapi
 * /api/comment/apicomment/{Id}:
 *   post:
 *     tags: [Comment]
 *     summary: Add a comment to a blog post
 *     parameters:
 *       - name: Id
 *         in: path
 *         required: true
 *         description: The blog post id
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [commentAuthor, commentPic, text, userId]
 *             properties:
 *               commentAuthor: { type: string }
 *               commentPic: { type: string, format: uri }
 *               text: { type: string }
 *               userId: { type: string }
 *     responses:
 *       201: { description: Comment created }
 *       400: { description: Invalid body }
 */
commentRoutes.post(
  '/apicomment/:Id',
  verifyToken,
  writeLimiter,
  createApiComment
);

export default commentRoutes;
