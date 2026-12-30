import { Router } from 'express';
import {
  createBlog,
  myPublishedBlogs,
  publicWrittenBlog,
  tagSpecificBlogList,
  createApiBlog,
  getBlogs,
  getBlogById,
  getBlogBySlug,
  getMyBlogs,
  getAcceptedBlogs,
  publishBlog,
  deleteBlog,
  editBlog,
  toggleLike,
  getDraftBlog,
} from '../controllers/blog.controller';
import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';
import { writeLimiter } from '../middlewares/rateLimiter';
import { Role } from '@prisma/client';

const blogRoutes = Router();

/**
 * @openapi
 * /api/blog/createBlog:
 *   post:
 *     tags: [Blog]
 *     summary: Create a blog (saved as draft until an admin publishes it)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title]
 *             properties:
 *               title: { type: string }
 *               subject: { type: string, minLength: 3 }
 *               text: { type: string, minLength: 10 }
 *               intro: { type: string }
 *               content: { type: string }
 *               tag: { type: string }
 *               writerName: { type: string }
 *               writerEmail: { type: string, format: email }
 *               writerPic: { type: string, format: uri }
 *               topicPic: { type: string, format: uri }
 *               status: { type: string }
 *     responses:
 *       201: { description: Blog created }
 *       400: { description: Invalid body }
 *       401: { description: Not logged in }
 */
blogRoutes.post('/createBlog', verifyToken, writeLimiter, createBlog);
/**
 * @openapi
 * /api/blog/myPublishedBlogs:
 *   get:
 *     tags: [Blog]
 *     summary: List the published blogs written by the caller
 *     responses:
 *       200: { description: Published blogs }
 */
blogRoutes.get('/myPublishedBlogs', myPublishedBlogs);
/**
 * @openapi
 * /api/blog/publicWrittenBlog/{authoruniqueid}:
 *   get:
 *     tags: [Blog]
 *     summary: List the public blogs of one author
 *     parameters:
 *       - name: authoruniqueid
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Blogs of this author }
 *       400: { description: authoruniqueid is missing }
 */
blogRoutes.get('/publicWrittenBlog/:authoruniqueid', publicWrittenBlog);
/**
 * @openapi
 * /api/blog/tagSpecificBlogList/{tagName}:
 *   get:
 *     tags: [Blog]
 *     summary: List the published blogs with one tag
 *     parameters:
 *       - name: tagName
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Blogs with this tag }
 *       400: { description: tagName is missing }
 */
blogRoutes.get('/tagSpecificBlogList/:tagName', tagSpecificBlogList);
/**
 * @openapi
 * /api/blog/apiBlogs:
 *   post:
 *     tags: [Blog]
 *     summary: Create a public blog from an outside tool
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               [blogId, authoruniqueid, title, tag, intro, content, topicpic, writername, writerintro, writerpic, writeremail]
 *             properties:
 *               blogId: { type: string }
 *               authoruniqueid: { type: string }
 *               title: { type: string }
 *               tag: { type: string }
 *               intro: { type: string }
 *               content: { type: string }
 *               topicpic: { type: string, format: uri }
 *               writername: { type: string }
 *               writerintro: { type: string }
 *               writerpic: { type: string, format: uri }
 *               writeremail: { type: string, format: email }
 *     responses:
 *       201: { description: Public blog created }
 *       400: { description: Invalid body }
 */
blogRoutes.post(
  '/apiBlogs',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  writeLimiter,
  createApiBlog
);

/**
 * @openapi
 * /api/blog/getblogs:
 *   get:
 *     tags: [Blog]
 *     summary: List all blogs in the blog table
 *     responses:
 *       200: { description: All blogs }
 */
blogRoutes.get('/getblogs', getBlogs);
/**
 * @openapi
 * /api/blog/getblogs/{blogId}:
 *   get:
 *     tags: [Blog]
 *     summary: Read one blog by id
 *     parameters:
 *       - name: blogId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: The blog }
 *       400: { description: Invalid blog id }
 *       404: { description: Blog not found }
 */
blogRoutes.get('/getblogs/:blogId', getBlogById);
/**
 * @openapi
 * /api/blog/getBySlug/{slug}:
 *   get:
 *     tags: [Blog]
 *     summary: Read one blog by slug
 *     parameters:
 *       - name: slug
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: The blog }
 *       404: { description: Blog not found }
 */
blogRoutes.get('/getBySlug/:slug', getBlogBySlug);
/**
 * @openapi
 * /api/blog/draft/{blogId}:
 *   get:
 *     tags: [Blog]
 *     summary: Read one draft blog
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: blogId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: The draft }
 *       401: { description: Not logged in }
 *       404: { description: Blog not found }
 */
blogRoutes.get('/draft/:blogId', verifyToken, getDraftBlog);
/**
 * @openapi
 * /api/blog/myBlogs:
 *   get:
 *     tags: [Blog]
 *     summary: List the blogs of the logged-in user
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Blogs of the caller }
 *       401: { description: Not logged in }
 */
blogRoutes.get('/myBlogs', verifyToken, getMyBlogs);
/**
 * @openapi
 * /api/blog/acceptedBlogs:
 *   get:
 *     tags: [Blog]
 *     summary: List the blogs that an admin accepted
 *     responses:
 *       200: { description: Accepted blogs }
 */
blogRoutes.get('/acceptedBlogs', getAcceptedBlogs);
/**
 * @openapi
 * /api/blog/publishBlog/{Id}:
 *   post:
 *     tags: [Blog]
 *     summary: Publish a blog (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: Id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Blog approved and published }
 *       403: { description: Wrong role }
 *       404: { description: Blog not found }
 */
blogRoutes.post(
  '/publishBlog/:Id',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  publishBlog
);
/**
 * @openapi
 * /api/blog/deleteBlog/{blogId}:
 *   delete:
 *     tags: [Blog]
 *     summary: Delete a blog (ADMIN or SUPERADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: blogId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Blog deleted }
 *       403: { description: Wrong role }
 *       404: { description: Blog not found }
 */
blogRoutes.delete(
  '/deleteBlog/:blogId',
  verifyToken,
  requireRole(Role.SUPERADMIN),
  deleteBlog
);
/**
 * @openapi
 * /api/blog/editBlog/{blogId}:
 *   put:
 *     tags: [Blog]
 *     summary: Edit a blog
 *     description: Sends the fields to change. The body is passed to Prisma as given.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: blogId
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
 *               title: { type: string }
 *               intro: { type: string }
 *               content: { type: string }
 *               tag: { type: string }
 *               topicPic: { type: string }
 *               timestamp: { type: string }
 *     responses:
 *       200: { description: Updated blog }
 *       400: { description: Invalid blog id }
 */
blogRoutes.put('/editBlog/:blogId', verifyToken, writeLimiter, editBlog);
/**
 * @openapi
 * /api/blog/toggleLike/{blogId}:
 *   post:
 *     tags: [Blog]
 *     summary: Like or unlike a blog
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: blogId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Likes after the change }
 *       401: { description: Not logged in }
 *       404: { description: Blog not found }
 */
blogRoutes.post('/toggleLike/:blogId', verifyToken, writeLimiter, toggleLike);

export default blogRoutes;
