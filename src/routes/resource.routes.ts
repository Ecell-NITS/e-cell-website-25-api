import { Router } from 'express';
import {
  createResource,
  getResources,
  getResourceById,
  updateResource,
  updateResourceStatus,
  updateResourceFeatured,
  deleteResource,
  getPublicResources,
  getPublicResourceById,
  scheduleResource,
  cancelResourceSchedule,
  getDeletedResources,
  restoreResource,
} from '../controllers/resource.controller';

import {
  publicResourceLimiter,
  adminResourceLimiter,
  adminResourceWriteLimiter,
} from '../middlewares/resourceRateLimit';

import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';
import { Role } from '@prisma/client';

const router = Router();

// Public routes
router.get('/public', publicResourceLimiter, getPublicResources);
router.get('/public/:id', publicResourceLimiter, getPublicResourceById);

// Protected read routes
router.get(
  '/',
  adminResourceLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  getResources
);

router.get(
  '/trash',
  adminResourceLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  getDeletedResources
);

router.get(
  '/:id',
  adminResourceLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  getResourceById
);

// Protected write routes
router.post(
  '/create',
  adminResourceLimiter,
  adminResourceWriteLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  createResource
);

router.patch(
  '/:id',
  adminResourceLimiter,
  adminResourceWriteLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  updateResource
);

router.patch(
  '/:id/status',
  adminResourceLimiter,
  adminResourceWriteLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  updateResourceStatus
);

router.patch(
  '/:id/featured',
  adminResourceLimiter,
  adminResourceWriteLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  updateResourceFeatured
);

router.delete(
  '/:id',
  adminResourceLimiter,
  adminResourceWriteLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  deleteResource
);

router.patch(
  '/:id/schedule',
  adminResourceLimiter,
  adminResourceWriteLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  scheduleResource
);

router.patch(
  '/:id/schedule/cancel',
  adminResourceLimiter,
  adminResourceWriteLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  cancelResourceSchedule
);

router.patch(
  '/:id/restore',
  adminResourceLimiter,
  adminResourceWriteLimiter,
  verifyToken,
  requireRole(Role.SUPERADMIN),
  restoreResource
);

export default router;
