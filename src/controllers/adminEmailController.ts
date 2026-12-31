import { Request, Response } from 'express';
import { prisma } from '../prisma/client';
import {
  AUDIENCE_SOURCES,
  AudienceRecipient,
  AudienceSegment,
  AudienceSource,
  resolveAudience,
} from '../services/audienceService';
import {
  retryCampaign as retryCampaignSend,
  sendTestEmail,
  startCampaign,
} from '../services/campaignSender';
import {
  getCampaignById,
  getCampaignDetail as buildCampaignDetail,
  getFailedEmails,
  listCampaigns,
  updateCampaignStatus,
} from '../services/emailCampaignService';
import { DEPARTMENTS, Department } from '../services/departments';
import { sendEmail } from '../utils/email';
import {
  audienceSegmentSchema,
  sendCampaignSchema,
  testEmailSchema,
} from '../validators/emailCampaign.validator';

import { logger } from '../utils/logger';
import { isObjectId } from '../utils/params';
const ROLES = ['CLIENT', 'ADMIN', 'SUPERADMIN'] as const;

const emailDomain = (email: string): string => {
  const at = email.lastIndexOf('@');
  return at === -1 ? '' : email.slice(at + 1).toLowerCase();
};

/**
 * GET /api/admin/email/audiences
 * Counts for the audience filters: source, role, domain and department.
 * Counts come from the same resolver as /preview, so numbers match.
 */
export const getAudiences = async (_req: Request, res: Response) => {
  try {
    const [all, users] = await Promise.all([
      resolveAudience(),
      prisma.user.findMany({ select: { role: true } }),
    ]);

    const recipients = all.recipients;

    // Source counts: a contact that is in 2 sources counts in both.
    const sourceCount = new Map<AudienceSource, number>();
    for (const source of AUDIENCE_SOURCES) sourceCount.set(source, 0);
    for (const recipient of recipients) {
      for (const source of recipient.sources) {
        sourceCount.set(source, (sourceCount.get(source) ?? 0) + 1);
      }
    }
    const bySource = AUDIENCE_SOURCES.map(source => ({
      source,
      count: sourceCount.get(source) ?? 0,
    }));

    // Role counts: user accounts only.
    const roleCount = new Map<string, number>();
    for (const role of ROLES) roleCount.set(role, 0);
    for (const user of users) {
      roleCount.set(user.role, (roleCount.get(user.role) ?? 0) + 1);
    }
    const byRole = ROLES.map(role => ({
      role,
      count: roleCount.get(role) ?? 0,
    }));

    // Domain counts: unique contacts.
    const domainCount = new Map<string, number>();
    for (const recipient of recipients) {
      const domain = emailDomain(recipient.email);
      domainCount.set(domain, (domainCount.get(domain) ?? 0) + 1);
    }
    const byDomain = [...domainCount.entries()]
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count);

    // Department counts: unique contacts, merged department.
    const departmentCount = new Map<Department, number>();
    for (const dept of DEPARTMENTS) departmentCount.set(dept, 0);
    for (const recipient of recipients) {
      departmentCount.set(
        recipient.department,
        (departmentCount.get(recipient.department) ?? 0) + 1
      );
    }
    const byDepartment = DEPARTMENTS.map(department => ({
      department,
      count: departmentCount.get(department) ?? 0,
    }));

    return res.status(200).json({
      status: 'success',
      data: {
        total: recipients.length,
        bySource,
        byRole,
        byDomain,
        byDepartment,
      },
    });
  } catch (error) {
    logger.error('GET AUDIENCES ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load audience counts',
    });
  }
};

/**
 * POST /api/admin/email/preview
 * Count, first 10 recipients and skipped emails for a segment.
 */
export const previewAudience = async (req: Request, res: Response) => {
  const parsed = audienceSegmentSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      status: 'error',
      message: firstIssue
        ? `${firstIssue.path.join('.') || 'body'}: ${firstIssue.message}`
        : 'Invalid segment',
    });
  }

  try {
    const result = await resolveAudience(parsed.data);

    return res.status(200).json({
      status: 'success',
      data: {
        count: result.recipients.length,
        sample: result.recipients.slice(0, 10),
        skipped: result.skipped,
      },
    });
  } catch (error) {
    logger.error('PREVIEW AUDIENCE ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to preview audience',
    });
  }
};

/**
 * POST /api/admin/email/test
 * Send one test copy to the logged-in admin.
 */
export const sendTest = async (req: Request, res: Response) => {
  const parsed = testEmailSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      status: 'error',
      message: firstIssue
        ? `${firstIssue.path.join('.') || 'body'}: ${firstIssue.message}`
        : 'Invalid test email',
    });
  }

  if (!req.user) {
    return res.status(401).json({ status: 'error', message: 'Unauthorized' });
  }

  try {
    const result = await resolveAudience(parsed.data.segment ?? {});
    const admin = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { name: true, email: true },
    });

    // Use the first matching recipient for merge tags. If none match,
    // use the admin's own details so the test still renders.
    const sample: AudienceRecipient = result.recipients[0] ?? {
      email: admin?.email ?? req.user.email,
      name: admin?.name ?? null,
      department: 'UNKNOWN',
      team: null,
      sources: [],
    };

    await sendTestEmail(
      sendEmail,
      {
        email: req.user.email,
        subject: parsed.data.subject,
        html: parsed.data.html,
      },
      sample
    );

    return res.status(200).json({
      status: 'success',
      message: 'Test email sent',
      data: { sentTo: req.user.email },
    });
  } catch (error) {
    logger.error('SEND TEST EMAIL ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to send test email',
    });
  }
};

/**
 * POST /api/admin/email/send
 * Create a campaign and start sending in the background.
 */
export const sendCampaign = async (req: Request, res: Response) => {
  const parsed = sendCampaignSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      status: 'error',
      message: firstIssue
        ? `${firstIssue.path.join('.') || 'body'}: ${firstIssue.message}`
        : 'Invalid campaign',
    });
  }

  if (!req.user) {
    return res.status(401).json({ status: 'error', message: 'Unauthorized' });
  }

  try {
    const segment = parsed.data.segment ?? {};
    const result = await resolveAudience(segment);

    if (result.recipients.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'No recipients match this segment',
      });
    }

    const campaign = await startCampaign({
      subject: parsed.data.subject,
      html: parsed.data.html,
      segment,
      recipients: result.recipients,
      skipped: result.skipped,
      createdBy: req.user.id,
      send: sendEmail,
    });

    if (!campaign) {
      return res.status(409).json({
        status: 'error',
        message: 'Another campaign is already sending. Wait for it to finish.',
      });
    }

    return res.status(202).json({
      status: 'success',
      message: 'Campaign started',
      data: campaign,
    });
  } catch (error) {
    logger.error('SEND CAMPAIGN ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to start campaign',
    });
  }
};

/**
 * GET /api/admin/email/campaigns
 * List campaigns, newest first, with progress counts.
 */
export const listEmailCampaigns = async (_req: Request, res: Response) => {
  try {
    const campaigns = await listCampaigns();
    return res.status(200).json({
      status: 'success',
      count: campaigns.length,
      data: campaigns,
    });
  } catch (error) {
    logger.error('LIST CAMPAIGNS ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load campaigns',
    });
  }
};

/**
 * GET /api/admin/email/campaigns/:id
 * Campaign detail, log counts by status and failed list.
 */
export const getEmailCampaign = async (req: Request, res: Response) => {
  const id = req.params.id as string;

  if (!id || !isObjectId(id)) {
    return res.status(404).json({
      status: 'error',
      message: 'Campaign not found',
    });
  }

  try {
    const detail = await buildCampaignDetail(id);

    if (!detail) {
      return res.status(404).json({
        status: 'error',
        message: 'Campaign not found',
      });
    }

    return res.status(200).json({ status: 'success', data: detail });
  } catch (error) {
    logger.error('GET CAMPAIGN ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load campaign',
    });
  }
};

/**
 * POST /api/admin/email/campaigns/:id/cancel
 * Stop a sending campaign. The loop stops after the current batch.
 */
export const cancelEmailCampaign = async (req: Request, res: Response) => {
  const id = req.params.id as string;

  if (!id || !isObjectId(id)) {
    return res.status(404).json({
      status: 'error',
      message: 'Campaign not found',
    });
  }

  try {
    const campaign = await getCampaignById(id);

    if (!campaign) {
      return res.status(404).json({
        status: 'error',
        message: 'Campaign not found',
      });
    }

    if (campaign.status !== 'SENDING') {
      return res.status(400).json({
        status: 'error',
        message: `Only a sending campaign can be cancelled (current: ${campaign.status})`,
      });
    }

    const updated = await updateCampaignStatus(id, 'CANCELLED', {
      finishedAt: new Date(),
    });

    return res.status(200).json({
      status: 'success',
      message: 'Campaign cancelled',
      data: updated,
    });
  } catch (error) {
    logger.error('CANCEL CAMPAIGN ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to cancel campaign',
    });
  }
};

/**
 * POST /api/admin/email/campaigns/:id/retry
 * Send again to failed addresses only.
 */
export const retryEmailCampaign = async (req: Request, res: Response) => {
  const id = req.params.id as string;

  if (!id || !isObjectId(id)) {
    return res.status(404).json({
      status: 'error',
      message: 'Campaign not found',
    });
  }

  try {
    const campaign = await getCampaignById(id);

    if (!campaign) {
      return res.status(404).json({
        status: 'error',
        message: 'Campaign not found',
      });
    }

    if (campaign.status !== 'SENT' && campaign.status !== 'FAILED') {
      return res.status(400).json({
        status: 'error',
        message: `Only a SENT or FAILED campaign can be retried (current: ${campaign.status})`,
      });
    }

    const failedEmails = await getFailedEmails(id);

    if (failedEmails.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'No failed emails to retry',
      });
    }

    // Get names, teams and departments again from the saved segment so
    // merge tags fill correctly. Addresses that no longer match get a
    // plain recipient so the retry can still try them.
    const segment = (campaign.segment ?? {}) as unknown as AudienceSegment;
    const resolved = await resolveAudience(segment);
    const byEmail = new Map(
      resolved.recipients.map(recipient => [
        recipient.email.toLowerCase(),
        recipient,
      ])
    );
    const recipients: AudienceRecipient[] = failedEmails.map(
      (email): AudienceRecipient => {
        const found = byEmail.get(email.toLowerCase());
        if (found) return found;
        return {
          email,
          name: null,
          department: 'UNKNOWN',
          team: null,
          sources: [],
        };
      }
    );

    const updated = await retryCampaignSend({
      campaignId: id,
      recipients,
      send: sendEmail,
    });

    if (!updated) {
      return res.status(409).json({
        status: 'error',
        message: 'Another campaign is already sending. Wait for it to finish.',
      });
    }

    return res.status(202).json({
      status: 'success',
      message: 'Retry started',
      data: updated,
    });
  } catch (error) {
    logger.error('RETRY CAMPAIGN ERROR:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retry campaign',
    });
  }
};
