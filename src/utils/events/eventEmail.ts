function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildEventConfirmationEmail(params: {
  eventTitle: string;
  leaderName: string;
  teamName?: string | null;
  whatsappLink?: string | null;
  customSubject?: string | null;
  customHtmlTemplate?: string | null;
}): { subject: string; text: string; html: string } {
  const safeTitle = escapeHtml(params.eventTitle);
  const safeLeader = escapeHtml(params.leaderName);
  const safeTeam = params.teamName ? escapeHtml(params.teamName) : '';
  const safeWhatsapp = params.whatsappLink
    ? escapeHtml(params.whatsappLink)
    : '';

  const subject =
    params.customSubject?.trim() ||
    `${params.eventTitle} — Registration Successful`;

  const registrationTarget = params.teamName
    ? `Your team "${params.teamName}" has been successfully registered`
    : 'You have been successfully registered';

  const text = `${registrationTarget} for ${params.eventTitle}!${
    params.whatsappLink
      ? `\n\nJoin the WhatsApp group for updates: ${params.whatsappLink}`
      : ''
  }\n\nBest of luck,\nTeam E-Cell NIT Silchar`;

  if (params.customHtmlTemplate?.trim()) {
    const html = params.customHtmlTemplate
      .replace(/\{\{eventTitle\}\}/g, () => safeTitle)
      .replace(/\{\{leaderName\}\}/g, () => safeLeader)
      .replace(/\{\{teamName\}\}/g, () => safeTeam || safeLeader)
      .replace(/\{\{whatsappLink\}\}/g, () => safeWhatsapp);

    return { subject, text, html };
  }

  const whatsappBlock = safeWhatsapp
    ? `
          <div style="margin:30px 0;text-align:center;">
            <a href="${safeWhatsapp}"
              style="background-color:#224259;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:6px;display:inline-block;font-weight:500;">
              Join WhatsApp Group
            </a>
          </div>`
    : '';

  const html = `
<!DOCTYPE html>
<html lang="en" style="margin:0;padding:0;">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle} Registration</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Poppins',Arial,Helvetica,sans-serif;">
    <table align="center" width="100%" cellpadding="0" cellspacing="0" role="presentation"
      style="max-width:600px;margin:auto;background-color:#ffffff;border-radius:10px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
      <tr>
        <td style="background-color:#224259;text-align:center;padding:24px 16px;">
          <img src="https://res.cloudinary.com/ecell/image/upload/v1762102444/ecell-logo-bw2_sayvqp_htrv0f.png" alt="E-Cell NIT Silchar" width="60" style="margin-bottom:10px;">
          <h2 style="color:#ffffff;margin:0;font-size:20px;letter-spacing:0.5px;">E-Cell NIT Silchar</h2>
          <p style="color:#cfd8e3;margin:5px 0 0;font-size:14px;">${safeTitle}</p>
        </td>
      </tr>
      <tr>
        <td style="padding:32px 40px;color:#1a1a1a;">
          <h3 style="color:#224259;margin-top:0;">Thank you for registering!</h3>
          <p style="line-height:1.6;color:#333;">Dear ${safeLeader},</p>
          <p style="line-height:1.6;color:#333;">
            ${
              safeTeam
                ? `Your team <strong>"${safeTeam}"</strong> has been successfully registered for <strong>${safeTitle}</strong>.`
                : `You have been successfully registered for <strong>${safeTitle}</strong>.`
            }
          </p>
          <p style="line-height:1.6;color:#333;">
            We've received your registration and will get back to you soon with event details, timelines, and next steps.
          </p>
          ${whatsappBlock}
          <p style="margin-top:30px;line-height:1.6;color:#333;">
            <strong>Best of luck,</strong><br/>
            Team E-Cell NIT Silchar
          </p>
        </td>
      </tr>
      <tr>
        <td style="background-color:#224259;padding:20px;text-align:center;color:#cfd8e3;font-size:13px;">
          <p style="margin:0;">© ${new Date().getFullYear()} E-Cell NIT Silchar. All rights reserved.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}
