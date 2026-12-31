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

export const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;
export const MAX_PATTERN_LENGTH = 200;

export function isValidObjectId(value: string): boolean {
  return OBJECT_ID_REGEX.test(value);
}

export function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeRegexPattern(pattern: string): {
  safe: boolean;
  reason?: string;
} {
  if (pattern.length > MAX_PATTERN_LENGTH) {
    return {
      safe: false,
      reason: `Pattern must be at most ${MAX_PATTERN_LENGTH} characters`,
    };
  }

  try {
    new RegExp(pattern);
  } catch {
    return { safe: false, reason: 'Pattern is not a valid regular expression' };
  }

  // Reject backreferences (\1..\9) and lookarounds ((?=...), (?!...), (?<=...), (?<!...))
  if (/\\[1-9]/.test(pattern) || /\(\?[<=!]/.test(pattern)) {
    return {
      safe: false,
      reason: 'Pattern contains unsupported backreferences or lookarounds',
    };
  }

  // Strip escaped characters and character classes before scanning quantifier nesting
  const stripped = pattern.replace(/\\./g, 'a').replace(/\[[^\]]*\]/g, 'a');

  // Reject adjacent quantifiers such as ++, +*, *+, {1,2}+
  if (/(?:[+*?]|\{\d+,?\d*\})\s*(?:[+*]|\{\d+,?\d*\})/.test(stripped)) {
    return {
      safe: false,
      reason: 'Pattern contains consecutive quantifiers',
    };
  }

  // Iteratively inspect innermost parenthesized groups for nested unbounded quantifiers
  let current = stripped;
  const innerGroupRegex = /\(([^()]*)\)(\{\d+,?\d*\}|[+*?])?/g;
  while (innerGroupRegex.test(current)) {
    let flagged = false;
    current = current.replace(
      innerGroupRegex,
      (_match, body: string, quantifier?: string) => {
        const isGroupUnbounded =
          quantifier === '+' ||
          quantifier === '*' ||
          Boolean(
            quantifier &&
            /^\{\d+,(?:\d+)?\}$/.test(quantifier) &&
            quantifier !== '{0,1}' &&
            quantifier !== '{1,1}'
          );
        const bodyHasUnboundedQuantifier = /[+*]|\{\d+,(?:\d+)?\}/.test(body);
        const bodyHasAlternation = body.includes('|');

        if (
          isGroupUnbounded &&
          (bodyHasUnboundedQuantifier || bodyHasAlternation)
        ) {
          flagged = true;
        }
        return 'a';
      }
    );
    if (flagged) {
      return {
        safe: false,
        reason: 'Pattern contains potentially unsafe nested quantifiers',
      };
    }
  }

  return { safe: true };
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
    str = str.email(`Please enter a valid email for ${field.label}`);
  } else if (field.type === 'tel') {
    str = str.regex(
      /^\d{10}$/,
      `${field.label} must be a 10-digit phone number`
    );
  }

  if (field.pattern) {
    const patternCheck = isSafeRegexPattern(field.pattern);
    if (patternCheck.safe) {
      str = str.regex(
        new RegExp(field.pattern),
        `${field.label} format is invalid`
      );
    }
  }

  let finalSchema: z.ZodTypeAny = str;

  if (field.type === 'url') {
    finalSchema = finalSchema.refine(
      val => typeof val === 'string' && isHttpUrl(val),
      `${field.label} must be a valid http(s) URL`
    );
  } else if (field.type === 'date') {
    finalSchema = finalSchema.refine(
      val => typeof val === 'string' && !Number.isNaN(Date.parse(val)),
      `${field.label} must be a valid date`
    );
  } else if (
    field.type === 'select' &&
    field.options &&
    field.options.length > 0
  ) {
    const allowed = field.options;
    finalSchema = finalSchema.refine(
      val => typeof val === 'string' && allowed.includes(val),
      `${field.label} must be one of: ${allowed.join(', ')}`
    );
  } else if (field.type === 'email') {
    finalSchema = finalSchema.transform(val =>
      typeof val === 'string' ? val.toLowerCase() : val
    );
  }

  if (!field.required) {
    return z.preprocess(
      val =>
        val === undefined || (typeof val === 'string' && val.trim() === '')
          ? undefined
          : val,
      finalSchema.optional()
    );
  }

  return finalSchema;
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
  fallbackLeader?: { name?: string | null; email: string; phone?: string };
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
    typeof body.leaderPhone === 'string'
      ? body.leaderPhone.trim()
      : (fallbackLeader?.phone?.trim() ?? '');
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
          !areFieldValuesEqual(field, incoming, previous)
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
    } else {
      const normalizedMembers = rawMembers.map(member =>
        member && typeof member === 'object' && !Array.isArray(member)
          ? (member as Record<string, unknown>)
          : {}
      );

      const matchedExisting = editContext
        ? matchExistingMembers(
            normalizedMembers,
            editContext.existingTeamMembers,
            formConfig.memberFields
          )
        : [];

      normalizedMembers.forEach((rawMember, idx) => {
        const existingMember = matchedExisting[idx];
        const memberInput = { ...rawMember };

        if (editContext && existingMember) {
          for (const field of formConfig.memberFields) {
            if (field.editable === false) {
              const incoming = rawMember[field.key];
              const previous = existingMember[field.key];
              if (
                incoming !== undefined &&
                !areFieldValuesEqual(field, incoming, previous)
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
  }

  // Intra-team duplicate phone & email checks (skip if team size already exceeded maxTeamSize)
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

function normalizeComparableValue(
  field: FormFieldConfig,
  value: unknown
): unknown {
  if (value === undefined || value === null) return undefined;

  if (field.type === 'number') {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : value;
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '') return undefined;
      const num = Number(trimmed);
      return Number.isFinite(num) ? num : trimmed;
    }
    return value;
  }

  if (field.type === 'checkbox') {
    return value;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return undefined;
    return field.type === 'email' ? trimmed.toLowerCase() : trimmed;
  }

  return value;
}

function areFieldValuesEqual(
  field: FormFieldConfig,
  incoming: unknown,
  previous: unknown
): boolean {
  const normIncoming = normalizeComparableValue(field, incoming);
  const normPrevious = normalizeComparableValue(field, previous);
  return JSON.stringify(normIncoming) === JSON.stringify(normPrevious);
}

function matchExistingMembers(
  incomingMembers: Array<Record<string, unknown>>,
  existingMembers: Array<Record<string, unknown>>,
  memberFields: FormFieldConfig[]
): Array<Record<string, unknown> | undefined> {
  const matched: Array<Record<string, unknown> | undefined> = new Array(
    incomingMembers.length
  ).fill(undefined);
  const usedExistingIndices = new Set<number>();

  const getPhone = (m: Record<string, unknown>) =>
    getConfiguredMemberValue(m, memberFields, 'tel', ['phone', 'memberPhone']);
  const getEmail = (m: Record<string, unknown>) =>
    getConfiguredMemberValue(m, memberFields, 'email', [
      'email',
      'memberEmail',
    ]).toLowerCase();
  const getName = (m: Record<string, unknown>) => {
    const nameField =
      memberFields.find(f => ['name', 'memberName'].includes(f.key)) ??
      memberFields.find(f => /name/i.test(f.label));
    const val = nameField ? m[nameField.key] : undefined;
    return typeof val === 'string' ? val.trim().toLowerCase() : '';
  };

  // Pass 1: match by phone
  incomingMembers.forEach((inc, idx) => {
    const phone = getPhone(inc);
    if (!phone) return;
    const foundIdx = existingMembers.findIndex(
      (ex, exIdx) => !usedExistingIndices.has(exIdx) && getPhone(ex) === phone
    );
    if (foundIdx !== -1) {
      usedExistingIndices.add(foundIdx);
      matched[idx] = existingMembers[foundIdx];
    }
  });

  // Pass 2: match remaining by email
  incomingMembers.forEach((inc, idx) => {
    if (matched[idx]) return;
    const email = getEmail(inc);
    if (!email) return;
    const foundIdx = existingMembers.findIndex(
      (ex, exIdx) => !usedExistingIndices.has(exIdx) && getEmail(ex) === email
    );
    if (foundIdx !== -1) {
      usedExistingIndices.add(foundIdx);
      matched[idx] = existingMembers[foundIdx];
    }
  });

  // Pass 3: if memberFields has neither phone nor email, match remaining by name
  const hasPhoneOrEmailField = memberFields.some(
    f =>
      f.type === 'tel' ||
      f.type === 'email' ||
      ['phone', 'memberPhone', 'email', 'memberEmail'].includes(f.key)
  );
  if (!hasPhoneOrEmailField) {
    incomingMembers.forEach((inc, idx) => {
      if (matched[idx]) return;
      const name = getName(inc);
      if (!name) return;
      const foundIdx = existingMembers.findIndex(
        (ex, exIdx) => !usedExistingIndices.has(exIdx) && getName(ex) === name
      );
      if (foundIdx !== -1) {
        usedExistingIndices.add(foundIdx);
        matched[idx] = existingMembers[foundIdx];
      }
    });
  }

  return matched;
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
