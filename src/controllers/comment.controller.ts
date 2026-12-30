import { createCommentSchema } from '../validators/comment.validators';
import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { isObjectId } from '../utils/params';

import { logger } from '../utils/logger';
export const getApiComments = async (
  req: Request<{ postId: string }>,
  res: Response
) => {
  try {
    const { postId } = req.params;

    if (!isObjectId(postId)) {
      return res.status(400).json({
        message: 'postId is required',
      });
    }

    const comments = await prisma.comment.findMany({
      where: {
        postId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return res.status(200).json({
      message: 'Comments fetched successfully',
      data: comments,
    });
  } catch (error) {
    logger.error(error);
    return res.status(500).json({
      message: 'Internal server error',
    });
  }
};

export const createApiComment = async (
  req: Request<{ Id: string }>,
  res: Response
) => {
  try {
    const { Id } = req.params;

    if (!isObjectId(Id)) {
      return res.status(400).json({ message: 'postId is required' });
    }

    if (!req.user) {
      return res.status(401).json({ message: 'Not authenticated' });
    }

    const { text } = createCommentSchema.parse(req.body);

    // The blog must exist and be published.
    const blog = await prisma.blog.findFirst({
      where: { id: Id, isAccepted: true },
      select: { id: true },
    });
    if (!blog) {
      return res.status(404).json({ message: 'Blog not found' });
    }

    // Author name and picture come from the account, not from the request body.
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        userimg: true,
        picture: true,
      },
    });
    if (!user) {
      return res.status(401).json({ message: 'Account no longer exists' });
    }

    const comment = await prisma.comment.create({
      data: {
        postId: Id,
        text,
        userId: user.id,
        commentAuthor: user.name?.trim() || user.email,
        commentPic: user.userimg || user.picture || '',
      },
    });

    return res.status(201).json({
      message: 'Comment added successfully',
      data: comment,
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'ZodError') {
      return res.status(400).json({
        message: (error as Error & { errors: { message: string }[] }).errors[0]
          ?.message,
      });
    }

    logger.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};
