import { Request, Response, NextFunction } from 'express';
import { EventStatus, Prisma } from '@prisma/client';
import prisma from '../../../utils/prisma';
import { AppError } from '../../../utils/AppError';
import { sendEmail } from '../../../utils/email';
import {
  extractParticipantRecords,
  parseFormConfig,
  validateDynamicRegistration,
} from '../../../utils/events/formEngine';
import { buildEventConfirmationEmail } from '../../../utils/events/eventEmail';

export const getPublicEvents = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const requestedStatus =
      typeof req.query.status === 'string'
        ? req.query.status.toUpperCase()
        : undefined;

    const allowedStatuses: EventStatus[] = [
      EventStatus.OPEN,
      EventStatus.CLOSED,
    ];
    const whereStatus: EventStatus | { in: EventStatus[] } =
      requestedStatus &&
      allowedStatuses.includes(requestedStatus as EventStatus)
        ? (requestedStatus as EventStatus)
        : { in: allowedStatuses };

    const events = await prisma.event.findMany({
      where: { status: whereStatus },
      select: {
        id: true,
        title: true,
        slug: true,
        tagline: true,
        description: true,
        posterUrl: true,
        venue: true,
        eventDate: true,
        registrationDeadline: true,
        teamEditDeadline: true,
        otherDeadlines: true,
        status: true,
        registrationType: true,
        minTeamSize: true,
        maxTeamSize: true,
        allowTeamEdit: true,
        formConfig: true,
        createdAt: true,
        _count: { select: { registrations: true } },
      },
      orderBy: [{ eventDate: 'asc' }, { createdAt: 'desc' }],
    });

    return res.status(200).json({
      status: 'success',
      count: events.length,
      data: { events },
    });
  } catch (error) {
    return next(error);
  }
};

export const getPublicEventBySlug = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const slug = String(req.params.slug);
    const event = await prisma.event.findUnique({
      where: { slug },
      select: {
        id: true,
        title: true,
        slug: true,
        tagline: true,
        description: true,
        posterUrl: true,
        venue: true,
        eventDate: true,
        registrationDeadline: true,
        teamEditDeadline: true,
        otherDeadlines: true,
        status: true,
        registrationType: true,
        minTeamSize: true,
        maxTeamSize: true,
        allowTeamEdit: true,
        formConfig: true,
        createdAt: true,
        _count: { select: { registrations: true } },
      },
    });

    if (
      !event ||
      event.status === EventStatus.DRAFT ||
      event.status === EventStatus.ARCHIVED
    ) {
      return next(new AppError('Event not found', 404));
    }

    let myRegistration = null;
    if (req.user?.id) {
      myRegistration = await prisma.eventRegistration.findUnique({
        where: {
          eventId_leaderUserId: {
            eventId: event.id,
            leaderUserId: req.user.id,
          },
        },
      });
    }

    return res.status(200).json({
      status: 'success',
      data: { event, myRegistration },
    });
  } catch (error) {
    return next(error);
  }
};

export const registerForEvent = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user?.id || !req.user?.email) {
      return next(new AppError('Authentication required to register', 401));
    }

    const slug = String(req.params.slug);
    const event = await prisma.event.findUnique({ where: { slug } });

    if (
      !event ||
      event.status === EventStatus.DRAFT ||
      event.status === EventStatus.ARCHIVED
    ) {
      return next(new AppError('Event not found', 404));
    }

    if (event.status !== EventStatus.OPEN) {
      return next(
        new AppError('Registrations are currently closed for this event', 400)
      );
    }

    if (
      event.registrationDeadline &&
      new Date() > new Date(event.registrationDeadline)
    ) {
      return next(
        new AppError('Registration deadline for this event has passed', 400)
      );
    }

    const formConfig = parseFormConfig(event.formConfig);
    const body =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>)
        : {};

    if (
      typeof body.leaderEmail === 'string' &&
      body.leaderEmail.trim().toLowerCase() !==
        req.user.email.trim().toLowerCase()
    ) {
      return next(
        new AppError(
          'Leader email must match the authenticated account email',
          400
        )
      );
    }
    body.leaderEmail = req.user.email.trim().toLowerCase();

    const validation = validateDynamicRegistration({
      registrationType: event.registrationType,
      minTeamSize: event.minTeamSize,
      maxTeamSize: event.maxTeamSize,
      formConfig,
      body,
      fallbackLeader: {
        name: req.user.name,
        email: req.user.email,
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

    const registration = await prisma.$transaction(async tx => {
      const existingLeader = await tx.eventRegistration.findFirst({
        where: {
          eventId: event.id,
          OR: [
            { leaderUserId: req.user!.id },
            { leaderEmail: payload.leaderEmail },
          ],
        },
      });

      if (existingLeader) {
        throw new AppError('You have already registered for this event', 400);
      }

      if (phonesToCheck.length > 0) {
        const phoneConflict = await tx.eventRegistrationMember.findFirst({
          where: {
            eventId: event.id,
            memberPhone: { in: phonesToCheck },
          },
        });
        if (phoneConflict) {
          throw new AppError(
            `Phone number ${phoneConflict.memberPhone} is already registered for this event`,
            400
          );
        }
      }

      if (emailsToCheck.length > 0) {
        const emailConflict = await tx.eventRegistrationEmail.findFirst({
          where: {
            eventId: event.id,
            email: { in: emailsToCheck },
          },
        });
        if (emailConflict) {
          throw new AppError(
            `Email ${emailConflict.email} is already registered for this event`,
            400
          );
        }
      }

      const created = await tx.eventRegistration.create({
        data: {
          eventId: event.id,
          leaderUserId: req.user!.id,
          leaderName: payload.leaderName,
          leaderEmail: payload.leaderEmail,
          leaderPhone: payload.leaderPhone,
          teamName: payload.teamName,
          status: 'REGISTERED',
          responses: payload.responses as Prisma.InputJsonValue,
          teamMembers: payload.teamMembers as Prisma.InputJsonValue,
        },
      });

      const indexedMembers = participants.filter(
        (p): p is typeof p & { memberPhone: string } => Boolean(p.memberPhone)
      );

      if (indexedMembers.length > 0) {
        await tx.eventRegistrationMember.createMany({
          data: indexedMembers.map(m => ({
            eventId: event.id,
            registrationId: created.id,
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
            registrationId: created.id,
            email: participant.memberEmail,
          })),
        });
      }

      return created;
    });

    // Non-blocking Brevo confirmation email
    const emailPayload = buildEventConfirmationEmail({
      eventTitle: event.title,
      leaderName: payload.leaderName,
      teamName: payload.teamName,
      whatsappLink: event.whatsappLink,
      customSubject: event.emailSubject,
      customHtmlTemplate: event.emailHtmlTemplate,
    });

    try {
      await sendEmail({
        email: payload.leaderEmail,
        subject: emailPayload.subject,
        message: emailPayload.text,
        html: emailPayload.html,
      });
    } catch (emailErr) {
      console.error(
        `Error sending confirmation email for event ${event.slug}:`,
        emailErr
      );
    }

    return res.status(201).json({
      status: 'success',
      message: 'Registration submitted successfully!',
      data: { registration },
    });
  } catch (error) {
    return next(error);
  }
};
