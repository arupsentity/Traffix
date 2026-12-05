// Transactional email through the Hostinger mailbox SMTP service.
import nodemailer from 'nodemailer';

const SMTP_HOST = process.env.SMTP_HOST || 'smtp.hostinger.com';
const SMTP_PORT = Number(process.env.SMTP_PORT || 465);
const SMTP_SECURE = String(process.env.SMTP_SECURE ?? 'true').toLowerCase() === 'true';
const SMTP_USER = process.env.SMTP_USER || 'connect@ensual.in';
const SMTP_PASS = process.env.SMTP_PASS || '';
const MAIL_FROM = process.env.MAIL_FROM || 'Who Send You <connect@ensual.in>';
const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

const transporter = SMTP_PASS
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 15000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
    })
  : null;

export const mailEnabled = () => Boolean(transporter && SMTP_USER && MAIL_FROM);

/** Send a transactional email. Never log mailbox credentials or verification links. */
export async function sendMail({ to, subject, text, html }) {
  if (!transporter) {
    if (isProduction) {
      throw new Error('Email delivery is not configured. Set SMTP_USER, SMTP_PASS and MAIL_FROM for the Hostinger mailbox.');
    }
    console.log('[mail] Local development only: email not sent (configure Hostinger SMTP settings to test delivery).');
    return false;
  }

  await transporter.sendMail({
    from: MAIL_FROM,
    to: String(to).trim(),
    subject,
    text,
    ...(html ? { html } : {}),
  });

  return true;
}
