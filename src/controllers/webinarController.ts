import { Request, Response } from 'express';
import { Prisma, WebinarStatus } from '@prisma/client';
import prisma from '../utils/prisma';
import {
  webinarCreateSchema,
  webinarUpdateSchema,
} from '../validators/webinar.validator';

import { logger } from '../utils/logger';
import { isObjectId } from '../utils/params';

function errorMessage(error: unknown, fallback: string) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  ) {
    return 'Webinar not found';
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
 * GET /api/webinars — ADMIN, SUPERADMIN
 */
export const listWebinars = async (_req: Request, res: Response) => {
  try {
    const webinars = await prisma.webinar.findMany({
      orderBy: { date: 'desc' },
    });

    return res.status(200).json({ status: 'success', data: webinars });
  } catch (error) {
    logger.error('LIST WEBINARS ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch webinars',
    });
  }
};

/**
 * POST /api/webinars — ADMIN, SUPERADMIN
 */
export const createWebinar = async (req: Request, res: Response) => {
  const parsed = webinarCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid webinar data',
    });
  }

  const data = parsed.data;

  try {
    const webinar = await prisma.webinar.create({
      data: {
        title: data.title,
        description: data.description ?? null,
        date: new Date(data.date),
        time: data.time ?? null,
        venue: data.venue ?? null,
        speaker: data.speaker ?? null,
        link: data.link ?? null,
        tags: data.tags ?? [],
        coverImage: data.coverImage ?? null,
        registered: data.registered ?? 0,
        status: (data.status ?? WebinarStatus.DRAFT) as WebinarStatus,
      },
    });

    return res.status(201).json({ status: 'success', data: webinar });
  } catch (error) {
    logger.error('CREATE WEBINAR ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to create webinar',
    });
  }
};

/**
 * PUT /api/webinars/:id — ADMIN, SUPERADMIN
 */
export const updateWebinar = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  if (!isObjectId(id)) {
    return res.status(404).json({
      status: 'error',
      message: 'Webinar not found',
    });
  }

  const parsed = webinarUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid webinar data',
    });
  }

  const data = parsed.data;
  const update: Prisma.WebinarUpdateInput = {};

  if (data.title !== undefined) update.title = data.title;
  if (data.description !== undefined) update.description = data.description;
  if (data.date !== undefined) update.date = new Date(data.date);
  if (data.time !== undefined) update.time = data.time;
  if (data.venue !== undefined) update.venue = data.venue;
  if (data.speaker !== undefined) update.speaker = data.speaker;
  if (data.link !== undefined) update.link = data.link;
  if (data.tags !== undefined) update.tags = data.tags;
  if (data.coverImage !== undefined) update.coverImage = data.coverImage;
  if (data.registered !== undefined) update.registered = data.registered;
  if (data.status !== undefined) update.status = data.status as WebinarStatus;

  try {
    const webinar = await prisma.webinar.update({
      where: { id },
      data: update,
    });

    return res.status(200).json({ status: 'success', data: webinar });
  } catch (error) {
    logger.error('UPDATE WEBINAR ERROR:', error);
    return res.status(errorStatus(error)).json({
      status: 'error',
      message: errorMessage(error, 'Failed to update webinar'),
    });
  }
};

/**
 * PATCH /api/webinars/:id/close — ADMIN, SUPERADMIN
 */
export const closeWebinar = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  if (!isObjectId(id)) {
    return res.status(404).json({
      status: 'error',
      message: 'Webinar not found',
    });
  }

  try {
    const webinar = await prisma.webinar.update({
      where: { id },
      data: { status: WebinarStatus.CLOSED },
    });

    return res.status(200).json({ status: 'success', data: webinar });
  } catch (error) {
    logger.error('CLOSE WEBINAR ERROR:', error);
    return res.status(errorStatus(error)).json({
      status: 'error',
      message: errorMessage(error, 'Failed to close registration'),
    });
  }
};

/**
 * DELETE /api/webinars/:id — ADMIN, SUPERADMIN
 */
export const deleteWebinar = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  if (!isObjectId(id)) {
    return res.status(404).json({
      status: 'error',
      message: 'Webinar not found',
    });
  }

  try {
    await prisma.webinar.delete({ where: { id } });

    return res.status(200).json({
      status: 'success',
      message: 'Webinar deleted',
    });
  } catch (error) {
    logger.error('DELETE WEBINAR ERROR:', error);
    return res.status(errorStatus(error)).json({
      status: 'error',
      message: errorMessage(error, 'Failed to delete webinar'),
    });
  }
};
