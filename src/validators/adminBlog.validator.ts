import { z } from 'zod';

const statusEnum = z.enum(['draft', 'pending', 'published']);

const emailField = z
  .string()
  .trim()
  .max(200, 'Email is too long')
  .email('Please enter a valid email address');

const imageField = z
  .string()
  .trim()
  .max(500, 'Image URL is too long')
  .refine(
    value => /^https?:\/\/\S+$/i.test(value),
    'Please enter a valid image URL'
  );

export const adminBlogCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(150, 'Title is too long'),
  tag: z.string().trim().max(100, 'Tag is too long').optional().nullable(),
  intro: z.string().trim().max(5000, 'Intro is too long').optional().nullable(),
  content: z
    .string()
    .trim()
    .max(100000, 'Content is too long')
    .optional()
    .nullable(),
  writerName: z.string().trim().max(150).optional().nullable(),
  writerEmail: emailField,
  writerIntro: z.string().trim().max(1000).optional().nullable(),
  writerPic: imageField.optional(),
  topicPic: imageField,
  status: statusEnum.optional(),
});

export const adminBlogUpdateSchema = adminBlogCreateSchema.partial();
