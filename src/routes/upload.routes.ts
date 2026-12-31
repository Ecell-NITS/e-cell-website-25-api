import { Router } from 'express';
import multer from 'multer';
import { uploadImage } from '../controllers/upload.controller';
import { verifyToken } from '../middlewares/verifyToken';
import { uploadLimiter } from '../middlewares/rateLimiter';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 1,
    fields: 5,
    parts: 10,
  },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

/**
 * @openapi
 * /api/upload/image:
 *   post:
 *     tags: [Upload]
 *     summary: Upload one image to Cloudinary
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [image]
 *             properties:
 *               image:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200: { description: Returns the Cloudinary URL }
 *       400: { description: No file, or the file is not an image }
 *       401: { description: Not logged in }
 *       500: { description: Upload failed }
 */
router.post(
  '/image',
  verifyToken,
  uploadLimiter,
  upload.single('image'),
  uploadImage
);

export default router;
