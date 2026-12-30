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
import { verifyToken } from '../middlewares/verifyToken';
import { requireRole } from '../middlewares/requireRole';
import { Role } from '@prisma/client';

const router = Router();

//Public Router: No Authorisation Headers Required
router.get('/public', getPublicResources);
router.get('/public/:id', getPublicResourceById);

//Protected Routes
router.post(
  '/create',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  createResource
);

router.get(
  '/',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getResources
);

router.get(
  '/trash',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getDeletedResources
);

router.get(
  '/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  getResourceById
);

router.patch(
  '/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  updateResource
);

router.patch(
  '/:id/status',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  updateResourceStatus
);

router.patch(
  '/:id/featured',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  updateResourceFeatured
);

router.delete(
  '/:id',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  deleteResource
);

router.patch(
  '/:id/schedule',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  scheduleResource
);

router.patch(
  '/:id/schedule/cancel',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  cancelResourceSchedule
);

router.patch(
  '/:id/restore',
  verifyToken,
  requireRole(Role.ADMIN, Role.SUPERADMIN),
  restoreResource
);

export default router;
