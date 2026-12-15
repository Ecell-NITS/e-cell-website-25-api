import { z } from 'zod';

const statusEnum = z.enum(['draft', 'pending', 'published']);

const imageField = z.string().trim().max(500).optional().nullable();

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
  writerEmail: z.string().trim().max(200).optional().nullable(),
  writerIntro: z.string().trim().max(1000).optional().nullable(),
  writerPic: imageField,
  topicPic: imageField,
  status: statusEnum.optional(),
});

export const adminBlogUpdateSchema = adminBlogCreateSchema.partial();
