import { z } from 'zod';

const httpOrHttpsUrl = (error: string) =>
  z
    .url({
      protocol: /^https?$/,
      error,
    })
    .pipe(z.string().max(2048, 'URL cannot exceed 2048 characters'));

const isoDateTimeWithOffset = z.iso.datetime({
  offset: true,
  error: 'A valid ISO datetime is required',
});

const titleField = z
  .string()
  .trim()
  .min(1, 'Title is required')
  .max(150, 'Title cannot exceed 150 characters');

const updateTitleField = z
  .string()
  .trim()
  .min(1, 'Title cannot be empty')
  .max(150, 'Title cannot exceed 150 characters');

const descriptionField = z
  .string()
  .trim()
  .max(5000, 'Description cannot exceed 5000 characters');

const categoryField = z
  .string()
  .trim()
  .max(100, 'Category cannot exceed 100 characters');

const tagField = z
  .string()
  .trim()
  .min(1, 'Tags cannot be empty')
  .max(40, 'Each tag cannot exceed 40 characters');

const tagsField = z
  .array(tagField)
  .max(20, 'A resource cannot have more than 20 tags');

const shortNameField = z
  .string()
  .trim()
  .max(120, 'This field cannot exceed 120 characters');

const isbnField = z.string().trim().max(20, 'ISBN cannot exceed 20 characters');

const publicationYearField = z
  .number()
  .int()
  .min(1000, 'Publication year must be 1000 or later')
  .max(
    new Date().getFullYear() + 1,
    `Publication year cannot be later than ${new Date().getFullYear() + 1}`
  );

const durationSecondsField = z
  .number()
  .int()
  .min(1, 'Duration must be at least 1 second')
  .max(86400, 'Duration cannot exceed 24 hours');

const episodeNumberField = z
  .number()
  .int()
  .min(1, 'Episode number must be positive')
  .max(100000, 'Episode number cannot exceed 100000');

const blogContentField = z
  .string()
  .trim()
  .min(1, 'Blog content is required')
  .max(200000, 'Blog content cannot exceed 200000 characters');

const commonFields = {
  title: titleField,
  description: descriptionField.optional(),
  thumbnailUrl: httpOrHttpsUrl('Invalid Thumbnail URL').optional(),
  category: categoryField.optional(),
  tags: tagsField.optional(),
  scheduledAt: isoDateTimeWithOffset.optional(),
};

const tagsQuerySchema = z.preprocess(
  value => {
    const values: unknown[] = Array.isArray(value) ? value : [value];

    if (!values.every((item): item is string => typeof item === 'string')) {
      return value;
    }

    return values.flatMap(item => item.split(','));
  },
  z
    .array(tagField)
    .min(1, 'At least one tag is required')
    .max(20, 'A maximum of 20 tags can be queried')
);

const blogSchema = z.object({
  ...commonFields,
  type: z.literal('BLOG'),
  content: blogContentField,
  url: httpOrHttpsUrl('Invalid BLOG URL').optional(),
});

const bookSchema = z.object({
  ...commonFields,
  type: z.literal('BOOK'),
  url: httpOrHttpsUrl('Invalid BOOK URL'),
  authorName: shortNameField.optional(),
  isbn: isbnField.optional(),
  publisher: shortNameField.optional(),
  publicationYear: publicationYearField.optional(),
});

const youtubeSchema = z.object({
  ...commonFields,
  type: z.literal('YOUTUBE'),
  url: httpOrHttpsUrl('Invalid YOUTUBE URL'),
  channelName: shortNameField.optional(),
  durationSeconds: durationSecondsField.optional(),
});

const podcastSchema = z.object({
  ...commonFields,
  type: z.literal('PODCAST'),
  url: httpOrHttpsUrl('Invalid PODCAST URL'),
  showName: shortNameField.optional(),
  hostName: shortNameField.optional(),
  episodeNumber: episodeNumberField.optional(),
  durationSeconds: durationSecondsField.optional(),
});

const instagramSchema = z.object({
  ...commonFields,
  type: z.literal('INSTAGRAM'),
  url: httpOrHttpsUrl('Invalid INSTAGRAM URL'),
  accountName: shortNameField.optional(),
});

export const createResourceSchema = z.discriminatedUnion('type', [
  blogSchema,
  bookSchema,
  youtubeSchema,
  podcastSchema,
  instagramSchema,
]);

const commonUpdateFields = {
  title: updateTitleField.optional(),
  description: descriptionField.nullable().optional(),
  thumbnailUrl: httpOrHttpsUrl('Invalid Thumbnail URL').nullable().optional(),
  category: categoryField.nullable().optional(),
  tags: tagsField.optional(),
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
      content: blogContentField.optional(),
      url: httpOrHttpsUrl('Invalid Blog URL').nullable().optional(),
    })
  ),

  BOOK: validateNonEmptyUpdate(
    z.object({
      ...commonUpdateFields,
      url: httpOrHttpsUrl('Invalid Book URL').optional(),
      authorName: shortNameField.nullable().optional(),
      isbn: isbnField.nullable().optional(),
      publisher: shortNameField.nullable().optional(),
      publicationYear: publicationYearField.nullable().optional(),
    })
  ),

  YOUTUBE: validateNonEmptyUpdate(
    z.object({
      ...commonUpdateFields,
      url: httpOrHttpsUrl('Invalid Youtube URL').optional(),
      channelName: shortNameField.nullable().optional(),
      durationSeconds: durationSecondsField.nullable().optional(),
    })
  ),

  PODCAST: validateNonEmptyUpdate(
    z.object({
      ...commonUpdateFields,
      url: httpOrHttpsUrl('Invalid Podcast URL').optional(),
      showName: shortNameField.nullable().optional(),
      hostName: shortNameField.nullable().optional(),
      episodeNumber: episodeNumberField.nullable().optional(),
      durationSeconds: durationSecondsField.nullable().optional(),
    })
  ),

  INSTAGRAM: validateNonEmptyUpdate(
    z.object({
      ...commonUpdateFields,
      url: httpOrHttpsUrl('Invalid Instagram URL').optional(),
      accountName: shortNameField.nullable().optional(),
    })
  ),
};

export const publicResourceQuerySchema = z.object({
  type: z.enum(['BLOG', 'BOOK', 'YOUTUBE', 'PODCAST', 'INSTAGRAM']).optional(),

  category: categoryField.min(1).optional(),

  tags: tagsQuerySchema.optional(),

  search: z.string().trim().min(1).max(150).optional(),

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
  scheduledAt: isoDateTimeWithOffset,
});

export const adminResourceQuerySchema = z.object({
  type: z.enum(['BLOG', 'BOOK', 'YOUTUBE', 'PODCAST', 'INSTAGRAM']).optional(),

  status: z.enum(['DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'SCHEDULED']).optional(),

  category: categoryField.min(1).optional(),

  tags: tagsQuerySchema.optional(),

  search: z.string().trim().min(1).max(150).optional(),

  featured: z.enum(['true', 'false']).optional(),

  page: z
    .string()
    .regex(/^[1-9]\d*$/, 'Page must be a positive integer')
    .refine(value => Number(value) <= 1_000_000, {
      message: 'Page cannot exceed 1000000',
    })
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
});

export const trashResourceQuerySchema = z.object({
  page: z
    .string()
    .regex(/^[1-9]\d*$/, 'Page must be a positive integer')
    .refine(value => Number(value) <= 1_000_000, {
      message: 'Page cannot exceed 1000000',
    })
    .default('1'),

  limit: z
    .string()
    .regex(/^[1-9]\d*$/, 'Limit must be a positive integer')
    .refine(value => Number(value) <= 100, {
      message: 'Limit cannot exceed 100',
    })
    .default('10'),
});

export type CreateResourceInput = z.infer<typeof createResourceSchema>;
