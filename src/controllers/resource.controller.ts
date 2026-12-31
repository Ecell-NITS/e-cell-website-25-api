import { Request, Response, NextFunction } from 'express';
import prisma from '../utils/prisma';
import {
  createResourceSchema,
  updateResourceSchemas,
  updateResourceStatusSchema,
  updateResourceFeaturedSchema,
  scheduleResourceSchema,
  publicResourceQuerySchema,
  adminResourceQuerySchema,
  trashResourceQuerySchema,
} from '../validators/resource.validator';

import type { Prisma } from '@prisma/client';
const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const publicResourceListSelect = {
  id: true,
  title: true,
  description: true,
  type: true,
  url: true,
  thumbnailUrl: true,

  category: true,
  tags: true,

  // Book
  authorName: true,
  isbn: true,
  publisher: true,
  publicationYear: true,

  // YouTube
  channelName: true,

  // Podcast
  showName: true,
  hostName: true,
  episodeNumber: true,
  durationSeconds: true,

  // Instagram
  accountName: true,

  // Public information
  isFeatured: true,
  publishedAt: true,
  createdAt: true,
};

const publicResourceSelect = {
  ...publicResourceListSelect,
  content: true,
};

const adminResourceListSelect = {
  id: true,
  title: true,
  description: true,
  type: true,
  url: true,
  thumbnailUrl: true,

  category: true,
  tags: true,

  // Book
  authorName: true,
  isbn: true,
  publisher: true,
  publicationYear: true,

  // YouTube
  channelName: true,

  // Podcast
  showName: true,
  hostName: true,
  episodeNumber: true,
  durationSeconds: true,

  // Instagram
  accountName: true,

  // Administration
  isFeatured: true,
  status: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  publishedAt: true,
  scheduledAt: true,
  isDeleted: true,
  deletedAt: true,
};

export const createResource = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const parsedData = createResourceSchema.safeParse(req.body);

    if (!parsedData.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource data',
        errors: parsedData.error.issues,
      });
    }

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const data = parsedData.data;

    let status: 'DRAFT' | 'SCHEDULED' = 'DRAFT';
    let scheduledAt: Date | null = null;

    if (data.scheduledAt) {
      scheduledAt = new Date(data.scheduledAt);

      if (
        Number.isNaN(scheduledAt.getTime()) ||
        scheduledAt.getTime() <= Date.now()
      ) {
        return res.status(400).json({
          success: false,
          message: 'Scheduled publication time must be in the future',
        });
      }

      status = 'SCHEDULED';
    }

    const resourceData = { ...data };
    delete resourceData.scheduledAt;

    const resource = await prisma.resource.create({
      data: {
        ...resourceData,
        createdById: req.user.id,
        status,
        scheduledAt,
        isFeatured: false,
        tagsNormalized: (data.tags ?? []).map(tag => tag.trim().toLowerCase()),
      },
    });

    return res.status(201).json({
      success: true,
      message:
        status === 'SCHEDULED'
          ? 'Resource scheduled successfully'
          : 'Resource created successfully',
      resource,
    });
  } catch (error) {
    next(error);
  }
};

export const getResources = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    // 1. Validate query parameters
    const parsedQuery = adminResourceQuerySchema.safeParse(req.query);

    if (!parsedQuery.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid query parameters',
        errors: parsedQuery.error.issues,
      });
    }

    const {
      type,
      status,
      category,
      search,
      featured,
      tags,
      page,
      limit,
      sortBy,
      order,
    } = parsedQuery.data;

    // 2. Convert pagination values
    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    // 3. Build type-safe Prisma filters
    const where: Prisma.ResourceWhereInput = {
      isDeleted: false,
      ...(tags && {
        tagsNormalized: { hasSome: tags.map(tag => tag.toLowerCase()) },
      }),
      ...(type && { type }),
      ...(status && { status }),
      ...(category && { category: { equals: category, mode: 'insensitive' } }),

      ...(featured !== undefined && {
        isFeatured: featured === 'true',
      }),

      ...(search && {
        title: {
          contains: escapeRegex(search),
          mode: 'insensitive',
        },
      }),
    };

    // 4. Build sorting configuration
    const orderBy: Prisma.ResourceOrderByWithRelationInput = {
      [sortBy]: order,
    };

    // 5. Fetch resources and total count
    const [resources, total] = await Promise.all([
      prisma.resource.findMany({
        where,
        select: adminResourceListSelect,
        skip: (pageNumber - 1) * limitNumber,
        take: limitNumber,
        orderBy,
      }),

      prisma.resource.count({ where }),
    ]);

    // 6. Return response
    return res.status(200).json({
      success: true,
      resources,
      pagination: {
        total,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getDeletedResources = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    // Validate trash query parameters
    const parsedQuery = trashResourceQuerySchema.safeParse(req.query);

    if (!parsedQuery.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid query parameters',
        errors: parsedQuery.error.issues,
      });
    }

    const { page, limit } = parsedQuery.data;

    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    const where: Prisma.ResourceWhereInput = {
      isDeleted: true,
    };

    const [resources, total] = await Promise.all([
      prisma.resource.findMany({
        where,
        select: adminResourceListSelect,
        skip: (pageNumber - 1) * limitNumber,
        take: limitNumber,
        orderBy: {
          deletedAt: 'desc',
        },
      }),

      prisma.resource.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      resources,
      pagination: {
        total,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getResourceById = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource ID',
      });
    }

    const resource = await prisma.resource.findUnique({
      where: { id, isDeleted: false },
    });

    if (!resource) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found',
      });
    }

    return res.status(200).json({
      success: true,
      resource,
    });
  } catch (error) {
    next(error);
  }
};

export const updateResource = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    // 1. Validate MongoDB ObjectId
    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource ID',
      });
    }

    // 2. Check whether the resource exists
    const existingResource = await prisma.resource.findUnique({
      where: { id },
    });

    if (!existingResource || existingResource.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found',
      });
    }

    // 3. Select the correct schema based on existing resource type
    const schema = updateResourceSchemas[existingResource.type];

    // 4. Validate the incoming update data
    const parsedData = schema.safeParse(req.body);

    if (!parsedData.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource data',
        errors: parsedData.error.issues,
      });
    }

    const updateData = {
      ...parsedData.data,
      ...(parsedData.data.tags !== undefined && {
        tagsNormalized: parsedData.data.tags.map(tag =>
          tag.trim().toLowerCase()
        ),
      }),
    };

    // 5. Atomically update only if the resource is not deleted
    const result = await prisma.resource.updateMany({
      where: {
        id,
        isDeleted: false,
      },
      data: updateData,
    });

    // 6. Handle concurrent deletion
    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found or has been deleted',
      });
    }

    // 7. Fetch the updated resource
    const updatedResource = await prisma.resource.findUnique({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: 'Resource updated successfully',
      resource: updatedResource,
    });
  } catch (error) {
    next(error);
  }
};

export const updateResourceStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource ID',
      });
    }

    const parsedData = updateResourceStatusSchema.safeParse(req.body);

    if (!parsedData.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status',
        errors: parsedData.error.issues,
      });
    }

    const existingResource = await prisma.resource.findUnique({
      where: { id },
    });

    if (!existingResource || existingResource.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found',
      });
    }

    const newStatus = parsedData.data.status;

    const result = await prisma.resource.updateMany({
      where: {
        id,
        isDeleted: false,
      },
      data: {
        status: newStatus,
        publishedAt:
          newStatus === 'PUBLISHED'
            ? (existingResource.publishedAt ?? new Date())
            : existingResource.publishedAt,
        scheduledAt: null,
        isFeatured:
          newStatus === 'PUBLISHED' && existingResource.status === 'PUBLISHED'
            ? existingResource.isFeatured
            : false,
      },
    });

    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found or has been deleted',
      });
    }

    const updatedResource = await prisma.resource.findUnique({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: `Resource status updated to ${newStatus}`,
      resource: updatedResource,
    });
  } catch (error) {
    next(error);
  }
};

export const updateResourceFeatured = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource ID',
      });
    }

    const parsedData = updateResourceFeaturedSchema.safeParse(req.body);

    if (!parsedData.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid featured value',
        errors: parsedData.error.issues,
      });
    }

    const { isFeatured } = parsedData.data;

    const existingResource = await prisma.resource.findUnique({
      where: { id },
    });

    if (!existingResource || existingResource.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found',
      });
    }

    if (isFeatured && existingResource.status !== 'PUBLISHED') {
      return res.status(400).json({
        success: false,
        message: 'Only published resources can be featured',
      });
    }

    const where: Prisma.ResourceWhereInput = {
      id,
      isDeleted: false,
      ...(isFeatured ? { status: 'PUBLISHED' } : {}),
    };

    const result = await prisma.resource.updateMany({
      where,
      data: {
        isFeatured,
      },
    });

    if (result.count === 0) {
      return res.status(isFeatured ? 409 : 404).json({
        success: false,
        message: isFeatured
          ? 'Resource status changed. Only published resources can be featured.'
          : 'Resource not found or has been deleted',
      });
    }

    const updatedResource = await prisma.resource.findUnique({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: isFeatured
        ? 'Resource featured successfully'
        : 'Resource removed from featured resources',
      resource: updatedResource,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteResource = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    // Validate MongoDB ObjectId
    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource ID',
      });
    }

    // Atomically soft-delete the resource
    const result = await prisma.resource.updateMany({
      where: {
        id,
        isDeleted: false,
      },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
      },
    });

    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found or already deleted',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Resource deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const restoreResource = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    // Validate MongoDB ObjectId
    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource ID',
      });
    }

    // Check whether the resource exists
    const existingResource = await prisma.resource.findUnique({
      where: { id },
    });

    if (!existingResource) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found',
      });
    }

    if (!existingResource.isDeleted) {
      return res.status(400).json({
        success: false,
        message: 'Resource is not deleted',
      });
    }

    // Restore resource
    const restoredResource = await prisma.resource.updateMany({
      where: {
        id,
        isDeleted: true,
      },
      data: {
        isDeleted: false,
        deletedAt: null,
        status: 'DRAFT',
        isFeatured: false,
        scheduledAt: null,
        publishedAt: null,
      },
    });

    if (restoredResource.count === 0) {
      return res.status(409).json({
        success: false,
        message: 'Resource status changed. Please refresh and try again.',
      });
    }

    const resource = await prisma.resource.findUnique({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: 'Resource restored successfully',
      resource,
    });
  } catch (error) {
    next(error);
  }
};

export const getPublicResources = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    // 1. Validate query parameters
    const parsedQuery = publicResourceQuerySchema.safeParse(req.query);

    if (!parsedQuery.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid query parameters',
        errors: parsedQuery.error.issues,
      });
    }

    const { type, category, search, featured, tags, page, limit } =
      parsedQuery.data;

    // 2. Convert pagination values
    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    // 3. Build a type-safe Prisma filter
    const where: Prisma.ResourceWhereInput = {
      status: 'PUBLISHED',
      isDeleted: false,

      ...(type && { type }),
      ...(tags && {
        tagsNormalized: { hasSome: tags.map(tag => tag.toLowerCase()) },
      }),
      ...(category && { category: { equals: category, mode: 'insensitive' } }),

      ...(featured !== undefined && {
        isFeatured: featured === 'true',
      }),

      ...(search && {
        title: {
          contains: escapeRegex(search),
          mode: 'insensitive',
        },
      }),
    };

    // 4. Fetch resources and total count together
    const [resources, total] = await Promise.all([
      prisma.resource.findMany({
        where,
        select: publicResourceListSelect,
        skip: (pageNumber - 1) * limitNumber,
        take: limitNumber,
        orderBy: {
          publishedAt: 'desc',
        },
      }),

      prisma.resource.count({ where }),
    ]);

    // 5. Return response
    return res.status(200).json({
      success: true,
      resources,
      pagination: {
        total,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPublicResourceById = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource ID',
      });
    }

    const resource = await prisma.resource.findFirst({
      where: {
        id,
        status: 'PUBLISHED',
        isDeleted: false,
      },
      select: publicResourceSelect,
    });

    if (!resource) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found',
      });
    }

    return res.status(200).json({
      success: true,
      resource,
    });
  } catch (error) {
    next(error);
  }
};

export const scheduleResource = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    // Validate MongoDB ObjectId
    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource ID',
      });
    }

    // Validate request body
    const parsedData = scheduleResourceSchema.safeParse(req.body);

    if (!parsedData.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid scheduling data',
        errors: parsedData.error.issues,
      });
    }

    const scheduledAt = new Date(parsedData.data.scheduledAt);

    // Ensure scheduled time is in the future
    if (scheduledAt.getTime() <= Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Scheduled time must be in the future',
      });
    }

    // Find resource
    const existingResource = await prisma.resource.findUnique({
      where: { id },
    });

    if (!existingResource || existingResource.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found',
      });
    }

    // Don't schedule an already published resource
    if (existingResource.status === 'PUBLISHED') {
      return res.status(400).json({
        success: false,
        message: 'Unpublish the resource before scheduling it',
      });
    }

    // Schedule or reschedule
    const updatedResource = await prisma.resource.updateMany({
      where: {
        id,
        isDeleted: false,
        status: {
          not: 'PUBLISHED',
        },
      },
      data: {
        status: 'SCHEDULED',
        scheduledAt,
      },
    });

    if (updatedResource.count === 0) {
      return res.status(409).json({
        success: false,
        message: 'Resource status changed. Please refresh and try again.',
      });
    }

    const resource = await prisma.resource.findUnique({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: 'Resource scheduled successfully',
      resource,
    });
  } catch (error) {
    next(error);
  }
};

export const cancelResourceSchedule = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resource ID',
      });
    }

    const existingResource = await prisma.resource.findUnique({
      where: { id },
    });

    if (!existingResource || existingResource.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found',
      });
    }

    if (existingResource.status !== 'SCHEDULED') {
      return res.status(400).json({
        success: false,
        message: 'Only scheduled resources can be cancelled',
      });
    }

    const updatedResource = await prisma.resource.updateMany({
      where: {
        id,
        status: 'SCHEDULED',
        isDeleted: false,
      },
      data: {
        status: 'DRAFT',
        scheduledAt: null,
      },
    });

    if (updatedResource.count === 0) {
      return res.status(409).json({
        success: false,
        message: 'Resource status changed. Please refresh and try again.',
      });
    }

    const resource = await prisma.resource.findUnique({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: 'Resource schedule cancelled successfully',
      resource,
    });
  } catch (error) {
    next(error);
  }
};
