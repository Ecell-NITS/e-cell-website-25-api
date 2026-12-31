import { Request, Response, NextFunction } from 'express';
import { EventStatus, Prisma } from '@prisma/client';
import prisma from '../../../utils/prisma';
import { AppError } from '../../../utils/AppError';
import {
  extractParticipantRecords,
  parseFormConfig,
  validateDynamicRegistration,
} from '../../../utils/events/formEngine';

export const getMyEventRegistrations = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user?.id) {
      return next(new AppError('Authentication required', 401));
    }

    const registrations = await prisma.eventRegistration.findMany({
      where: { leaderUserId: req.user.id },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            posterUrl: true,
            venue: true,
            eventDate: true,
            registrationDeadline: true,
            teamEditDeadline: true,
            allowTeamEdit: true,
            status: true,
            registrationType: true,
            minTeamSize: true,
            maxTeamSize: true,
            formConfig: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({
      status: 'success',
      count: registrations.length,
      data: { registrations },
    });
  } catch (error) {
    return next(error);
  }
};

export const getMyTeamRegistration = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user?.id) {
      return next(new AppError('Authentication required', 401));
    }

    const registrationId = String(req.params.registrationId);
    const registration = await prisma.eventRegistration.findUnique({
      where: { id: registrationId },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            posterUrl: true,
            venue: true,
            eventDate: true,
            registrationDeadline: true,
            teamEditDeadline: true,
            allowTeamEdit: true,
            status: true,
            registrationType: true,
            minTeamSize: true,
            maxTeamSize: true,
            formConfig: true,
          },
        },
      },
    });

    if (!registration) {
      return next(new AppError('Registration not found', 404));
    }

    if (registration.leaderUserId !== req.user.id) {
      return next(
        new AppError('Only the team leader can view/manage this team', 403)
      );
    }

    return res.status(200).json({
      status: 'success',
      data: { registration },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateMyTeamRegistration = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user?.id) {
      return next(new AppError('Authentication required', 401));
    }

    const registrationId = String(req.params.registrationId);
    const existing = await prisma.eventRegistration.findUnique({
      where: { id: registrationId },
      include: { event: true },
    });

    if (!existing) {
      return next(new AppError('Registration not found', 404));
    }

    if (existing.leaderUserId !== req.user.id) {
      return next(
        new AppError('Only the team leader can edit this registration', 403)
      );
    }

    if (existing.status !== 'REGISTERED') {
      return next(
        new AppError('Cancelled registrations cannot be modified', 400)
      );
    }

    const { event } = existing;

    if (!event.allowTeamEdit) {
      return next(new AppError('Team editing is disabled for this event', 400));
    }

    if (event.status !== EventStatus.OPEN) {
      return next(
        new AppError(
          'Event is closed; team details can no longer be edited',
          400
        )
      );
    }

    const effectiveDeadline =
      event.teamEditDeadline ?? event.registrationDeadline;
    if (effectiveDeadline && new Date() > new Date(effectiveDeadline)) {
      return next(
        new AppError('The deadline for editing team details has passed', 400)
      );
    }

    const body =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>)
        : {};

    if (
      typeof body.leaderEmail === 'string' &&
      body.leaderEmail.trim().toLowerCase() !== existing.leaderEmail
    ) {
      return next(
        new AppError('Leader email cannot be changed after registration', 400)
      );
    }

    const formConfig = parseFormConfig(event.formConfig);
    const existingResponses =
      existing.responses && typeof existing.responses === 'object'
        ? (existing.responses as Record<string, unknown>)
        : {};
    const existingTeamMembers = Array.isArray(existing.teamMembers)
      ? (existing.teamMembers as Array<Record<string, unknown>>)
      : [];

    const validation = validateDynamicRegistration({
      registrationType: event.registrationType,
      minTeamSize: event.minTeamSize,
      maxTeamSize: event.maxTeamSize,
      formConfig,
      body,
      fallbackLeader: {
        name: existing.leaderName,
        email: existing.leaderEmail,
        phone: existing.leaderPhone,
      },
      editContext: {
        existingResponses,
        existingTeamName: existing.teamName,
        existingTeamMembers,
      },
    });

    if (!validation.success) {
      return res.status(400).json({
        status: 'error',
        message: 'Validation failed',
        errors: validation.issues,
      });
    }

    const payload = validation.data;
    const participants = extractParticipantRecords(payload, formConfig);
    const phonesToCheck = participants
      .map(p => p.memberPhone)
      .filter((p): p is string => Boolean(p));
    const emailsToCheck = participants
      .map(p => p.memberEmail)
      .filter((e): e is string => Boolean(e));

    const updated = await prisma.$transaction(async tx => {
      if (phonesToCheck.length > 0) {
        const phoneConflict = await tx.eventRegistrationMember.findFirst({
          where: {
            eventId: event.id,
            registrationId: { not: existing.id },
            memberPhone: { in: phonesToCheck },
          },
        });
        if (phoneConflict) {
          throw new AppError(
            `Phone number ${phoneConflict.memberPhone} is already registered in another team`,
            400
          );
        }
      }

      if (emailsToCheck.length > 0) {
        const emailConflict = await tx.eventRegistrationEmail.findFirst({
          where: {
            eventId: event.id,
            registrationId: { not: existing.id },
            email: { in: emailsToCheck },
          },
        });
        if (emailConflict) {
          throw new AppError(
            `Email ${emailConflict.email} is already registered in another team`,
            400
          );
        }
      }

      const saved = await tx.eventRegistration.update({
        where: { id: existing.id },
        data: {
          leaderName: payload.leaderName,
          leaderPhone: payload.leaderPhone,
          teamName: payload.teamName,
          responses: payload.responses as Prisma.InputJsonValue,
          teamMembers: payload.teamMembers as Prisma.InputJsonValue,
        },
      });

      await tx.eventRegistrationMember.deleteMany({
        where: { registrationId: existing.id },
      });
      await tx.eventRegistrationEmail.deleteMany({
        where: { registrationId: existing.id },
      });

      const indexedMembers = participants.filter(
        (p): p is typeof p & { memberPhone: string } => Boolean(p.memberPhone)
      );

      if (indexedMembers.length > 0) {
        await tx.eventRegistrationMember.createMany({
          data: indexedMembers.map(m => ({
            eventId: event.id,
            registrationId: existing.id,
            memberName: m.memberName,
            memberEmail: m.memberEmail,
            memberPhone: m.memberPhone,
            role: m.role,
          })),
        });
      }

      const indexedEmails = participants.filter(
        (p): p is typeof p & { memberEmail: string } => Boolean(p.memberEmail)
      );
      if (indexedEmails.length > 0) {
        await tx.eventRegistrationEmail.createMany({
          data: indexedEmails.map(participant => ({
            eventId: event.id,
            registrationId: existing.id,
            email: participant.memberEmail,
          })),
        });
      }

      return saved;
    });

    return res.status(200).json({
      status: 'success',
      message: 'Team registration updated successfully',
      data: { registration: updated },
    });
  } catch (error) {
    return next(error);
  }
};
