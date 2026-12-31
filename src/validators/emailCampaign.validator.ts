import { z } from 'zod';
import { isDepartment } from '../services/departments';
import { AUDIENCE_SOURCES, EVENT_KEYS } from '../services/audienceService';

const stringList = z.array(z.string().trim().max(200)).max(100).optional();

const ROLE_VALUES = ['CLIENT', 'ADMIN', 'SUPERADMIN'] as const;

const sourceList = z
  .array(
    z
      .string()
      .trim()
      .refine(
        (value): value is (typeof AUDIENCE_SOURCES)[number] =>
          (AUDIENCE_SOURCES as readonly string[]).includes(value),
        'Source must be from the list'
      )
  )
  .max(100)
  .optional();

const roleList = z
  .array(
    z
      .string()
      .trim()
      .refine(
        (value): value is (typeof ROLE_VALUES)[number] =>
          (ROLE_VALUES as readonly string[]).includes(value),
        'Role must be CLIENT, ADMIN or SUPERADMIN'
      )
  )
  .max(100)
  .optional();

const eventField = z
  .string()
  .trim()
  .refine(
    (value): value is (typeof EVENT_KEYS)[number] =>
      (EVENT_KEYS as readonly string[]).includes(value),
    'Event must be from the list'
  )
  .optional();

const departmentList = z
  .array(
    z
      .string()
      .trim()
      .toUpperCase()
      .refine(value => isDepartment(value), {
        message: 'Department must be from the list',
      })
  )
  .max(100)
  .optional();

/**
 * Body for POST /api/admin/email/preview.
 * Only the known segment keys are allowed. Unknown keys give a 400 error.
 */
export const audienceSegmentSchema = z.strictObject({
  sources: sourceList,
  roles: roleList,
  emailDomains: stringList,
  recruitmentType: z.string().trim().max(50).optional(),
  recruitmentStatus: z.string().trim().max(50).optional(),
  techDomain: z.string().trim().max(50).optional(),
  teams: stringList,
  departments: departmentList,
  event: eventField,
  search: z.string().trim().max(200).optional(),
});

export type AudienceSegmentInput = z.infer<typeof audienceSegmentSchema>;

const subjectField = z
  .string()
  .trim()
  .min(3, 'Subject must be at least 3 characters')
  .max(150, 'Subject is too long');

const htmlField = z
  .string()
  .trim()
  .min(10, 'Email body must be at least 10 characters')
  .max(200000, 'Email body is too long');

/** Body for POST /api/admin/email/test. */
export const testEmailSchema = z.strictObject({
  subject: subjectField,
  html: htmlField,
  segment: audienceSegmentSchema.optional(),
});

/** Body for POST /api/admin/email/send. */
export const sendCampaignSchema = z.strictObject({
  subject: subjectField,
  html: htmlField,
  segment: audienceSegmentSchema.optional(),
});
