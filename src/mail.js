// Transactional email through Brevo's HTTPS API.
// This avoids mailbox passwords, SMTP authentication, and outbound SMTP port issues.
const API_URL = 'https://api.brevo.com/v3/smtp/email';
const API_KEY = process.env.BREVO_API_KEY || '';
const FROM_RAW = process.env.MAIL_FROM || '';
const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

function parseSender(value) {
  const match = String(value).match(/^\s*(.*?)\s*<([^<>\s]+@[^<>\s]+)>\s*$/);
  if (match) return { name: match[1].replace(/^["']|["']$/g, '') || 'Who Sent You?', email: match[2] };
  if (/^[^\s<>]+@[^\s<>]+$/.test(String(value).trim())) return { name: 'Who Sent You?', email: String(value).trim() };
  return null;
}

const sender = parseSender(FROM_RAW);

export const mailEnabled = () => Boolean(API_KEY && sender);

/** Send a transactional email. Never log verification links or API credentials. */
export async function sendMail({ to, subject, text, html }) {
  if (!API_KEY || !sender) {
    if (isProduction) {
      throw new Error('Email delivery is not configured. Set BREVO_API_KEY and MAIL_FROM in the Production environment.');
    }
    console.log('[mail] Local development only: email not sent (configure BREVO_API_KEY and MAIL_FROM to test delivery).');
    return false;
  }

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: [{ email: String(to).trim() }],
      subject,
      textContent: text,
      ...(html ? { htmlContent: html } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 1000);
    throw new Error(`Brevo API rejected the email (HTTP ${response.status}): ${detail || response.statusText}`);
  }

  return true;
}
