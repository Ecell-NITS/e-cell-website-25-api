import { z } from 'zod';
import { isDepartment } from '../services/departments';

const nameField = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(100, 'Name is too long');

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(200, 'Email is too long')
  .email('Please enter a valid email address');

const phoneField = z.string().trim().max(20, 'Phone is too long').nullable();
const scholarIdField = z
  .string()
  .trim()
  .max(50, 'Scholar ID is too long')
  .nullable();
const departmentField = z
  .string()
  .trim()
  .toUpperCase()
  .refine(
    value => value === '' || (isDepartment(value) && value !== 'UNKNOWN'),
    {
      message: 'Department must be from the list',
    }
  )
  .nullable();
const yearField = z.string().trim().max(30, 'Year is too long').nullable();
const positionField = z
  .string()
  .trim()
  .max(50, 'Position is too long')
  .nullable();

/** Body for POST /api/admin/team. */
export const addTeamMemberSchema = z.strictObject({
  name: nameField,
  email: emailField,
  phone: phoneField.optional(),
  scholarId: scholarIdField.optional(),
  department: departmentField.optional(),
  year: yearField.optional(),
  position: positionField.optional(),
  teamId: z.string().trim().optional(),
});

export type AddTeamMemberInput = z.infer<typeof addTeamMemberSchema>;

/** Body for PATCH /api/admin/team/:id. At least one field is needed. */
export const updateTeamMemberSchema = z
  .strictObject({
    name: nameField.optional(),
    email: emailField.optional(),
    phone: phoneField.optional(),
    scholarId: scholarIdField.optional(),
    department: departmentField.optional(),
    year: yearField.optional(),
    position: positionField.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(value => Object.keys(value).length > 0, {
    message: 'No fields to update',
  });

export type UpdateTeamMemberInput = z.infer<typeof updateTeamMemberSchema>;
