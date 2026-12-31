import { prisma } from '../prisma/client';
import { Prisma } from '@prisma/client';

export interface CreateDraftCampaignInput {
  subject: string;
  html: string;
  segment?: unknown;
  createdBy?: string;
}

export const createDraftCampaign = async (input: CreateDraftCampaignInput) => {
  const campaign = await prisma.emailCampaign.create({
    data: {
      subject: input.subject,
      html: input.html,
      segment: (input.segment ?? {}) as Prisma.InputJsonValue,
      status: 'DRAFT',
      total: 0,
      sentCount: 0,
      failedCount: 0,
      createdBy: input.createdBy ?? null,
    },
  });
  return campaign;
};

export const getCampaignById = async (id: string) => {
  return prisma.emailCampaign.findUnique({ where: { id } });
};

export const listCampaigns = async () => {
  return prisma.emailCampaign.findMany({ orderBy: { createdAt: 'desc' } });
};

export const updateCampaignStatus = async (
  id: string,
  status: string,
  extra?: {
    total?: number;
    sentCount?: number;
    failedCount?: number;
    finishedAt?: Date | null;
  }
) => {
  return prisma.emailCampaign.update({
    where: { id },
    data: {
      status,
      ...(extra?.total !== undefined ? { total: extra.total } : {}),
      ...(extra?.sentCount !== undefined ? { sentCount: extra.sentCount } : {}),
      ...(extra?.failedCount !== undefined
        ? { failedCount: extra.failedCount }
        : {}),
      ...(extra?.finishedAt !== undefined
        ? { finishedAt: extra.finishedAt }
        : {}),
    },
  });
};

/** Update only the counts. Does not change the status.
 * Why: a cancel can arrive while a batch is still sending. A progress
 * update must not overwrite CANCELLED back to SENDING.
 */
export const updateCampaignProgress = async (
  id: string,
  sentCount: number,
  failedCount: number
) => {
  return prisma.emailCampaign.update({
    where: { id },
    data: { sentCount, failedCount },
  });
};

/** Newest log row per email address. Retries add rows, so this keeps
 * only the latest result for each address.
 */
const latestLogsByEmail = async (campaignId: string) => {
  const logs = await prisma.emailLog.findMany({
    where: { campaignId },
    orderBy: { createdAt: 'desc' },
  });
  const latest = new Map<string, (typeof logs)[number]>();
  for (const log of logs) {
    const key = log.email.toLowerCase();
    if (!latest.has(key)) latest.set(key, log);
  }
  return [...latest.values()];
};

/** Addresses whose newest log row is FAILED. */
export const getFailedEmails = async (
  campaignId: string
): Promise<string[]> => {
  const latest = await latestLogsByEmail(campaignId);
  return latest.filter(log => log.status === 'FAILED').map(log => log.email);
};

/** Campaign plus log counts by status and the failed list. */
export const getCampaignDetail = async (id: string) => {
  const campaign = await prisma.emailCampaign.findUnique({ where: { id } });
  if (!campaign) return null;

  const latest = await latestLogsByEmail(id);
  const counts = { SENT: 0, FAILED: 0, SKIPPED: 0 };
  const failed: {
    email: string;
    error: string | null;
    createdAt: Date;
  }[] = [];

  for (const log of latest) {
    if (log.status === 'SENT') counts.SENT++;
    else if (log.status === 'FAILED') {
      counts.FAILED++;
      failed.push({
        email: log.email,
        error: log.error ?? null,
        createdAt: log.createdAt,
      });
    } else if (log.status === 'SKIPPED') counts.SKIPPED++;
  }

  return { ...campaign, counts, failed };
};

export const createEmailLog = async (data: {
  campaignId: string;
  email: string;
  status: string;
  error?: string;
}) => {
  return prisma.emailLog.create({ data });
};

/**
 * Move the newest FAILED log for this address to PROCESSING before a retry
 * send. Returns the log id, or null when the newest log is not FAILED.
 * Why: if the server crashes or a log write fails during the retry, the row
 * stays PROCESSING and is not picked up again, so the email cannot be sent
 * twice.
 */
export const claimFailedLogForRetry = async (
  campaignId: string,
  email: string
): Promise<string | null> => {
  const latest = await prisma.emailLog.findFirst({
    where: { campaignId, email },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true },
  });

  if (!latest || latest.status !== 'FAILED') return null;

  const updated = await prisma.emailLog.update({
    where: { id: latest.id },
    data: { status: 'PROCESSING', error: null },
  });
  return updated.id;
};

export const updateEmailLogStatus = async (
  id: string,
  status: string,
  error?: string | null
) => {
  return prisma.emailLog.update({
    where: { id },
    data: { status, error: error ?? null },
  });
};
