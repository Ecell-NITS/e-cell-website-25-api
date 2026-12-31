import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../utils/prisma';
import {
  adminBlogCreateSchema,
  adminBlogUpdateSchema,
} from '../validators/adminBlog.validator';

import { logger } from '../utils/logger';
import { isObjectId } from '../utils/params';

function errorMessage(error: unknown, fallback: string) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  ) {
    return 'Blog not found';
  }
  return fallback;
}

function errorStatus(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2025') return 404;
    if (error.code === 'P2002') return 409;
  }
  return 500;
}

/**
 * GET /api/admin/blogs — SUPERADMIN only
 */
export const listBlogs = async (_req: Request, res: Response) => {
  try {
    // Let the database sort the rows instead of sorting in JavaScript.
    const blogs = await prisma.blog.findMany({
      orderBy: { timeStamp: 'desc' },
    });

    return res.status(200).json({ status: 'success', data: blogs });
  } catch (error) {
    logger.error('LIST BLOGS ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch blogs',
    });
  }
};

/**
 * POST /api/admin/blogs — SUPERADMIN only
 */
export const createBlog = async (req: Request, res: Response) => {
  const parsed = adminBlogCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid blog data',
    });
  }

  const data = parsed.data;
  const status = data.status ?? 'published';

  try {
    const blog = await prisma.blog.create({
      data: {
        title: data.title,
        tag: data.tag ?? null,
        intro: data.intro ?? null,
        content: data.content ?? null,
        writerName: data.writerName ?? null,
        writerEmail: data.writerEmail ?? null,
        writerIntro: data.writerIntro ?? null,
        writerPic: data.writerPic ?? null,
        topicPic: data.topicPic ?? null,
        status,
        isAccepted: status === 'published',
        timeStamp: new Date().toISOString(),
        authorId: req.user?.id ?? null,
      },
    });

    return res.status(201).json({ status: 'success', data: blog });
  } catch (error) {
    logger.error('CREATE BLOG ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to create blog',
    });
  }
};

/**
 * PUT /api/admin/blogs/:id — SUPERADMIN only
 */
export const updateBlog = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  if (!isObjectId(id)) {
    return res.status(404).json({
      status: 'error',
      message: 'Blog not found',
    });
  }

  const parsed = adminBlogUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid blog data',
    });
  }

  const data = parsed.data;
  const update: Prisma.BlogUpdateInput = {};

  if (data.title !== undefined) update.title = data.title;
  if (data.tag !== undefined) update.tag = data.tag;
  if (data.intro !== undefined) update.intro = data.intro;
  if (data.content !== undefined) update.content = data.content;
  if (data.writerName !== undefined) update.writerName = data.writerName;
  if (data.writerEmail !== undefined) update.writerEmail = data.writerEmail;
  if (data.writerIntro !== undefined) update.writerIntro = data.writerIntro;
  if (data.writerPic !== undefined) update.writerPic = data.writerPic;
  if (data.topicPic !== undefined) update.topicPic = data.topicPic;
  if (data.status !== undefined) {
    update.status = data.status;
    update.isAccepted = data.status === 'published';
  }

  try {
    const blog = await prisma.blog.update({
      where: { id },
      data: update,
    });

    return res.status(200).json({ status: 'success', data: blog });
  } catch (error) {
    logger.error('UPDATE BLOG ERROR:', error);
    return res.status(errorStatus(error)).json({
      status: 'error',
      message: errorMessage(error, 'Failed to update blog'),
    });
  }
};

/**
 * PATCH /api/admin/blogs/:id/publish — SUPERADMIN only
 */
export const publishBlog = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  if (!isObjectId(id)) {
    return res.status(404).json({
      status: 'error',
      message: 'Blog not found',
    });
  }

  try {
    const blog = await prisma.blog.update({
      where: { id },
      data: { isAccepted: true, status: 'published' },
    });

    return res.status(200).json({ status: 'success', data: blog });
  } catch (error) {
    logger.error('PUBLISH BLOG ERROR:', error);
    return res.status(errorStatus(error)).json({
      status: 'error',
      message: errorMessage(error, 'Failed to publish blog'),
    });
  }
};

/**
 * DELETE /api/admin/blogs/:id — SUPERADMIN only
 */
export const deleteBlog = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  if (!isObjectId(id)) {
    return res.status(404).json({
      status: 'error',
      message: 'Blog not found',
    });
  }

  try {
    await prisma.blog.delete({ where: { id } });

    return res.status(200).json({
      status: 'success',
      message: 'Blog deleted',
    });
  } catch (error) {
    logger.error('DELETE BLOG ERROR:', error);
    return res.status(errorStatus(error)).json({
      status: 'error',
      message: errorMessage(error, 'Failed to delete blog'),
    });
  }
};
