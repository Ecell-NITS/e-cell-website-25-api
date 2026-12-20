import { z } from 'zod';
import { RegistrationType } from '@prisma/client';

export const SUPPORTED_FIELD_TYPES = [
  'text',
  'email',
  'tel',
  'number',
  'textarea',
  'select',
  'url',
  'checkbox',
  'date',
] as const;

export type FieldType = (typeof SUPPORTED_FIELD_TYPES)[number];

export const VISIBILITY_OPERATORS = [
  'equals',
  'not_equals',
  'in',
  'not_empty',
] as const;

export type VisibilityOperator = (typeof VISIBILITY_OPERATORS)[number];

export interface FieldVisibilityRule {
  dependsOn: string;
  operator: VisibilityOperator;
  value?: string | string[] | boolean | number;
}

export interface FormFieldConfig {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  editable?: boolean;
  placeholder?: string;
  options?: string[];
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  visibility?: FieldVisibilityRule;
}

export interface EventFormConfig {
  fields: FormFieldConfig[];
  memberFields: FormFieldConfig[];
}

export interface DynamicValidationIssue {
  field: string;
  message: string;
}

export interface ValidatedRegistrationPayload {
  leaderName: string;
  leaderEmail: string;
  leaderPhone: string;
  teamName: string | null;
  responses: Record<string, unknown>;
  teamMembers: Array<Record<string, unknown>>;
}

export interface ExtractedMemberRecord {
  memberName: string;
  memberEmail: string | null;
  memberPhone: string | null;
  role: 'LEADER' | 'MEMBER';
}

export function parseFormConfig(raw: unknown): EventFormConfig {
  if (!raw || typeof raw !== 'object') {
    return { fields: [], memberFields: [] };
  }
  const obj = raw as Record<string, unknown>;
  const fields = Array.isArray(obj.fields)
    ? (obj.fields as FormFieldConfig[])
    : [];
  const memberFields = Array.isArray(obj.memberFields)
    ? (obj.memberFields as FormFieldConfig[])
    : [];
  return { fields, memberFields };
}

export function isFieldVisible(
  field: FormFieldConfig,
  values: Record<string, unknown>,
  parentValues?: Record<string, unknown>
): boolean {
  const rule = field.visibility;
  if (!rule) return true;

  const actual =
    values[rule.dependsOn] !== undefined
      ? values[rule.dependsOn]
      : parentValues?.[rule.dependsOn];

  switch (rule.operator) {
    case 'not_empty':
      return (
        actual !== undefined &&
        actual !== null &&
        String(actual).trim().length > 0
      );
    case 'equals':
      return actual === rule.value;
    case 'not_equals':
      return actual !== rule.value;
    case 'in':
      return Array.isArray(rule.value)
        ? rule.value.includes(String(actual ?? ''))
        : false;
    default:
      return true;
  }
}

function buildFieldZodSchema(field: FormFieldConfig): z.ZodTypeAny {
  if (field.type === 'checkbox') {
    if (field.required) {
      return z
        .boolean({ message: `${field.label} must be true or false` })
        .refine(val => val === true, `${field.label} is required`);
    }
    return z
      .boolean({ message: `${field.label} must be true or false` })
      .optional();
  }

  if (field.type === 'number') {
    const base = z.preprocess(
      val => {
        if (val === '' || val === null || val === undefined) return undefined;
        if (typeof val === 'number') return val;
        if (typeof val === 'string' && val.trim() !== '') return Number(val);
        return val;
      },
      z.number({ message: `${field.label} must be a valid number` }).finite()
    );
    return field.required ? base : base.optional();
  }

  let str = z.string({ message: `${field.label} must be text` }).trim();

  if (field.required) {
    str = str.min(1, `${field.label} is required`);
  }

  if (field.minLength !== undefined && field.minLength > 0) {
    str = str.min(
      field.minLength,
      `${field.label} must be at least ${field.minLength} characters`
    );
  }

  if (field.maxLength !== undefined && field.maxLength > 0) {
    str = str.max(
      field.maxLength,
      `${field.label} must be at most ${field.maxLength} characters`
    );
  }

  if (field.type === 'email') {
    const emailSchema = str
      .email(`Please enter a valid email for ${field.label}`)
      .transform(v => v.toLowerCase());
    if (!field.required) {
      return z
        .string()
        .trim()
        .optional()
        .transform(v => (v === '' ? undefined : v?.toLowerCase()))
        .refine(
          v => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
          `Please enter a valid email for ${field.label}`
        );
    }
    return emailSchema;
  }

  if (field.type === 'tel') {
    if (!field.required) {
      return z
        .string()
        .trim()
        .optional()
        .transform(v => (v === '' ? undefined : v))
        .refine(
          v => !v || /^\d{10}$/.test(v),
          `${field.label} must be a 10-digit phone number`
        );
    }
    return str.regex(
      /^\d{10}$/,
      `${field.label} must be a 10-digit phone number`
    );
  }

  if (field.type === 'url') {
    if (!field.required) {
      return z
        .string()
        .trim()
        .optional()
        .transform(v => (v === '' ? undefined : v))
        .refine(
          v => !v || /^https?:\/\/.+/.test(v),
          `${field.label} must be a valid http(s) URL`
        );
    }
    return str.regex(
      /^https?:\/\/.+/,
      `${field.label} must be a valid http(s) URL`
    );
  }

  if (field.type === 'date') {
    if (!field.required) {
      return z
        .string()
        .trim()
        .optional()
        .transform(v => (v === '' ? undefined : v))
        .refine(
          v => !v || !Number.isNaN(Date.parse(v)),
          `${field.label} must be a valid date`
        );
    }
    return str.refine(
      v => !Number.isNaN(Date.parse(v)),
      `${field.label} must be a valid date`
    );
  }

  if (field.type === 'select' && field.options && field.options.length > 0) {
    const allowed = field.options;
    if (!field.required) {
      return z
        .string()
        .trim()
        .optional()
        .transform(v => (v === '' ? undefined : v))
        .refine(
          v => !v || allowed.includes(v),
          `${field.label} must be one of: ${allowed.join(', ')}`
        );
    }
    return str.refine(
      v => allowed.includes(v),
      `${field.label} must be one of: ${allowed.join(', ')}`
    );
  }

  if (field.pattern) {
    try {
      const regex = new RegExp(field.pattern);
      if (!field.required) {
        return z
          .string()
          .trim()
          .optional()
          .transform(v => (v === '' ? undefined : v))
          .refine(v => !v || regex.test(v), `${field.label} format is invalid`);
      }
      return str.regex(regex, `${field.label} format is invalid`);
    } catch {
      // Ignore malformed admin regex; fall back to standard string check
    }
  }

  if (!field.required) {
    return z
      .string()
      .trim()
      .optional()
      .transform(v => (v === '' ? undefined : v));
  }

  return str;
}

function validateFieldGroup(
  fields: FormFieldConfig[],
  rawInput: unknown,
  prefix: string,
  parentContext?: Record<string, unknown>
): { data: Record<string, unknown>; issues: DynamicValidationIssue[] } {
  const input =
    rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)
      ? (rawInput as Record<string, unknown>)
      : {};

  const sanitized: Record<string, unknown> = {};
  const issues: DynamicValidationIssue[] = [];

  for (const field of fields) {
    // Evaluate visibility against already-sanitized values + remaining raw input
    const combinedContext = { ...input, ...sanitized };
    if (!isFieldVisible(field, combinedContext, parentContext)) {
      continue;
    }

    const validator = buildFieldZodSchema(field);
    const parsed = validator.safeParse(input[field.key]);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        issues.push({
          field: prefix ? `${prefix}.${field.key}` : field.key,
          message: issue.message,
        });
      }
    } else if (parsed.data !== undefined) {
      sanitized[field.key] = parsed.data;
    }
  }

  return { data: sanitized, issues };
}

export function validateDynamicRegistration(params: {
  registrationType: RegistrationType;
  minTeamSize: number;
  maxTeamSize: number;
  formConfig: EventFormConfig;
  body: Record<string, unknown>;
  fallbackLeader?: { name?: string | null; email: string };
  editContext?: {
    existingResponses: Record<string, unknown>;
    existingTeamName: string | null;
    existingTeamMembers: Array<Record<string, unknown>>;
  };
}):
  | { success: true; data: ValidatedRegistrationPayload }
  | { success: false; issues: DynamicValidationIssue[] } {
  const {
    registrationType,
    minTeamSize,
    maxTeamSize,
    formConfig,
    body,
    fallbackLeader,
    editContext,
  } = params;

  const issues: DynamicValidationIssue[] = [];

  const leaderNameRaw =
    typeof body.leaderName === 'string' && body.leaderName.trim()
      ? body.leaderName.trim()
      : fallbackLeader?.name?.trim() || '';
  if (leaderNameRaw.length < 2) {
    issues.push({
      field: 'leaderName',
      message: 'Leader name must be at least 2 characters',
    });
  }

  const leaderEmailRaw =
    typeof body.leaderEmail === 'string' && body.leaderEmail.trim()
      ? body.leaderEmail.trim().toLowerCase()
      : fallbackLeader?.email.toLowerCase() || '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leaderEmailRaw)) {
    issues.push({
      field: 'leaderEmail',
      message: 'Please enter a valid leader email address',
    });
  }

  const leaderPhoneRaw =
    typeof body.leaderPhone === 'string' ? body.leaderPhone.trim() : '';
  if (!/^\d{10}$/.test(leaderPhoneRaw)) {
    issues.push({
      field: 'leaderPhone',
      message: 'Leader phone must be a valid 10-digit number',
    });
  }

  let teamName: string | null = null;
  if (registrationType === 'TEAM') {
    const rawTeam =
      typeof body.teamName === 'string'
        ? body.teamName.trim()
        : (editContext?.existingTeamName ?? '');
    if (rawTeam.length < 2) {
      issues.push({
        field: 'teamName',
        message: 'Team name must be at least 2 characters',
      });
    } else {
      teamName = rawTeam;
    }
  }

  // Validate top-level dynamic fields
  const rawResponses =
    body.responses &&
    typeof body.responses === 'object' &&
    !Array.isArray(body.responses)
      ? (body.responses as Record<string, unknown>)
      : {};

  // On team edit, prevent modifying fields marked editable === false
  if (editContext) {
    for (const field of formConfig.fields) {
      if (field.editable === false) {
        const incoming = rawResponses[field.key];
        const previous = editContext.existingResponses[field.key];
        if (
          incoming !== undefined &&
          JSON.stringify(incoming) !== JSON.stringify(previous)
        ) {
          issues.push({
            field: `responses.${field.key}`,
            message: `${field.label} cannot be modified after registration`,
          });
        }
      }
    }
  }

  const responseValidation = validateFieldGroup(
    formConfig.fields,
    editContext
      ? mergeLockedFields(
          formConfig.fields,
          rawResponses,
          editContext.existingResponses
        )
      : rawResponses,
    'responses'
  );
  issues.push(...responseValidation.issues);

  // Validate team members
  const rawMembers = Array.isArray(body.teamMembers) ? body.teamMembers : [];
  const sanitizedMembers: Array<Record<string, unknown>> = [];

  if (registrationType === 'SOLO') {
    if (rawMembers.length > 0) {
      issues.push({
        field: 'teamMembers',
        message: 'Solo registration does not allow additional team members',
      });
    }
  } else {
    const totalTeamSize = 1 + rawMembers.length;
    if (totalTeamSize < minTeamSize) {
      issues.push({
        field: 'teamMembers',
        message: `Team must have at least ${minTeamSize} member(s) including the leader`,
      });
    }
    if (totalTeamSize > maxTeamSize) {
      issues.push({
        field: 'teamMembers',
        message: `Team can have at most ${maxTeamSize} member(s) including the leader`,
      });
    }

    rawMembers.forEach((member, idx) => {
      const rawMember =
        member && typeof member === 'object' && !Array.isArray(member)
          ? (member as Record<string, unknown>)
          : {};
      const existingMember = editContext?.existingTeamMembers[idx];
      const memberInput = { ...rawMember };

      if (editContext && existingMember) {
        for (const field of formConfig.memberFields) {
          if (field.editable === false) {
            const incoming = rawMember[field.key];
            const previous = existingMember[field.key];
            if (
              incoming !== undefined &&
              JSON.stringify(incoming) !== JSON.stringify(previous)
            ) {
              issues.push({
                field: `teamMembers.${idx}.${field.key}`,
                message: `${field.label} cannot be modified after registration`,
              });
            }
            if (previous !== undefined) {
              memberInput[field.key] = previous;
            }
          }
        }
      }

      const memberRes = validateFieldGroup(
        formConfig.memberFields,
        memberInput,
        `teamMembers.${idx}`,
        responseValidation.data
      );
      issues.push(...memberRes.issues);
      sanitizedMembers.push(memberRes.data);
    });
  }

  // Intra-team duplicate phone check
  const seenPhones = new Set<string>();
  if (leaderPhoneRaw) seenPhones.add(leaderPhoneRaw);

  sanitizedMembers.forEach((member, idx) => {
    const phone = getConfiguredMemberValue(
      member,
      formConfig.memberFields,
      'tel',
      ['phone', 'memberPhone']
    );
    if (phone) {
      if (seenPhones.has(phone)) {
        issues.push({
          field: `teamMembers.${idx}.phone`,
          message: `Duplicate phone number (${phone}) within the same team`,
        });
      }
      seenPhones.add(phone);
    }
  });

  const seenEmails = new Set<string>([leaderEmailRaw].filter(Boolean));
  sanitizedMembers.forEach((member, idx) => {
    const email = getConfiguredMemberValue(
      member,
      formConfig.memberFields,
      'email',
      ['email', 'memberEmail']
    ).toLowerCase();
    if (email) {
      if (seenEmails.has(email)) {
        issues.push({
          field: `teamMembers.${idx}.email`,
          message: `Duplicate email address (${email}) within the same team`,
        });
      }
      seenEmails.add(email);
    }
  });

  if (issues.length > 0) {
    return { success: false, issues };
  }

  return {
    success: true,
    data: {
      leaderName: leaderNameRaw,
      leaderEmail: leaderEmailRaw,
      leaderPhone: leaderPhoneRaw,
      teamName,
      responses: responseValidation.data,
      teamMembers: sanitizedMembers,
    },
  };
}

function mergeLockedFields(
  fields: FormFieldConfig[],
  incoming: Record<string, unknown>,
  existing: Record<string, unknown>
): Record<string, unknown> {
  const merged = { ...incoming };
  for (const field of fields) {
    if (field.editable === false && existing[field.key] !== undefined) {
      merged[field.key] = existing[field.key];
    }
  }
  return merged;
}

function getConfiguredMemberValue(
  member: Record<string, unknown>,
  fields: FormFieldConfig[],
  type: FieldType,
  fallbackKeys: string[]
): string {
  const field =
    fields.find(candidate => fallbackKeys.includes(candidate.key)) ??
    fields.find(candidate => candidate.type === type);
  const value = field ? member[field.key] : undefined;
  return typeof value === 'string' ? value.trim() : '';
}

export function extractParticipantRecords(
  payload: ValidatedRegistrationPayload,
  formConfig: EventFormConfig
): ExtractedMemberRecord[] {
  const records: ExtractedMemberRecord[] = [
    {
      memberName: payload.leaderName,
      memberEmail: payload.leaderEmail,
      memberPhone: payload.leaderPhone,
      role: 'LEADER',
    },
  ];

  for (const m of payload.teamMembers) {
    const nameField =
      formConfig.memberFields.find(field =>
        ['name', 'memberName'].includes(field.key)
      ) ?? formConfig.memberFields.find(field => /name/i.test(field.label));
    const nameValue = nameField ? m[nameField.key] : undefined;
    const name =
      typeof nameValue === 'string' && nameValue.trim()
        ? nameValue.trim()
        : 'Team Member';
    const phone =
      getConfiguredMemberValue(m, formConfig.memberFields, 'tel', [
        'phone',
        'memberPhone',
      ]) || null;
    const email =
      getConfiguredMemberValue(m, formConfig.memberFields, 'email', [
        'email',
        'memberEmail',
      ]).toLowerCase() || null;

    records.push({
      memberName: name,
      memberEmail: email,
      memberPhone: phone,
      role: 'MEMBER',
    });
  }

  return records;
}
