// Stripe Checkout over the REST API (no SDK). Without STRIPE_SECRET_KEY,
// local development grants plans instantly and marks them as test payments.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { db, now, tx, adjustCredits } from './db.js';
import { PLANS } from './plans.js';

const KEY = process.env.STRIPE_SECRET_KEY || '';
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
export const stripeEnabled = () => Boolean(KEY);
export const devBillingAllowed = () => !KEY && process.env.NODE_ENV !== 'production';

async function stripe(path, params) {
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error?.message || 'Stripe error');
  return body;
}

export async function createCheckout(user, planId, baseUrl) {
  const p = PLANS[planId];
  if (!p || p.price === 0) throw new Error('Unknown plan');
  const session = await stripe('checkout/sessions', {
    mode: 'subscription',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(p.price * 100),
    'line_items[0][price_data][recurring][interval]': 'month',
    'line_items[0][price_data][product_data][name]': `Who Sent You? ${p.name}`,
    client_reference_id: String(user.id),
    customer_email: user.email,
    'metadata[plan]': planId,
    'subscription_data[metadata][plan]': planId,
    'subscription_data[metadata][user_id]': String(user.id),
    success_url: `${baseUrl}/app/billing?paid=1`,
    cancel_url: `${baseUrl}/app/billing?cancelled=1`,
  });
  return session.url;
}

/** Apply a paid plan: set plan, add the month's credits, record the payment once. */
export function grantPlan(userId, planId, ref, mode) {
  const p = PLANS[planId];
  return tx(() => {
    if (db.prepare('SELECT 1 FROM payments WHERE ref = ?').get(ref)) return false;
    db.prepare('INSERT INTO payments (user_id, ref, plan, amount_cents, mode, ts) VALUES (?, ?, ?, ?, ?, ?)')
      .run(userId, ref, planId, p.price * 100, mode, now());
    db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(planId, userId);
    adjustCredits(userId, p.credits, `${p.name} plan credits${mode === 'test' ? ' (test, no payment)' : ''}`);
    // Campaigns paused for lack of credits can run again.
    db.prepare("UPDATE campaigns SET status = 'active' WHERE user_id = ? AND status = 'out_of_credits'").run(userId);
    return true;
  });
}

function verifySignature(raw, header) {
  const parts = Object.fromEntries(String(header || '').split(',').map((kv) => kv.split('=')));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;
  const want = createHmac('sha256', WEBHOOK_SECRET).update(`${parts.t}.${raw}`).digest();
  const got = Buffer.from(parts.v1, 'hex');
  return want.length === got.length && timingSafeEqual(want, got);
}

export function handleWebhook(req, res) {
  const raw = req.body.toString('utf8');
  if (!WEBHOOK_SECRET || !verifySignature(raw, req.headers['stripe-signature'])) {
    return res.status(400).send('Bad signature');
  }
  const event = JSON.parse(raw);
  const obj = event.data.object;
  if (event.type === 'checkout.session.completed') {
    const userId = Number(obj.client_reference_id);
    db.prepare('UPDATE users SET stripe_customer = ? WHERE id = ?').run(obj.customer, userId);
    // First month is credited from the invoice below; this only links the customer.
  }
  if (event.type === 'invoice.paid') {
    const planId = obj.parent?.subscription_details?.metadata?.plan
      || obj.subscription_details?.metadata?.plan || obj.lines?.data?.[0]?.metadata?.plan;
    const user = db.prepare('SELECT id FROM users WHERE stripe_customer = ?').get(obj.customer)
      || db.prepare('SELECT id FROM users WHERE id = ?').get(Number(obj.parent?.subscription_details?.metadata?.user_id || obj.subscription_details?.metadata?.user_id || 0));
    if (user && PLANS[planId]) grantPlan(user.id, planId, obj.id, 'stripe');
  }
  if (event.type === 'customer.subscription.deleted') {
    db.prepare("UPDATE users SET plan = 'free' WHERE stripe_customer = ?").run(obj.customer);
  }
  res.json({ received: true });
}
