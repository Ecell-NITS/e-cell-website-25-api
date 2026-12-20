import { Router } from 'express';
import { Role } from '@prisma/client';
import {
  createEvent,
  createTemplate,
  deleteEvent,
  deleteEventRegistration,
  deleteTemplate,
  exportEventRegistrations,
  getAdminEventById,
  getAdminEvents,
  getEventRegistrations,
  getTemplates,
  updateEvent,
  updateTemplate,
} from '../../controllers/events/v2/adminEvents.controller';
import {
  getPublicEventBySlug,
  getPublicEvents,
  registerForEvent,
} from '../../controllers/events/v2/publicEvents.controller';
import {
  getMyEventRegistrations,
  getMyTeamRegistration,
  updateMyTeamRegistration,
} from '../../controllers/events/v2/teamEvents.controller';
import { protect, restrictTo } from '../../middlewares/authMiddleware';
import { eventRegistrationLimiter } from '../../middlewares/rateLimiter';
import { validateParsed } from '../../middlewares/events/validate';
import {
  createEventSchema,
  createTemplateSchema,
  registrationRequestSchema,
  teamUpdateRequestSchema,
  updateEventSchema,
  updateTemplateSchema,
} from '../../validators/events/v2.validator';
import { optionalAuth } from '../../middlewares/optionalAuth';

const superAdminOnly = [protect, restrictTo(Role.SUPERADMIN)];

export const eventAdminRoutes = Router();

eventAdminRoutes.use(...superAdminOnly);
eventAdminRoutes.get('/templates', getTemplates);
eventAdminRoutes.post(
  '/templates',
  validateParsed(createTemplateSchema),
  createTemplate
);
eventAdminRoutes.patch(
  '/templates/:id',
  validateParsed(updateTemplateSchema),
  updateTemplate
);
eventAdminRoutes.delete('/templates/:id', deleteTemplate);

eventAdminRoutes.get('/events', getAdminEvents);
eventAdminRoutes.post(
  '/events',
  validateParsed(createEventSchema),
  createEvent
);
eventAdminRoutes.get('/events/:id', getAdminEventById);
eventAdminRoutes.patch(
  '/events/:id',
  validateParsed(updateEventSchema),
  updateEvent
);
eventAdminRoutes.delete('/events/:id', deleteEvent);
eventAdminRoutes.get(
  '/events/:id/registrations/export',
  exportEventRegistrations
);
eventAdminRoutes.get('/events/:id/registrations', getEventRegistrations);
eventAdminRoutes.delete(
  '/events/:id/registrations/:registrationId',
  deleteEventRegistration
);

export const eventPublicRoutes = Router();

eventPublicRoutes.get('/', getPublicEvents);
eventPublicRoutes.get('/:slug', optionalAuth, getPublicEventBySlug);
eventPublicRoutes.post(
  '/:slug/register',
  protect,
  eventRegistrationLimiter,
  validateParsed(registrationRequestSchema),
  registerForEvent
);

export const eventTeamRoutes = Router();

eventTeamRoutes.use(protect);
eventTeamRoutes.get('/me/registrations', getMyEventRegistrations);
eventTeamRoutes.get('/:registrationId', getMyTeamRegistration);
eventTeamRoutes.put(
  '/:registrationId',
  validateParsed(teamUpdateRequestSchema),
  updateMyTeamRegistration
);
