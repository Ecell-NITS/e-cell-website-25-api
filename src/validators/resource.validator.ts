import { z } from 'zod';

const commonFields = {
  title: z.string().trim().min(1, 'Title is required'),
  description: z.string().trim().optional(),
  thumbnailUrl: z.url({ error: 'Invalid Thumbnail URL' }).optional(),
  category: z.string().trim().optional(),
  tags: z.array(z.string().trim().min(1, 'Tags cannot be empty')).optional(),
  scheduledAt: z.iso.datetime().optional(),
};

const tagsQuerySchema = z
  .string()
  .transform(value => value.split(',').map(tag => tag.trim()))
  .pipe(z.array(z.string().min(1, 'Tags cannot be empty')).min(1));

const blogSchema = z.object({
  ...commonFields,
  type: z.literal('BLOG'),
  content: z.string().trim().min(1, 'Blog content is required'),
  url: z.url().optional(),
});

const bookSchema = z.object({
  ...commonFields,
  type: z.literal('BOOK'),
  url: z.url({ error: 'Invalid Book URL' }),
  authorName: z.string().trim().optional(),
  isbn: z.string().trim().optional(),
  publisher: z.string().trim().optional(),
  publicationYear: z.number().int().positive().optional(),
});

const youtubeSchema = z.object({
  ...commonFields,
  type: z.literal('YOUTUBE'),
  url: z.url({ error: 'Invalid Youtube URL' }),
  channelName: z.string().trim().optional(),
  durationSeconds: z.number().int().positive().optional(),
});

const podcastSchema = z.object({
  ...commonFields,
  type: z.literal('PODCAST'),
  url: z.url({ error: 'Invalid Podcast URL' }),
  showName: z.string().trim().optional(),
  hostName: z.string().trim().optional(),
  episodeNumber: z.number().int().positive().optional(),
  durationSeconds: z.number().int().positive().optional(),
});

const instagramSchema = z.object({
  ...commonFields,
  type: z.literal('INSTAGRAM'),
  url: z.url({ error: 'Invalid Instagram URL' }),
  accountName: z.string().trim().optional(),
});

export const createResourceSchema = z.discriminatedUnion('type', [
  blogSchema,
  bookSchema,
  youtubeSchema,
  podcastSchema,
  instagramSchema,
]);

const commonUpdateFields = {
  title: z.string().trim().min(1, 'Title cannot be empty').optional(),
  description: z.string().trim().optional(),
  thumbnailUrl: z.url({ error: 'Invalid Thumbnail URL' }).optional(),
  category: z.string().trim().optional(),
  tags: z.array(z.string().trim().min(1, 'Tags cannot be empty')).optional(),
};

const validateNonEmptyUpdate = <T extends z.ZodRawShape>(
  schema: z.ZodObject<T>
) =>
  schema.strict().refine(data => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const updateResourceSchemas = {
  BLOG: validateNonEmptyUpdate(
    z.object({
      ...commonUpdateFields,
      content: z.string().trim().min(1).optional(),
      url: z.url().optional(),
    })
  ),

  BOOK: validateNonEmptyUpdate(
    z.object({
      ...commonUpdateFields,
      url: z.url().optional(),
      authorName: z.string().trim().optional(),
      isbn: z.string().trim().optional(),
      publisher: z.string().trim().optional(),
      publicationYear: z.number().int().positive().optional(),
    })
  ),

  YOUTUBE: validateNonEmptyUpdate(
    z.object({
      ...commonUpdateFields,
      url: z.url().optional(),
      channelName: z.string().trim().optional(),
      durationSeconds: z.number().int().positive().optional(),
    })
  ),

  PODCAST: validateNonEmptyUpdate(
    z.object({
      ...commonUpdateFields,
      url: z.url().optional(),
      showName: z.string().trim().optional(),
      hostName: z.string().trim().optional(),
      episodeNumber: z.number().int().positive().optional(),
      durationSeconds: z.number().int().positive().optional(),
    })
  ),

  INSTAGRAM: validateNonEmptyUpdate(
    z.object({
      ...commonUpdateFields,
      url: z.url().optional(),
      accountName: z.string().trim().optional(),
    })
  ),
};

export const publicResourceQuerySchema = z.object({
  type: z.enum(['BLOG', 'BOOK', 'YOUTUBE', 'PODCAST', 'INSTAGRAM']).optional(),

  category: z.string().trim().min(1).optional(),

  tags: tagsQuerySchema.optional(),

  search: z.string().trim().min(1).optional(),

  featured: z.enum(['true', 'false']).optional(),

  page: z
    .string()
    .regex(/^[1-9]\d*$/, 'Page must be a positive integer')
    .default('1'),

  limit: z
    .string()
    .regex(/^[1-9]\d*$/, 'Limit must be a positive integer')
    .refine(value => Number(value) <= 100, {
      message: 'Limit cannot exceed 100',
    })
    .default('10'),
});

export const updateResourceStatusSchema = z.object({
  status: z.enum(['DRAFT', 'PUBLISHED', 'UNPUBLISHED']),
});

export const updateResourceFeaturedSchema = z.object({
  isFeatured: z.boolean(),
});

export const scheduleResourceSchema = z.object({
  scheduledAt: z.iso.datetime({
    error: 'A valid ISO datetime is required',
  }),
});

export const adminResourceQuerySchema = z
  .object({
    type: z
      .enum(['BLOG', 'BOOK', 'YOUTUBE', 'PODCAST', 'INSTAGRAM'])
      .optional(),

    status: z
      .enum(['DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'SCHEDULED'])
      .optional(),

    category: z.string().trim().min(1).optional(),

    tags: tagsQuerySchema.optional(),

    search: z.string().trim().min(1).optional(),

    featured: z.enum(['true', 'false']).optional(),

    page: z
      .string()
      .regex(/^[1-9]\d*$/, 'Page must be a positive integer')
      .default('1'),

    limit: z
      .string()
      .regex(/^[1-9]\d*$/, 'Limit must be a positive integer')
      .refine(value => Number(value) <= 100, {
        message: 'Limit cannot exceed 100',
      })
      .default('10'),

    sortBy: z
      .enum(['createdAt', 'updatedAt', 'publishedAt', 'title'])
      .default('createdAt'),

    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export type CreateResourceInput = z.infer<typeof createResourceSchema>;
