import nodemailer from 'nodemailer';
import QRCode from 'qrcode';

export interface TicketEmailPayload {
  to: string;
  name: string;
  eventId: string;
  eventSlug?: string;
  eventName: string;
  startAt: string;
  endAt?: string;
  timezone?: string;
  location?: string;
  virtualUrl?: string;
  ticketName?: string;
  ticketKey: string;
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'CHECKED_IN';
  notes?: string;
  isStatusUpdate?: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTime(iso: string, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timeZone || 'UTC',
      timeZoneName: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function getMailTransporter() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');

  if (!user || !pass) {
    throw new Error('GMAIL_USER or GMAIL_APP_PASSWORD is not configured on the server.');
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
}

function buildEmailCopy(payload: TicketEmailPayload): {
  subject: string;
  heading: string;
  intro: string;
  badgeText: string;
  badgeBg: string;
} {
  if (payload.status === 'PENDING') {
    return {
      subject: `Registration Pending: ${payload.eventName}`,
      heading: 'Registration Received',
      intro:
        'Your RSVP request has been submitted and is currently awaiting host approval. Once approved, we will email your QR pass for check-in.',
      badgeText: 'PENDING APPROVAL',
      badgeBg: '#92400E',
    };
  }

  if (payload.status === 'REJECTED') {
    return {
      subject: `Registration Update: ${payload.eventName}`,
      heading: 'Registration Not Approved',
      intro:
        'Thank you for your interest. Unfortunately, the host was unable to approve your registration for this event due to capacity or curation limits.',
      badgeText: 'NOT APPROVED',
      badgeBg: '#991B1B',
    };
  }

  if (payload.status === 'CHECKED_IN') {
    return {
      subject: `Checked in: ${payload.eventName}`,
      heading: 'You are checked in',
      intro: 'Your pass has been verified at check-in. Enjoy the event.',
      badgeText: 'CHECKED IN',
      badgeBg: '#065F46',
    };
  }

  return {
    subject: payload.isStatusUpdate
      ? `Registration approved: ${payload.eventName}`
      : `Your ticket for ${payload.eventName}`,
    heading: payload.isStatusUpdate ? 'Registration approved' : 'Registration confirmed',
    intro:
      'Your spot is confirmed. Keep this email handy — your QR pass and ticket key are included below for check-in.',
    badgeText: 'CONFIRMED PASS',
    badgeBg: '#1D4ED8',
  };
}

export async function sendTicketEmail(payload: TicketEmailPayload) {
  const transporter = getMailTransporter();
  const sender = process.env.GMAIL_USER!;
  const copy = buildEmailCopy(payload);
  const formattedStart = formatDateTime(payload.startAt, payload.timezone);
  const formattedEnd = payload.endAt ? formatDateTime(payload.endAt, payload.timezone) : null;
  const locationText = payload.location || (payload.virtualUrl ? 'Online Event' : 'TBA');

  const safeName = escapeHtml(payload.name);
  const safeEventName = escapeHtml(payload.eventName);
  const safeTicketName = escapeHtml(payload.ticketName || 'General Admission');
  const safeTicketKey = escapeHtml(payload.ticketKey);
  const safeLocation = escapeHtml(locationText);
  const safeStart = escapeHtml(formattedStart);
  const safeEnd = formattedEnd ? escapeHtml(formattedEnd) : null;
  const safeNotes = payload.notes ? escapeHtml(payload.notes) : null;
  const safeVirtualUrl = payload.virtualUrl ? escapeHtml(payload.virtualUrl) : null;

  const includeQr = payload.status === 'APPROVED' || payload.status === 'CHECKED_IN';
  const qrBuffer = includeQr
    ? await QRCode.toBuffer(payload.ticketKey, {
        type: 'png',
        width: 240,
        margin: 2,
        color: {
          dark: '#0B0E14',
          light: '#FFFFFF',
        },
      })
    : null;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(copy.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#0B0E14;">
  <div style="margin:0;padding:32px 16px;background-color:#0B0E14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F8FAFC;">
    <div style="max-width:560px;margin:0 auto;background-color:#121722;border:1px solid #232B3A;border-radius:16px;overflow:hidden;">
      <div style="padding:24px 28px;border-bottom:1px solid #232B3A;">
        <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#94A3B8;font-weight:700;">
          HELIO EVENTS
        </div>
        <h1 style="margin:10px 0 8px;font-size:24px;line-height:1.25;color:#FFFFFF;">
          ${escapeHtml(copy.heading)}
        </h1>
        <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${copy.badgeBg};color:#FFFFFF;font-size:11px;font-weight:700;letter-spacing:0.06em;">
          ${escapeHtml(copy.badgeText)}
        </span>
      </div>

      <div style="padding:24px 28px;font-size:14px;line-height:1.6;color:#CBD5E1;">
        <p style="margin:0 0 16px;">Hi <strong style="color:#FFFFFF;">${safeName}</strong>,</p>
        <p style="margin:0 0 20px;">${escapeHtml(copy.intro)}</p>

        <div style="background-color:#0F141E;border:1px solid #232B3A;border-radius:12px;padding:18px 20px;margin-bottom:20px;">
          <div style="font-size:17px;font-weight:700;color:#FFFFFF;margin-bottom:12px;">
            ${safeEventName}
          </div>
          <div style="font-size:13px;color:#94A3B8;margin-bottom:6px;">
            <strong style="color:#E2E8F0;">Start:</strong> ${safeStart}
          </div>
          ${safeEnd ? `<div style="font-size:13px;color:#94A3B8;margin-bottom:6px;"><strong style="color:#E2E8F0;">End:</strong> ${safeEnd}</div>` : ''}
          <div style="font-size:13px;color:#94A3B8;margin-bottom:6px;">
            <strong style="color:#E2E8F0;">Location:</strong> ${safeLocation}
          </div>
          ${safeVirtualUrl ? `<div style="font-size:13px;color:#94A3B8;margin-bottom:6px;"><strong style="color:#E2E8F0;">Join Link:</strong> <a href="${safeVirtualUrl}" style="color:#60A5FA;">${safeVirtualUrl}</a></div>` : ''}
          <div style="font-size:13px;color:#94A3B8;margin-bottom:6px;">
            <strong style="color:#E2E8F0;">Ticket Tier:</strong> ${safeTicketName}
          </div>
          ${safeNotes ? `<div style="font-size:13px;color:#94A3B8;margin-top:8px;"><strong style="color:#E2E8F0;">Notes:</strong> ${safeNotes}</div>` : ''}
        </div>

        ${
          includeQr
            ? `<div style="background-color:#172033;border:1px dashed #3B82F6;border-radius:12px;padding:20px 18px;text-align:center;">
                 <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#93C5FD;margin-bottom:12px;">
                   Check-in QR Pass
                 </div>
                 <div style="display:inline-block;background-color:#FFFFFF;padding:10px;border-radius:12px;">
                   <img src="cid:helio-ticket-qr" alt="Ticket QR Code (${safeTicketKey})" width="180" height="180" style="display:block;width:180px;height:180px;border:0;" />
                 </div>
                 <div style="font-family:'SFMono-Regular',Consolas,monospace;font-size:13px;font-weight:700;color:#E2E8F0;letter-spacing:0.05em;margin-top:12px;">
                   ${safeTicketKey}
                 </div>
               </div>`
            : ''
        }
      </div>

      <div style="padding:16px 28px;border-top:1px solid #232B3A;font-size:12px;color:#64748B;">
        Sent by Helio Events (${escapeHtml(sender)}). Reply to this email if you have questions about your registration.
      </div>
    </div>
  </div>
</body>
</html>`;

  const text = [
    `HELIO EVENTS — ${copy.heading}`,
    '',
    `Hi ${payload.name},`,
    copy.intro,
    '',
    `Event: ${payload.eventName}`,
    `Status: ${payload.status}`,
    `Start: ${formattedStart}`,
    formattedEnd ? `End: ${formattedEnd}` : null,
    `Location: ${locationText}`,
    payload.virtualUrl ? `Join Link: ${payload.virtualUrl}` : null,
    `Ticket Tier: ${payload.ticketName || 'General Admission'}`,
    includeQr ? `Ticket Key: ${payload.ticketKey}` : null,
    payload.notes ? `Notes: ${payload.notes}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const info = await transporter.sendMail({
    from: `"Helio Events" <${sender}>`,
    replyTo: sender,
    to: payload.to,
    subject: copy.subject,
    text,
    html,
    attachments: qrBuffer
      ? [
          {
            filename: 'ticket-qr.png',
            content: qrBuffer,
            cid: 'helio-ticket-qr',
            contentType: 'image/png',
            contentDisposition: 'inline',
          },
        ]
      : undefined,
  });

  return { messageId: info.messageId };
}

export async function sendSignupOtpEmail(payload: {
  to: string;
  name?: string;
  otp: string;
}): Promise<{ messageId: string }> {
  const transporter = getMailTransporter();
  const sender = process.env.GMAIL_USER!;
  const greetingName = payload.name?.trim() ? escapeHtml(payload.name.trim()) : 'there';
  const safeOtp = escapeHtml(payload.otp);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verify your Helio Events account</title>
</head>
<body style="margin:0;padding:0;background-color:#0b0e14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#eef0f5;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0b0e14;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background-color:#11141c;border:1px solid #242936;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="padding:28px 28px 20px;">
              <div style="font-size:13px;font-weight:700;letter-spacing:0.04em;color:#60a5fa;margin-bottom:10px;">
                HELIO EVENTS
              </div>
              <h1 style="margin:0 0 8px;font-size:20px;font-weight:600;color:#eef0f5;">
                Verify your email address
              </h1>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#a3a9b8;">
                Hi ${greetingName}, use the 6-digit verification code below to finish creating your Helio Events account.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 24px;" align="center">
              <div style="background-color:#0b0d14;border:1px solid #242936;border-radius:10px;padding:18px 24px;text-align:center;">
                <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#ffffff;">
                  ${safeOtp}
                </div>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 28px;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#7a8296;">
                This code expires in 10 minutes. If you did not request this, you can safely ignore this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Hi ${payload.name?.trim() || 'there'},`,
    '',
    `Your Helio Events verification code is: ${payload.otp}`,
    '',
    'This code expires in 10 minutes. If you did not request this, you can safely ignore this email.',
  ].join('\n');

  const info = await transporter.sendMail({
    from: `"Helio Events" <${sender}>`,
    replyTo: sender,
    to: payload.to,
    subject: `${payload.otp} is your Helio Events verification code`,
    text,
    html,
  });

  return { messageId: info.messageId };
}
