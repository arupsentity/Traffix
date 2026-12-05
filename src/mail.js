// Outgoing email over SMTP (Google Workspace/Gmail, Brevo, Zoho, SES, Resend SMTP, etc.).
import nodemailer from 'nodemailer';

const HOST = process.env.SMTP_HOST || '';
const FROM = process.env.MAIL_FROM || process.env.SMTP_USER || 'Traffix <no-reply@localhost>';
const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

export const mailEnabled = () => Boolean(HOST);

const transport = HOST
  ? nodemailer.createTransport({
    host: HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined,
  })
  : null;

/** Send an email. In production, missing SMTP is a hard error; never log verification links. */
export async function sendMail({ to, subject, text, html }) {
  if (!transport) {
    if (isProduction) {
      throw new Error('Email delivery is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM to the production environment.');
    }

    // Local-only development fallback. Never use this path on a deployed server.
    console.log(`\n[mail] Local development only: email not sent.\n  To: ${to}\n  Subject: ${subject}\n  ${text.replace(/\n/g, '\n  ')}\n`);
    return false;
  }

  await transport.sendMail({ from: FROM, to, subject, text, html });
  return true;
}
