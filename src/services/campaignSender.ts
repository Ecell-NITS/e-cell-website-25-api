// Send an email campaign in small batches.
// Why: sending to hundreds of people at once can hit provider rate limits.
// This file sends 50 emails, waits 700 ms, then sends the next 50.
// Each address gets one EmailLog row, and the campaign counts update after
// each batch so the admin page can show progress.

import { prisma } from '../prisma/client';
import {
  claimFailedLogForRetry,
  createDraftCampaign,
  createEmailLog,
  updateCampaignProgress,
  updateCampaignStatus,
  updateEmailLogStatus,
} from './emailCampaignService';
import {
  AudienceRecipient,
  AudienceSegment,
  SkippedEmail,
} from './audienceService';

import { logger } from '../utils/logger';
export const BATCH_SIZE = 50;
export const BATCH_PAUSE_MS = 700;

export type MailOptions = {
  email: string;
  subject: string;
  message: string;
  html: string;
};

export type MailSender = (options: MailOptions) => Promise<void>;

// In-memory lock. The DB status check covers a second server or a restart.
let activeCampaignId: string | null = null;
let lockBusy = false;

export const getActiveCampaignId = (): string | null => activeCampaignId;

/**
 * Mark campaigns left in SENDING as FAILED. A crash stops the send loop, so
 * those rows would otherwise stay SENDING forever and block new sends.
 */
export const recoverStaleCampaigns = async (): Promise<number> => {
  try {
    const result = await prisma.emailCampaign.updateMany({
      where: { status: 'SENDING' },
      data: { status: 'FAILED', finishedAt: new Date() },
    });
    if (result.count > 0) {
      logger.warn(
        `Recovered ${result.count} stuck SENDING campaign(s) as FAILED`
      );
    }
    return result.count;
  } catch (error) {
    logger.error('RECOVER CAMPAIGNS ERROR:', error);
    return 0;
  }
};

/** Take the send lock. Returns false when another send is running. */
const claimLock = async (): Promise<boolean> => {
  if (lockBusy) return false;
  lockBusy = true;

  try {
    const dbSending = await prisma.emailCampaign.count({
      where: { status: 'SENDING' },
    });
    if (dbSending > 0) {
      if (activeCampaignId) {
        lockBusy = false;
        return false;
      }
      // No send loop is running in this process, so these rows are stale
      // (the server crashed while sending). Clear them before a new send.
      await recoverStaleCampaigns();
    }
    return true;
  } catch (error) {
    lockBusy = false;
    throw error;
  }
};

const releaseLock = (campaignId: string): void => {
  if (activeCampaignId === campaignId) activeCampaignId = null;
  lockBusy = false;
};

const sleep = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Fill {{name}}, {{email}}, {{team}} and {{department}}. */
export const fillMergeTags = (
  text: string,
  recipient: AudienceRecipient,
  escape = false
): string => {
  const pick = (value: string): string => (escape ? escapeHtml(value) : value);
  const name = pick(recipient.name ?? '');
  const email = pick(recipient.email);
  const team = pick(recipient.team ?? '');
  // Never write the internal UNKNOWN code into an email.
  const departmentText =
    recipient.department === 'UNKNOWN'
      ? 'Not known'
      : recipient.department === 'OTHER'
        ? 'Other'
        : recipient.department;
  const department = pick(departmentText);

  return text
    .replace(/\{\{\s*name\s*\}\}/gi, () => name)
    .replace(/\{\{\s*email\s*\}\}/gi, () => email)
    .replace(/\{\{\s*team\s*\}\}/gi, () => team)
    .replace(/\{\{\s*department\s*\}\}/gi, () => department);
};

/** Decode the entities that commonly appear in email HTML. */
const decodeEntities = (value: string): string =>
  value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => {
      const n = Number(code);
      return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => {
      const n = parseInt(code, 16);
      return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
    });

/**
 * HTML to plain text, for the text part of the email.
 * Removes comments and script/style blocks first so their code does not leak
 * into the text, then decodes entities such as &nbsp;.
 */
export const htmlToText = (html: string): string =>
  decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|head|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const buildMail = (
  subject: string,
  html: string,
  recipient: AudienceRecipient
): MailOptions => ({
  email: recipient.email,
  subject: fillMergeTags(subject, recipient),
  message: fillMergeTags(htmlToText(html), recipient),
  html: fillMergeTags(html, recipient, true),
});

/** Send one test copy to the given address. Uses a sample recipient. */
export const sendTestEmail = async (
  send: MailSender,
  input: { email: string; subject: string; html: string },
  sample: AudienceRecipient
): Promise<void> => {
  const mail = buildMail(input.subject, input.html, sample);
  await send({ ...mail, email: input.email });
};

const writeSkippedLogs = async (
  campaignId: string,
  skipped: SkippedEmail[]
): Promise<void> => {
  for (const row of skipped) {
    try {
      await createEmailLog({
        campaignId,
        email: row.email.slice(0, 200),
        status: 'SKIPPED',
        error: row.reason,
      });
    } catch (error) {
      logger.error('SKIPPED LOG ERROR:', error);
    }
  }
};

/**
 * Run the send loop. Exported so a test can call it with a fake sender.
 * It stops early if the campaign status is no longer SENDING (cancel).
 *
 * Normal mode starts counts at 0.
 * Retry mode starts from the campaign counts: a retry success adds 1 to sent
 * and takes 1 from failed. A retry failure changes nothing.
 */
export const runCampaignLoop = async (input: {
  campaignId: string;
  subject: string;
  html: string;
  recipients: AudienceRecipient[];
  send: MailSender;
  pauseMs?: number;
  batchSize?: number;
  baseSent?: number;
  baseFailed?: number;
  isRetry?: boolean;
}): Promise<void> => {
  const batchSize = input.batchSize ?? BATCH_SIZE;
  const pauseMs = input.pauseMs ?? BATCH_PAUSE_MS;
  const isRetry = input.isRetry ?? false;
  const { campaignId, recipients, send } = input;

  let sent = input.baseSent ?? 0;
  let failed = input.baseFailed ?? 0;
  let cancelled = false;

  for (let start = 0; start < recipients.length; start += batchSize) {
    const current = await prisma.emailCampaign.findUnique({
      where: { id: campaignId },
      select: { status: true },
    });

    if (!current) return;
    if (current.status !== 'SENDING') {
      cancelled = current.status === 'CANCELLED';
      break;
    }

    const batch = recipients.slice(start, start + batchSize);

    for (const recipient of batch) {
      const mail = buildMail(input.subject, input.html, recipient);

      if (isRetry) {
        // Claim the failed log before sending. If the newest log is not
        // FAILED (or cannot be claimed), skip this address so a retry can
        // never send the same email twice.
        let logId: string | null = null;
        try {
          logId = await claimFailedLogForRetry(campaignId, recipient.email);
        } catch (logError) {
          logger.error('RETRY CLAIM ERROR:', logError);
        }
        if (!logId) continue;

        try {
          await send(mail);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Send failed';
          try {
            await updateEmailLogStatus(logId, 'FAILED', message.slice(0, 500));
          } catch (logError) {
            logger.error('FAILED LOG ERROR:', logError);
          }
          continue;
        }

        try {
          await updateEmailLogStatus(logId, 'SENT');
        } catch (logError) {
          // The row stays PROCESSING, so it is not picked up by a later retry.
          logger.error('SENT LOG ERROR:', logError);
        }
        sent++;
        if (failed > 0) failed--;
        continue;
      }

      // Normal send. Keep the send result separate from log writes so a log
      // failure never turns a successful send into a retryable FAILED row.
      try {
        await send(mail);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Send failed';
        failed++;
        try {
          await createEmailLog({
            campaignId,
            email: recipient.email,
            status: 'FAILED',
            error: message.slice(0, 500),
          });
        } catch (logError) {
          logger.error('FAILED LOG ERROR:', logError);
        }
        continue;
      }

      try {
        await createEmailLog({
          campaignId,
          email: recipient.email,
          status: 'SENT',
        });
      } catch (logError) {
        // Do not write a FAILED row: the email was already sent.
        logger.error('SENT LOG ERROR:', logError);
      }
      sent++;
    }

    // Update counts only. The status may have changed to CANCELLED.
    await updateCampaignProgress(campaignId, sent, failed);

    const hasMore = start + batchSize < recipients.length;
    if (hasMore && pauseMs > 0) await sleep(pauseMs);
  }

  if (cancelled) {
    await updateCampaignStatus(campaignId, 'CANCELLED', {
      sentCount: sent,
      failedCount: failed,
      finishedAt: new Date(),
    });
    return;
  }

  const finalStatus = failed > 0 && sent === 0 ? 'FAILED' : 'SENT';
  await updateCampaignStatus(campaignId, finalStatus, {
    sentCount: sent,
    failedCount: failed,
    finishedAt: new Date(),
  });
};

export interface StartCampaignInput {
  subject: string;
  html: string;
  segment: AudienceSegment;
  recipients: AudienceRecipient[];
  skipped: SkippedEmail[];
  createdBy: string;
  send: MailSender;
}

/**
 * Create a campaign and start sending in the background.
 * Returns null when another campaign is already sending.
 */
export const startCampaign = async (input: StartCampaignInput) => {
  const claimed = await claimLock();
  if (!claimed) return null;

  let campaignId: string | null = null;

  try {
    const draft = await createDraftCampaign({
      subject: input.subject,
      html: input.html,
      segment: input.segment,
      createdBy: input.createdBy,
    });

    const total = input.recipients.length;
    campaignId = draft.id;
    activeCampaignId = draft.id;
    const campaign = await updateCampaignStatus(draft.id, 'SENDING', {
      total,
    });

    const run = async (): Promise<void> => {
      try {
        await writeSkippedLogs(draft.id, input.skipped);
        await runCampaignLoop({
          campaignId: draft.id,
          subject: input.subject,
          html: input.html,
          recipients: input.recipients,
          send: input.send,
        });
      } catch (error) {
        logger.error('CAMPAIGN SEND ERROR:', error);
        try {
          await updateCampaignStatus(draft.id, 'FAILED', {
            finishedAt: new Date(),
          });
        } catch (updateError) {
          logger.error('CAMPAIGN STATUS ERROR:', updateError);
        }
      } finally {
        releaseLock(draft.id);
      }
    };

    // Start in the background. Do not wait for the send to finish.
    void run();

    return campaign;
  } catch (error) {
    if (campaignId) {
      try {
        await updateCampaignStatus(campaignId, 'FAILED', {
          finishedAt: new Date(),
        });
      } catch (updateError) {
        logger.error('CAMPAIGN STATUS ERROR:', updateError);
      }
    }
    lockBusy = false;
    throw error;
  }
};

export interface RetryCampaignInput {
  campaignId: string;
  recipients: AudienceRecipient[];
  send: MailSender;
  pauseMs?: number;
  batchSize?: number;
}

/**
 * Send again to failed addresses only.
 * Returns null when another campaign is already sending (or not found).
 */
export const retryCampaign = async (input: RetryCampaignInput) => {
  const claimed = await claimLock();
  if (!claimed) return null;

  try {
    const campaign = await prisma.emailCampaign.findUnique({
      where: { id: input.campaignId },
    });

    if (!campaign) {
      lockBusy = false;
      return null;
    }

    activeCampaignId = campaign.id;
    const updated = await updateCampaignStatus(campaign.id, 'SENDING', {
      finishedAt: null,
    });

    const run = async (): Promise<void> => {
      try {
        await runCampaignLoop({
          campaignId: campaign.id,
          subject: campaign.subject,
          html: campaign.html,
          recipients: input.recipients,
          send: input.send,
          pauseMs: input.pauseMs,
          batchSize: input.batchSize,
          baseSent: campaign.sentCount,
          baseFailed: campaign.failedCount,
          isRetry: true,
        });
      } catch (error) {
        logger.error('CAMPAIGN RETRY ERROR:', error);
        try {
          await updateCampaignStatus(campaign.id, 'FAILED', {
            finishedAt: new Date(),
          });
        } catch (updateError) {
          logger.error('CAMPAIGN STATUS ERROR:', updateError);
        }
      } finally {
        releaseLock(campaign.id);
      }
    };

    void run();

    return updated;
  } catch (error) {
    lockBusy = false;
    throw error;
  }
};
