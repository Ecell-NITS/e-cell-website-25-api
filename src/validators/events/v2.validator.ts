import { z } from 'zod';
import {
  isHttpUrl,
  isSafeRegexPattern,
  OBJECT_ID_REGEX,
  SUPPORTED_FIELD_TYPES,
  VISIBILITY_OPERATORS,
} from '../../utils/events/formEngine';

const httpUrlSchema = (label: string) =>
  z
    .string()
    .trim()
    .refine(isHttpUrl, `${label} must be a valid http or https URL`);

const validDateStringSchema = (label: string) =>
  z
    .string()
    .trim()
    .refine(
      val => !Number.isNaN(Date.parse(val)),
      `${label} must be a valid date`
    );

const optionalDateInputSchema = (label: string) =>
  z
    .union([validDateStringSchema(label), z.literal('')])
    .nullable()
    .optional();

const visibilityRuleSchema = z.object({
  dependsOn: z.string().min(1, 'dependsOn key is required'),
  operator: z.enum(VISIBILITY_OPERATORS),
  value: z
    .union([z.string(), z.array(z.string()), z.boolean(), z.number()])
    .optional(),
});

export const formFieldSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, 'Field key is required')
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]*$/,
        'Field key must start with a letter and contain only letters, numbers, or underscores'
      ),
    label: z.string().trim().min(1, 'Field label is required'),
    type: z.enum(SUPPORTED_FIELD_TYPES),
    required: z.boolean().default(true),
    editable: z.boolean().default(true),
    placeholder: z.string().optional(),
    options: z.array(z.string().trim().min(1)).optional(),
    minLength: z.number().int().min(0).optional(),
    maxLength: z.number().int().min(1).optional(),
    pattern: z.string().optional(),
    visibility: visibilityRuleSchema.optional(),
  })
  .superRefine((field, ctx) => {
    if (
      field.type === 'select' &&
      (!field.options || field.options.length === 0)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Select fields must define at least one option',
      });
    }
    if (
      field.minLength !== undefined &&
      field.maxLength !== undefined &&
      field.minLength > field.maxLength
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxLength'],
        message: 'maxLength must be >= minLength',
      });
    }
    if (field.pattern !== undefined && field.pattern !== '') {
      const patternCheck = isSafeRegexPattern(field.pattern);
      if (!patternCheck.safe) {
        ctx.addIssue({
          code: 'custom',
          path: ['pattern'],
          message: patternCheck.reason ?? 'Unsafe regex pattern',
        });
      }
    }
    if (
      field.visibility?.operator === 'in' &&
      !Array.isArray(field.visibility.value)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['visibility', 'value'],
        message: 'The "in" visibility operator requires an array value',
      });
    }
    if (
      field.visibility &&
      field.visibility.operator !== 'not_empty' &&
      field.visibility.operator !== 'in' &&
      field.visibility.value === undefined
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['visibility', 'value'],
        message: 'This visibility operator requires a value',
      });
    }
  });

function hasDuplicateKeys(fields: Array<{ key: string }>): boolean {
  const keys = fields.map(f => f.key);
  return new Set(keys).size !== keys.length;
}

export const formConfigSchema = z
  .object({
    fields: z.array(formFieldSchema).default([]),
    memberFields: z.array(formFieldSchema).default([]),
  })
  .superRefine((cfg, ctx) => {
    if (hasDuplicateKeys(cfg.fields)) {
      ctx.addIssue({
        code: 'custom',
        path: ['fields'],
        message: 'Duplicate field keys are not allowed in fields',
      });
    }
    if (hasDuplicateKeys(cfg.memberFields)) {
      ctx.addIssue({
        code: 'custom',
        path: ['memberFields'],
        message: 'Duplicate field keys are not allowed in memberFields',
      });
    }
  });

export const createTemplateSchema = z
  .object({
    name: z.string().trim().min(2, 'Template name must be at least 2 chars'),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens')
      .optional(),
    description: z.string().trim().optional(),
    registrationType: z.enum(['SOLO', 'TEAM']).default('TEAM'),
    minTeamSize: z.number().int().min(1).default(1),
    maxTeamSize: z.number().int().min(1).max(20).default(5),
    formConfig: formConfigSchema,
  })
  .superRefine((data, ctx) => {
    if (data.minTeamSize > data.maxTeamSize) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxTeamSize'],
        message: 'maxTeamSize must be >= minTeamSize',
      });
    }
  });

export const updateTemplateSchema = z
  .object({
    name: z.string().trim().min(2).optional(),
    description: z.string().trim().nullable().optional(),
    registrationType: z.enum(['SOLO', 'TEAM']).optional(),
    minTeamSize: z.number().int().min(1).optional(),
    maxTeamSize: z.number().int().min(1).max(20).optional(),
    formConfig: formConfigSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.minTeamSize !== undefined &&
      data.maxTeamSize !== undefined &&
      data.minTeamSize > data.maxTeamSize
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxTeamSize'],
        message: 'maxTeamSize must be >= minTeamSize',
      });
    }
  });

const otherDeadlineSchema = z.object({
  label: z.string().trim().min(1),
  date: validDateStringSchema('Deadline date'),
});

export const createEventSchema = z
  .object({
    title: z.string().trim().min(2, 'Event title must be at least 2 chars'),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens')
      .optional(),
    tagline: z.string().trim().optional(),
    description: z.string().trim().min(10, 'Description is too short'),
    posterUrl: httpUrlSchema('Poster URL').optional().or(z.literal('')),
    venue: z.string().trim().optional(),
    eventDate: optionalDateInputSchema('Event date'),
    registrationDeadline: optionalDateInputSchema('Registration deadline'),
    teamEditDeadline: optionalDateInputSchema('Team edit deadline'),
    otherDeadlines: z.array(otherDeadlineSchema).optional(),
    whatsappLink: httpUrlSchema('WhatsApp link').optional().or(z.literal('')),
    emailSubject: z.string().trim().optional(),
    emailHtmlTemplate: z.string().optional(),
    status: z.enum(['DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED']).default('DRAFT'),
    registrationType: z.enum(['SOLO', 'TEAM']).optional(),
    minTeamSize: z.number().int().min(1).optional(),
    maxTeamSize: z.number().int().min(1).max(20).optional(),
    allowTeamEdit: z.boolean().default(true),
    templateId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, 'templateId must be a valid ObjectId')
      .optional(),
    formConfig: formConfigSchema.optional(),
    saveAsTemplate: z.boolean().optional(),
    newTemplateName: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.templateId && !data.formConfig) {
      ctx.addIssue({
        code: 'custom',
        path: ['formConfig'],
        message: 'Provide either templateId or custom formConfig',
      });
    }
    if (
      data.minTeamSize !== undefined &&
      data.maxTeamSize !== undefined &&
      data.minTeamSize > data.maxTeamSize
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxTeamSize'],
        message: 'maxTeamSize must be >= minTeamSize',
      });
    }
    if (data.saveAsTemplate && !data.newTemplateName) {
      ctx.addIssue({
        code: 'custom',
        path: ['newTemplateName'],
        message: 'newTemplateName is required when saveAsTemplate is true',
      });
    }
  });

export const updateEventSchema = z
  .object({
    title: z.string().trim().min(2).optional(),
    tagline: z.string().trim().nullable().optional(),
    description: z.string().trim().min(10).optional(),
    posterUrl: httpUrlSchema('Poster URL')
      .nullable()
      .optional()
      .or(z.literal('')),
    venue: z.string().trim().nullable().optional(),
    eventDate: optionalDateInputSchema('Event date'),
    registrationDeadline: optionalDateInputSchema('Registration deadline'),
    teamEditDeadline: optionalDateInputSchema('Team edit deadline'),
    otherDeadlines: z.array(otherDeadlineSchema).nullable().optional(),
    whatsappLink: httpUrlSchema('WhatsApp link')
      .nullable()
      .optional()
      .or(z.literal('')),
    emailSubject: z.string().trim().nullable().optional(),
    emailHtmlTemplate: z.string().nullable().optional(),
    status: z.enum(['DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED']).optional(),
    registrationType: z.enum(['SOLO', 'TEAM']).optional(),
    minTeamSize: z.number().int().min(1).optional(),
    maxTeamSize: z.number().int().min(1).max(20).optional(),
    allowTeamEdit: z.boolean().optional(),
    formConfig: formConfigSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.minTeamSize !== undefined &&
      data.maxTeamSize !== undefined &&
      data.minTeamSize > data.maxTeamSize
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxTeamSize'],
        message: 'maxTeamSize must be >= minTeamSize',
      });
    }
  });

const registrationParticipantSchema = z.record(z.string(), z.unknown());

export const registrationRequestSchema = z.object({
  leaderName: z.string().optional(),
  leaderEmail: z.string().optional(),
  leaderPhone: z.string().optional(),
  teamName: z.string().optional(),
  responses: z.record(z.string(), z.unknown()).optional(),
  teamMembers: z.array(registrationParticipantSchema).optional(),
});

export const teamUpdateRequestSchema = registrationRequestSchema;
