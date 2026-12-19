const ECELL_LOGO =
  'https://res.cloudinary.com/ecell/image/upload/v1762102444/ecell-logo-bw2_sayvqp_htrv0f.png';

export interface TeamWelcomeData {
  name: string;
  email: string;
  teamName: string;
  position?: string | null;
}

/** Escape text before it goes into email HTML. */
export const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const getTeamWelcomeSubject = (teamName: string): string =>
  `Welcome to E-Cell NIT Silchar — ${teamName} Team`;

export const getTeamWelcomeEmailText = (data: TeamWelcomeData): string =>
  [
    `Dear ${data.name},`,
    '',
    `You have been added to the ${data.teamName} team at E-Cell NIT Silchar.`,
    '',
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    `Team: ${data.teamName}`,
    `Position: ${data.position || 'Member'}`,
    '',
    'Regards,',
    'E-Cell NIT Silchar',
  ].join('\n');

export const getTeamWelcomeEmailHtml = (data: TeamWelcomeData): string => {
  const name = escapeHtml(data.name);
  const email = escapeHtml(data.email);
  const team = escapeHtml(data.teamName);
  const position = escapeHtml(data.position || 'Member');

  return `<!DOCTYPE html>
<html lang="en" style="margin:0;padding:0;">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Welcome to E-Cell NIT Silchar</title>
  </head>
  <body style="margin:0;padding:0;background-color:#050505;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,Cantarell,sans-serif;">
    <table align="center" width="100%" cellpadding="0" cellspacing="0" role="presentation"
      style="max-width:600px;margin:40px auto;background-color:#111111;border-radius:16px;overflow:hidden;border:1px solid #222222;">

      <!-- HEADER -->
      <tr>
        <td style="text-align:center;padding:48px 24px 32px 24px;border-bottom:1px solid #222222;">
          <img src="${ECELL_LOGO}" alt="E-Cell NIT Silchar" width="48" style="margin-bottom:16px;" />
          <h2 style="color:#ffffff;margin:0;font-size:20px;font-weight:500;letter-spacing:0.5px;">E-Cell NIT Silchar</h2>
          <p style="color:#888888;margin:8px 0 0;font-size:13px;letter-spacing:1px;text-transform:uppercase;">Team ${team}</p>
        </td>
      </tr>

      <!-- BODY -->
      <tr>
        <td style="padding:40px 32px;color:#e5e5e5;">
          <h3 style="color:#ffffff;margin:0 0 24px 0;font-size:24px;font-weight:400;">Welcome to the team</h3>
          <p style="margin:0 0 16px 0;line-height:1.6;color:#a3a3a3;font-size:15px;">
            Dear <strong style="color:#ffffff;font-weight:500;">${name}</strong>,
          </p>
          <p style="margin:0 0 32px 0;line-height:1.6;color:#a3a3a3;font-size:15px;">
            You have been added to the <strong style="color:#ffffff;font-weight:500;">${team}</strong> team at E-Cell NIT Silchar. We are glad to have you with us.
          </p>

          <!-- MEMBER SUMMARY -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 32px 0;background-color:#171717;border-radius:12px;border:1px solid #282828;">
            <tr>
              <td style="padding:12px 16px;color:#888888;font-size:13px;border-bottom:1px solid #222222;">Name</td>
              <td style="padding:12px 16px;color:#ffffff;font-size:13px;border-bottom:1px solid #222222;text-align:right;">${name}</td>
            </tr>
            <tr>
              <td style="padding:12px 16px;color:#888888;font-size:13px;border-bottom:1px solid #222222;">Email</td>
              <td style="padding:12px 16px;color:#ffffff;font-size:13px;border-bottom:1px solid #222222;text-align:right;">${email}</td>
            </tr>
            <tr>
              <td style="padding:12px 16px;color:#888888;font-size:13px;border-bottom:1px solid #222222;">Team</td>
              <td style="padding:12px 16px;color:#ffffff;font-size:13px;border-bottom:1px solid #222222;text-align:right;">${team}</td>
            </tr>
            <tr>
              <td style="padding:12px 16px;color:#888888;font-size:13px;">Position</td>
              <td style="padding:12px 16px;color:#ffffff;font-size:13px;text-align:right;">${position}</td>
            </tr>
          </table>

          <p style="margin:0 0 16px 0;line-height:1.6;color:#a3a3a3;font-size:15px;">
            Your team lead will share updates about meetings, events and tasks. Please contact them if you have any questions.
          </p>
          <p style="margin:0;line-height:1.6;color:#a3a3a3;font-size:15px;">
            Regards,<br />E-Cell NIT Silchar
          </p>
        </td>
      </tr>

      <!-- FOOTER -->
      <tr>
        <td style="background-color:#0a0a0a;padding:32px;text-align:center;border-top:1px solid #222222;">
          <p style="margin:0 0 16px 0;color:#666666;font-size:13px;">E-Cell NIT Silchar. All rights reserved.</p>
          <div>
            <a href="https://www.instagram.com/ecell.nitsilchar" style="margin:0 12px;text-decoration:none;color:#888888;font-size:13px;">Instagram</a>
            <a href="https://www.linkedin.com/company/ecell-nit-silchar" style="margin:0 12px;text-decoration:none;color:#888888;font-size:13px;">LinkedIn</a>
            <a href="https://www.facebook.com/ecell.nit.silchar/" style="margin:0 12px;text-decoration:none;color:#888888;font-size:13px;">Facebook</a>
          </div>
        </td>
      </tr>
    </table>
  </body>
</html>`;
};
