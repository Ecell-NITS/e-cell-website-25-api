import { createCommentSchema } from '../validators/comment.validators';
import { Request, Response } from 'express';
import prisma from '../utils/prisma';

export const getApiComments = async (
  req: Request<{ postId: string }>,
  res: Response
) => {
  try {
    const { postId } = req.params;

    if (!postId) {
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
    console.error(error);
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

    if (!Id) {
      return res.status(400).json({ message: 'postId is required' });
    }

    if (!req.user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const validatedData = createCommentSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { name: true, email: true, picture: true, userimg: true },
    });

    if (!user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const comment = await prisma.comment.create({
      data: {
        postId: Id,
        ...validatedData,
        commentAuthor: user.name?.trim() || user.email || 'E-Cell User',
        commentPic: user.picture || user.userimg || '',
        userId: req.user.id,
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
          .message,
      });
    }

    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};
