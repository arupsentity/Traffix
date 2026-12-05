// Outgoing email over SMTP (works with Google Workspace/Gmail app passwords, Brevo, Zoho, SES, Resend SMTP...).
// Without SMTP settings, emails are printed to the server terminal instead so local development still works.
import nodemailer from 'nodemailer';

const HOST = process.env.SMTP_HOST || '';
const FROM = process.env.MAIL_FROM || process.env.SMTP_USER || 'Traffix <no-reply@localhost>';

export const mailEnabled = () => Boolean(HOST);

const transport = HOST
  ? nodemailer.createTransport({
    host: HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined,
  })
  : null;

/** Send an email. Returns true when it was handed to the SMTP server, false when only logged. */
export async function sendMail({ to, subject, text, html }) {
  if (!transport) {
    console.log(`\n[mail] SMTP is not configured, so this email was NOT sent. Set SMTP_HOST in .env to send real email.\n  To: ${to}\n  Subject: ${subject}\n  ${text.replace(/\n/g, '\n  ')}\n`);
    return false;
  }
  await transport.sendMail({ from: FROM, to, subject, text, html });
  return true;
}
