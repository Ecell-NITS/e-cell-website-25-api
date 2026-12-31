import { z } from 'zod';

const statusEnum = z.enum(['DRAFT', 'OPEN', 'CLOSED', 'ENDED']);

export const webinarCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Title must be at least 3 characters')
    .max(150, 'Title is too long'),
  description: z
    .string()
    .trim()
    .max(5000, 'Description is too long')
    .optional()
    .nullable(),
  date: z
    .string()
    .refine(value => !Number.isNaN(Date.parse(value)), 'Invalid date'),
  time: z.string().trim().max(100).optional().nullable(),
  venue: z.string().trim().max(200).optional().nullable(),
  speaker: z.string().trim().max(150).optional().nullable(),
  link: z
    .string()
    .trim()
    .max(500, 'Link is too long')
    .refine(
      value => /^https?:\/\/\S+$/i.test(value),
      'Please enter a valid URL'
    )
    .optional(),
  tags: z
    .array(z.string().trim().min(1).max(50))
    .max(20, 'Too many tags')
    .optional(),
  coverImage: z
    .string()
    .trim()
    .max(500, 'Image URL is too long')
    .refine(
      value => value === '' || /^https?:\/\/\S+$/i.test(value),
      'Please enter a valid image URL'
    )
    .optional()
    .nullable(),
  registered: z.number().int().min(0).optional(),
  status: statusEnum.optional(),
});

export const webinarUpdateSchema = webinarCreateSchema.partial();
