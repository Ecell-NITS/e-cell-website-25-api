import { Request, Response, NextFunction } from 'express';
import ExcelJS from 'exceljs';
import {
  EventRegistrationStatus,
  EventStatus,
  Prisma,
  RegistrationType,
} from '@prisma/client';
import prisma from '../../../utils/prisma';
import { AppError } from '../../../utils/AppError';
import { ensureDefaultTemplates } from '../../../utils/events/defaultTemplates';
import { parseFormConfig } from '../../../utils/events/formEngine';

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function generateUniqueTemplateSlug(base: string): Promise<string> {
  const cleanBase = toSlug(base) || 'template';
  let candidate = cleanBase;
  let counter = 1;
  while (
    await prisma.eventTemplate.findUnique({ where: { slug: candidate } })
  ) {
    candidate = `${cleanBase}-${counter++}`;
  }
  return candidate;
}

async function generateUniqueEventSlug(base: string): Promise<string> {
  const cleanBase = toSlug(base) || 'event';
  let candidate = cleanBase;
  let counter = 1;
  while (await prisma.event.findUnique({ where: { slug: candidate } })) {
    candidate = `${cleanBase}-${counter++}`;
  }
  return candidate;
}

function parseOptionalDate(
  value: string | null | undefined,
  fieldName: string
): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`Invalid date provided for ${fieldName}`, 400);
  }
  return parsed;
}

function validateDeadlineOrder(
  eventDate: Date | null | undefined,
  registrationDeadline: Date | null | undefined
): void {
  if (eventDate && registrationDeadline && registrationDeadline > eventDate) {
    throw new AppError(
      'Registration deadline cannot be after the event date',
      400
    );
  }
}

function sanitizeExcelCell(value: unknown): string {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

// ─── Templates ────────────────────────────────────────────────────

export const getTemplates = async (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    await ensureDefaultTemplates();
    const templates = await prisma.eventTemplate.findMany({
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'desc' }],
    });
    return res.status(200).json({
      status: 'success',
      count: templates.length,
      data: { templates },
    });
  } catch (error) {
    return next(error);
  }
};

export const createTemplate = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const {
      name,
      slug,
      description,
      registrationType,
      minTeamSize,
      maxTeamSize,
      formConfig,
    } = req.body;

    const finalSlug = slug
      ? await generateUniqueTemplateSlug(slug)
      : await generateUniqueTemplateSlug(name);

    const effectiveMin = registrationType === 'SOLO' ? 1 : minTeamSize;
    const effectiveMax = registrationType === 'SOLO' ? 1 : maxTeamSize;

    if (registrationType === 'TEAM' && effectiveMax < 2) {
      return next(
        new AppError('TEAM templates must allow maxTeamSize of at least 2', 400)
      );
    }

    const template = await prisma.eventTemplate.create({
      data: {
        name,
        slug: finalSlug,
        description: description || null,
        isSystem: false,
        registrationType: registrationType as RegistrationType,
        minTeamSize: effectiveMin,
        maxTeamSize: effectiveMax,
        formConfig: formConfig as Prisma.InputJsonValue,
        createdById: req.user?.id || null,
      },
    });

    return res.status(201).json({
      status: 'success',
      message: 'Template created successfully',
      data: { template },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateTemplate = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.eventTemplate.findUnique({ where: { id } });
    if (!existing) {
      return next(new AppError('Template not found', 404));
    }
    if (existing.isSystem) {
      return next(
        new AppError('Default system templates cannot be modified', 400)
      );
    }

    const {
      name,
      description,
      registrationType,
      minTeamSize,
      maxTeamSize,
      formConfig,
    } = req.body;

    const nextType = (registrationType ??
      existing.registrationType) as RegistrationType;
    const isTransitionToTeam =
      existing.registrationType === 'SOLO' && nextType === 'TEAM';
    const nextMin =
      nextType === 'SOLO'
        ? 1
        : (minTeamSize ?? (isTransitionToTeam ? 2 : existing.minTeamSize));
    const nextMax =
      nextType === 'SOLO'
        ? 1
        : (maxTeamSize ??
          (isTransitionToTeam ? Math.max(nextMin, 5) : existing.maxTeamSize));

    if (nextType === 'TEAM' && nextMax < 2) {
      return next(
        new AppError('TEAM templates must allow maxTeamSize of at least 2', 400)
      );
    }

    if (nextMin > nextMax) {
      return next(new AppError('maxTeamSize must be >= minTeamSize', 400));
    }

    const template = await prisma.eventTemplate.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        registrationType: nextType,
        minTeamSize: nextMin,
        maxTeamSize: nextMax,
        ...(formConfig !== undefined && {
          formConfig: formConfig as Prisma.InputJsonValue,
        }),
      },
    });

    return res.status(200).json({
      status: 'success',
      message: 'Template updated successfully',
      data: { template },
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteTemplate = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.eventTemplate.findUnique({ where: { id } });
    if (!existing) {
      return next(new AppError('Template not found', 404));
    }
    if (existing.isSystem) {
      return next(
        new AppError('Default system templates cannot be deleted', 400)
      );
    }

    await prisma.eventTemplate.delete({ where: { id } });
    return res.status(200).json({
      status: 'success',
      message: 'Template deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};

// ─── Events ───────────────────────────────────────────────────────

export const getAdminEvents = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const statusFilter = req.query.status as EventStatus | undefined;
    if (statusFilter && !Object.values(EventStatus).includes(statusFilter)) {
      return next(new AppError('Invalid event status filter', 400));
    }

    const events = await prisma.event.findMany({
      where: statusFilter ? { status: statusFilter } : undefined,
      include: {
        _count: { select: { registrations: true } },
      },
      orderBy: { createdAt: 'desc' },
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

export const getAdminEventById = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        _count: { select: { registrations: true } },
      },
    });
    if (!event) {
      return next(new AppError('Event not found', 404));
    }
    return res.status(200).json({
      status: 'success',
      data: { event },
    });
  } catch (error) {
    return next(error);
  }
};

export const createEvent = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    await ensureDefaultTemplates();

    const {
      title,
      slug,
      tagline,
      description,
      posterUrl,
      venue,
      eventDate,
      registrationDeadline,
      teamEditDeadline,
      otherDeadlines,
      whatsappLink,
      emailSubject,
      emailHtmlTemplate,
      status,
      registrationType,
      minTeamSize,
      maxTeamSize,
      allowTeamEdit,
      templateId,
      formConfig,
      saveAsTemplate,
      newTemplateName,
    } = req.body;

    let baseTemplate = null;
    if (templateId) {
      baseTemplate = await prisma.eventTemplate.findUnique({
        where: { id: templateId },
      });
      if (!baseTemplate) {
        return next(new AppError('Selected template not found', 404));
      }
    }

    const finalRegType = (registrationType ??
      baseTemplate?.registrationType ??
      'TEAM') as RegistrationType;

    const isTransitionFromSoloTemplate =
      baseTemplate?.registrationType === 'SOLO' && finalRegType === 'TEAM';

    const finalMinSize =
      finalRegType === 'SOLO'
        ? 1
        : (minTeamSize ??
          (isTransitionFromSoloTemplate
            ? 2
            : (baseTemplate?.minTeamSize ?? 2)));
    const finalMaxSize =
      finalRegType === 'SOLO'
        ? 1
        : (maxTeamSize ??
          (isTransitionFromSoloTemplate
            ? Math.max(finalMinSize, 5)
            : (baseTemplate?.maxTeamSize ?? 5)));

    if (finalRegType === 'TEAM' && finalMaxSize < 2) {
      return next(
        new AppError('TEAM events must allow maxTeamSize of at least 2', 400)
      );
    }

    if (finalMinSize > finalMaxSize) {
      return next(new AppError('maxTeamSize must be >= minTeamSize', 400));
    }

    const finalFormConfig = formConfig ?? baseTemplate?.formConfig;
    if (!finalFormConfig) {
      return next(new AppError('Event formConfig is required', 400));
    }

    const parsedEventDate = parseOptionalDate(eventDate, 'eventDate');
    const parsedRegDeadline = parseOptionalDate(
      registrationDeadline,
      'registrationDeadline'
    );
    const parsedEditDeadline = parseOptionalDate(
      teamEditDeadline,
      'teamEditDeadline'
    );
    validateDeadlineOrder(parsedEventDate, parsedRegDeadline);

    const defaultEditDeadline =
      parsedEditDeadline !== undefined
        ? parsedEditDeadline
        : (parsedRegDeadline ?? null);

    const finalEventSlug = slug
      ? await generateUniqueEventSlug(slug)
      : await generateUniqueEventSlug(title);

    const newTemplateSlug =
      saveAsTemplate && newTemplateName
        ? await generateUniqueTemplateSlug(newTemplateName)
        : null;

    const result = await prisma.$transaction(async tx => {
      let createdTemplate = null;
      if (saveAsTemplate && newTemplateName && newTemplateSlug) {
        createdTemplate = await tx.eventTemplate.create({
          data: {
            name: newTemplateName,
            slug: newTemplateSlug,
            description: `Custom template created from ${title}`,
            isSystem: false,
            registrationType: finalRegType,
            minTeamSize: finalMinSize,
            maxTeamSize: finalMaxSize,
            formConfig: finalFormConfig as Prisma.InputJsonValue,
            createdById: req.user?.id || null,
          },
        });
      }

      const event = await tx.event.create({
        data: {
          title,
          slug: finalEventSlug,
          tagline: tagline || null,
          description,
          posterUrl: posterUrl || null,
          venue: venue || null,
          eventDate: parsedEventDate ?? null,
          registrationDeadline: parsedRegDeadline ?? null,
          teamEditDeadline: defaultEditDeadline,
          otherDeadlines: otherDeadlines
            ? (otherDeadlines as Prisma.InputJsonValue)
            : null,
          whatsappLink: whatsappLink || null,
          emailSubject: emailSubject || null,
          emailHtmlTemplate: emailHtmlTemplate || null,
          status: (status ?? 'DRAFT') as EventStatus,
          registrationType: finalRegType,
          minTeamSize: finalMinSize,
          maxTeamSize: finalMaxSize,
          allowTeamEdit: allowTeamEdit ?? true,
          templateId: createdTemplate?.id ?? baseTemplate?.id ?? null,
          formConfig: finalFormConfig as Prisma.InputJsonValue,
          createdById: req.user?.id || null,
        },
      });

      return { event, createdTemplate };
    });

    return res.status(201).json({
      status: 'success',
      message: 'Event created successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateEvent = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.event.findUnique({ where: { id } });
    if (!existing) {
      return next(new AppError('Event not found', 404));
    }

    const {
      title,
      tagline,
      description,
      posterUrl,
      venue,
      eventDate,
      registrationDeadline,
      teamEditDeadline,
      otherDeadlines,
      whatsappLink,
      emailSubject,
      emailHtmlTemplate,
      status,
      registrationType,
      minTeamSize,
      maxTeamSize,
      allowTeamEdit,
      formConfig,
    } = req.body;

    const nextRegType = (registrationType ??
      existing.registrationType) as RegistrationType;

    const registrationCount = await prisma.eventRegistration.count({
      where: { eventId: id },
    });

    if (registrationCount > 0) {
      if (
        registrationType !== undefined &&
        registrationType !== existing.registrationType
      ) {
        return next(
          new AppError(
            'Cannot change registrationType after registrations have been received',
            400
          )
        );
      }
      if (maxTeamSize !== undefined && maxTeamSize < existing.maxTeamSize) {
        return next(
          new AppError(
            'Cannot reduce maxTeamSize after registrations have been received',
            400
          )
        );
      }
    }

    const isTransitionToTeam =
      existing.registrationType === 'SOLO' && nextRegType === 'TEAM';
    const nextMin =
      nextRegType === 'SOLO'
        ? 1
        : (minTeamSize ?? (isTransitionToTeam ? 2 : existing.minTeamSize));
    const nextMax =
      nextRegType === 'SOLO'
        ? 1
        : (maxTeamSize ??
          (isTransitionToTeam ? Math.max(nextMin, 5) : existing.maxTeamSize));

    if (nextRegType === 'TEAM' && nextMax < 2) {
      return next(
        new AppError('TEAM events must allow maxTeamSize of at least 2', 400)
      );
    }

    if (nextMin > nextMax) {
      return next(new AppError('maxTeamSize must be >= minTeamSize', 400));
    }

    const parsedEventDate = parseOptionalDate(eventDate, 'eventDate');
    const parsedRegDeadline = parseOptionalDate(
      registrationDeadline,
      'registrationDeadline'
    );
    const parsedEditDeadline = parseOptionalDate(
      teamEditDeadline,
      'teamEditDeadline'
    );

    const effectiveEventDate =
      parsedEventDate !== undefined ? parsedEventDate : existing.eventDate;
    const effectiveRegDeadline =
      parsedRegDeadline !== undefined
        ? parsedRegDeadline
        : existing.registrationDeadline;
    validateDeadlineOrder(effectiveEventDate, effectiveRegDeadline);

    const updated = await prisma.event.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(tagline !== undefined && { tagline }),
        ...(description !== undefined && { description }),
        ...(posterUrl !== undefined && { posterUrl: posterUrl || null }),
        ...(venue !== undefined && { venue }),
        ...(parsedEventDate !== undefined && { eventDate: parsedEventDate }),
        ...(parsedRegDeadline !== undefined && {
          registrationDeadline: parsedRegDeadline,
        }),
        ...(parsedEditDeadline !== undefined && {
          teamEditDeadline: parsedEditDeadline,
        }),
        ...(otherDeadlines !== undefined && {
          otherDeadlines: otherDeadlines
            ? (otherDeadlines as Prisma.InputJsonValue)
            : null,
        }),
        ...(whatsappLink !== undefined && {
          whatsappLink: whatsappLink || null,
        }),
        ...(emailSubject !== undefined && { emailSubject }),
        ...(emailHtmlTemplate !== undefined && { emailHtmlTemplate }),
        ...(status !== undefined && { status: status as EventStatus }),
        registrationType: nextRegType,
        minTeamSize: nextMin,
        maxTeamSize: nextMax,
        ...(allowTeamEdit !== undefined && { allowTeamEdit }),
        ...(formConfig !== undefined && {
          formConfig: formConfig as Prisma.InputJsonValue,
        }),
      },
    });

    return res.status(200).json({
      status: 'success',
      message: 'Event updated successfully',
      data: { event: updated },
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteEvent = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.event.findUnique({ where: { id } });
    if (!existing) {
      return next(new AppError('Event not found', 404));
    }

    await prisma.event.delete({ where: { id } });
    return res.status(200).json({
      status: 'success',
      message: 'Event deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};

// ─── Registrations & Export ───────────────────────────────────────

export const getEventRegistrations = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);
    const search =
      typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const statusParam =
      typeof req.query.status === 'string'
        ? req.query.status.toUpperCase()
        : undefined;

    if (
      statusParam &&
      !Object.values(EventRegistrationStatus).includes(
        statusParam as EventRegistrationStatus
      )
    ) {
      return next(new AppError('Invalid registration status filter', 400));
    }

    const parsedPage = Number.parseInt(String(req.query.page ?? '1'), 10);
    const parsedLimit = Number.parseInt(String(req.query.limit ?? '20'), 10);
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 100)
        : 20;
    const skip = (page - 1) * limit;

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) {
      return next(new AppError('Event not found', 404));
    }

    const where: Prisma.EventRegistrationWhereInput = {
      eventId: id,
      ...(statusParam && {
        status: statusParam as EventRegistrationStatus,
      }),
      ...(search && {
        OR: [
          { leaderName: { contains: search, mode: 'insensitive' } },
          { leaderEmail: { contains: search, mode: 'insensitive' } },
          { leaderPhone: { contains: search, mode: 'insensitive' } },
          { teamName: { contains: search, mode: 'insensitive' } },
          {
            members: {
              some: {
                OR: [
                  { memberName: { contains: search, mode: 'insensitive' } },
                  { memberPhone: { contains: search, mode: 'insensitive' } },
                  { memberEmail: { contains: search, mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      }),
    };

    const [registrations, total] = await Promise.all([
      prisma.eventRegistration.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.eventRegistration.count({ where }),
    ]);

    return res.status(200).json({
      status: 'success',
      count: registrations.length,
      data: {
        event: {
          id: event.id,
          title: event.title,
          slug: event.slug,
          registrationType: event.registrationType,
          formConfig: event.formConfig,
        },
        registrations,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteEventRegistration = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const eventId = String(req.params.id);
    const registrationId = String(req.params.registrationId);

    const existing = await prisma.eventRegistration.findFirst({
      where: { id: registrationId, eventId },
    });
    if (!existing) {
      return next(new AppError('Registration not found for this event', 404));
    }

    await prisma.eventRegistration.delete({ where: { id: registrationId } });
    return res.status(200).json({
      status: 'success',
      message: 'Registration deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};

export const exportEventRegistrations = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);
    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) {
      return next(new AppError('Event not found', 404));
    }

    const registrations = await prisma.eventRegistration.findMany({
      where: { eventId: id },
      orderBy: { createdAt: 'asc' },
    });

    const formConfig = parseFormConfig(event.formConfig);
    const maxMembers = registrations.reduce((max, reg) => {
      const members = Array.isArray(reg.teamMembers) ? reg.teamMembers : [];
      return Math.max(max, members.length);
    }, 0);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Registrations');

    const columns: Partial<ExcelJS.Column>[] = [
      { header: 'Registration ID', key: 'id', width: 26 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Registered At', key: 'createdAt', width: 22 },
      ...(event.registrationType === 'TEAM'
        ? [{ header: 'Team Name', key: 'teamName', width: 24 }]
        : []),
      { header: 'Leader Name', key: 'leaderName', width: 24 },
      { header: 'Leader Email', key: 'leaderEmail', width: 30 },
      { header: 'Leader Phone', key: 'leaderPhone', width: 16 },
    ];

    for (const field of formConfig.fields) {
      columns.push({
        header: field.label,
        key: `resp_${field.key}`,
        width: 24,
      });
    }

    for (let i = 0; i < maxMembers; i++) {
      for (const mf of formConfig.memberFields) {
        columns.push({
          header: `Member ${i + 1} - ${mf.label}`,
          key: `member_${i}_${mf.key}`,
          width: 22,
        });
      }
    }

    worksheet.columns = columns;

    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true };

    for (const reg of registrations) {
      const responses =
        reg.responses && typeof reg.responses === 'object'
          ? (reg.responses as Record<string, unknown>)
          : {};
      const members = Array.isArray(reg.teamMembers)
        ? (reg.teamMembers as Array<Record<string, unknown>>)
        : [];

      const row: Record<string, unknown> = {
        id: reg.id,
        status: reg.status,
        createdAt: reg.createdAt.toISOString(),
        teamName: sanitizeExcelCell(reg.teamName),
        leaderName: sanitizeExcelCell(reg.leaderName),
        leaderEmail: sanitizeExcelCell(reg.leaderEmail),
        leaderPhone: sanitizeExcelCell(reg.leaderPhone),
      };

      for (const field of formConfig.fields) {
        row[`resp_${field.key}`] = sanitizeExcelCell(responses[field.key]);
      }

      for (let i = 0; i < maxMembers; i++) {
        const member = members[i] ?? {};
        for (const mf of formConfig.memberFields) {
          row[`member_${i}_${mf.key}`] = sanitizeExcelCell(member[mf.key]);
        }
      }

      worksheet.addRow(row);
    }

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${event.slug}-registrations.xlsx"`
    );

    await workbook.xlsx.write(res);
    return res.end();
  } catch (error) {
    return next(error);
  }
};
