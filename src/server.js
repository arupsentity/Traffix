import express from 'express';
import { randomBytes } from 'node:crypto';
import { db, now, today, tx, adjustCredits } from './db.js';
import { PLANS, GEOS, plan } from './plans.js';
import { verifyPassword, startSession, endSession, loadUser, requireUser, requireAdmin, sameOrigin, readCookie,
  createPendingSignup, resendWait, verifySignup, googleEnabled, googleAuthUrl, googleProfile, userForGoogle } from './auth.js';
import { sendMail, mailEnabled } from './mail.js';
import { createCheckout, grantPlan, handleWebhook, stripeEnabled, devBillingAllowed } from './billing.js';
import { handleClick, newSlug, dailyTarget, costPerVisit, campaignStats, breakdown, pagesWithToday } from './delivery.js';
import * as v from './views.js';
import { adsterraConfigured, adsterraAccountCheck } from './providers/adsterra.js';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const baseUrl = (req) => process.env.BASE_URL || `${req.protocol}://${req.get('host')}`;
const trackingLink = (req, slug) => `${baseUrl(req)}/go/${slug}`;
// Ad networks can only send visitors to a tracking link on a public address.
const isPublicBase = (req) => !/^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\]|192\.168\.|10\.)/i.test(baseUrl(req));
if (process.env.TRUST_PROXY) app.set('trust proxy', true);
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  next();
});

// Stripe needs the raw body to verify signatures, so this route comes first.
app.post('/stripe/webhook', express.raw({ type: 'application/json' }), handleWebhook);

app.get('/publisher/frame/:key', (req, res) => {
  const publisher = db.prepare("SELECT id FROM publisher_applications WHERE publisher_key = ? AND status = 'approved'").get(String(req.params.key || ''));
  if (!publisher) return res.status(404).type('html').send('Publisher placement unavailable');
  const ua = String(req.headers['user-agent'] || '');
  const device = /Mobi|Android|iPhone|iPad/i.test(ua) ? 'mobile' : 'desktop';
  const ctry = String(req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'] || 'ZZ').toUpperCase().slice(0, 2);
  const candidates = db.prepare("SELECT c.*, u.credits FROM campaigns c JOIN users u ON u.id = c.user_id WHERE c.status = 'active' AND u.credits >= c.credits_per_visit ORDER BY c.id").all();
  const eligible = candidates.filter((c) => {
    if (c.device !== 'all' && c.device !== device) return false;
    const allowed = c.countries ? c.countries.split(',') : (GEOS[c.geo]?.countries || []);
    if (allowed.length && ctry !== 'ZZ' && !allowed.includes(ctry)) return false;
    const delivered = db.prepare('SELECT COUNT(*) AS n FROM visits WHERE campaign_id = ? AND day = ? AND valid = 1').get(c.id, today()).n;
    return delivered < dailyTarget(c);
  });
  if (!eligible.length) return res.status(204).end();
  const c = eligible[Math.floor(Math.random() * eligible.length)];
  const host = new URL(c.url).hostname.replace(/^www\./, '');
  const safeName = String(c.name).replace(/[&<>\"']/g, '');
  const html = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;font:14px Arial,sans-serif}.ad{height:100px;border:1px solid #ddd;border-radius:9px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;color:#161616;text-decoration:none;background:#fff}.copy{min-width:0}.label{font-size:10px;color:#777;text-transform:uppercase;letter-spacing:.08em}.title{font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:5px 0}.host{font-size:12px;color:#666}.cta{flex:none;border-radius:6px;background:#161616;color:white;padding:9px 11px;font-weight:700;font-size:12px}</style></head><body><a class="ad" href="/go/' + encodeURIComponent(c.slug) + '" target="_top" rel="sponsored noopener"><div class="copy"><div class="label">Sponsored</div><div class="title">' + safeName + '</div><div class="host">' + host + '</div></div><span class="cta">Visit website</span></a></body></html>';
  res.set('Cache-Control', 'no-store').type('html').send(html);
});
app.get('/go/:slug', handleClick);
app.use(express.static('public', { maxAge: '1h' }));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(loadUser);
app.use(sameOrigin);

const flashOf = (req) => ({ created: 'Campaign submitted for review.', launched: 'Campaign is live. Its tracking link is ready.', approved: 'Campaign approved and running.',
  rereview: 'New landing pages saved. The campaign is back in review until they are approved.', paused: 'Campaign paused.', resumed: 'Campaign resumed.',
  saved: 'Saved.', deleted: 'Campaign deleted.', paid: 'Payment received. Credits added.', cancelled: 'Checkout cancelled.' }[Object.keys(req.query)[0]] || '');

// ---------- Marketing ----------
app.get('/', (req, res) => res.send(v.home(req.user)));
app.get('/pricing', (req, res) => res.send(v.pricingPage(req.user)));
app.get('/tools/utm', (req, res) => res.send(v.utmPage(req.user)));
app.get('/policy', (req, res) => res.send(v.policyPage(req.user)));

// ---------- Publisher supply network ----------
app.get('/publishers', (req, res) => res.send(v.publisherPage(req.user)));
app.post('/publishers/apply', (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 100);
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 200);
  const rawWebsite = String(req.body.website || '').trim();
  let website;
  try { website = new URL(rawWebsite); } catch {}
  const monthly = String(req.body.monthly_visitors || '').slice(0, 40);
  const sources = String(req.body.traffic_sources || '').slice(0, 80);
  const notes = String(req.body.notes || '').trim().slice(0, 1000);
  const fail = (message) => res.status(400).send(v.publisherPage(req.user, { error: message }));
  if (!name) return fail('Enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid business email.');
  if (!website || !['http:', 'https:'].includes(website.protocol)) return fail('Enter a valid website URL starting with https://.');
  if (!monthly || !sources) return fail('Select your monthly visitor range and primary traffic source.');
  db.prepare(`INSERT INTO publisher_applications (name, email, website, monthly_visitors, traffic_sources, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(name, email, website.toString(), monthly, sources, notes, now());
  res.send(v.publisherPage(req.user, { success: true }));
});

// ---------- Auth ----------
const safeNext = (n) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/app');
app.get('/signup', (req, res) => (req.user ? res.redirect('/app') : res.send(v.authPage({ mode: 'signup', next: req.query.plan ? '/app/billing' : '', google: googleEnabled() }))));
app.post('/signup', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const name = String(req.body.name || '').trim().slice(0, 80);
  const password = String(req.body.password || '');
  const fail = (error) => res.status(400).send(v.authPage({ mode: 'signup', error, values: { email, name }, next: req.body.next, google: googleEnabled() }));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid email address.');
  if (!name) return fail('Enter your name.');
  if (password.length < 8) return fail('Use at least 8 characters for your password.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return fail('An account with that email already exists. Log in instead.');
  const wait = resendWait(email);
  if (wait) return fail(`We just sent a verification email to that address. Check your inbox, or try again in ${wait} seconds.`);
  const token = createPendingSignup({ email, name, password, next: req.body.next });
  const link = `${baseUrl(req)}/verify?token=${encodeURIComponent(token)}`;
  try {
    await sendMail({
      to: email,
      subject: 'Confirm your email to create your Who Sent You? account',
      text: `Hi ${name},\n\nClick this link to confirm your email and create your Who Sent You? account:\n${link}\n\nThe link works once and expires in 24 hours. If you didn't sign up, ignore this email.`,
      html: `<p>Hi ${v.h(name)},</p><p>Click the button to confirm your email and create your Who Sent You? account.</p>
        <p><a href="${v.h(link)}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Confirm my email</a></p>
        <p style="color:#666;font-size:13px">Or paste this link into your browser:<br>${v.h(link)}</p>
        <p style="color:#666;font-size:13px">The link works once and expires in 24 hours. If you didn't sign up, ignore this email.</p>`,
    });
  } catch (e) {
    console.error('[mail] sending failed:', e.message);
    db.prepare('DELETE FROM pending_signups WHERE email = ?').run(email);
    return fail('We could not send the verification email. Please try again in a few minutes.');
  }
  res.send(v.checkInboxPage({ email, mailOn: mailEnabled() }));
});
app.get('/verify', (req, res) => {
  const r = verifySignup(String(req.query.token || ''));
  if (r.error) return res.status(400).send(v.authPage({ mode: 'signup', error: r.error, google: googleEnabled() }));
  startSession(res, r.userId);
  res.redirect(safeNext(r.next));
});

// Google sign-in. Register `${BASE_URL}/auth/google/callback` as an authorized redirect URI.
const googleRedirect = (req) => `${baseUrl(req)}/auth/google/callback`;
app.get('/auth/google', (req, res) => {
  if (!googleEnabled()) return res.redirect('/login');
  const state = randomBytes(24).toString('base64url');
  res.cookie('tfx_oauth', JSON.stringify({ state, next: safeNext(req.query.next) }), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 10 * 60e3, path: '/auth/google',
  });
  res.redirect(googleAuthUrl(googleRedirect(req), state));
});
app.get('/auth/google/callback', async (req, res) => {
  const loginError = (error) => res.status(400).send(v.authPage({ mode: 'login', error, google: googleEnabled() }));
  let saved = {};
  try { saved = JSON.parse(readCookie(req, 'tfx_oauth') || '{}'); } catch {}
  res.clearCookie('tfx_oauth', { path: '/auth/google' });
  if (req.query.error) return loginError('Google sign-in was cancelled.');
  if (!saved.state || saved.state !== req.query.state) return loginError('Google sign-in expired. Please try again.');
  try {
    const profile = await googleProfile(String(req.query.code || ''), googleRedirect(req));
    startSession(res, userForGoogle(profile));
    res.redirect(safeNext(saved.next));
  } catch (e) {
    console.error('[google]', e.message);
    loginError('Google sign-in failed: ' + e.message);
  }
});
app.get('/login', (req, res) => (req.user ? res.redirect('/app') : res.send(v.authPage({ mode: 'login', next: req.query.next, google: googleEnabled() }))));
app.post('/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const fail = (error) => res.status(401).send(v.authPage({ mode: 'login', error, values: { email }, next: req.body.next, google: googleEnabled() }));
  if (u && !u.pass_hash && u.google_sub) return fail('This account signs in with Google. Use "Continue with Google".');
  if (!u && db.prepare('SELECT 1 FROM pending_signups WHERE email = ? AND expires_at > ?').get(email, now())) {
    return fail('Confirm your email first: click the link we sent to your inbox.');
  }
  if (!u || !verifyPassword(String(req.body.password || ''), u.pass_hash)) return fail('Email or password is incorrect.');
  startSession(res, u.id);
  res.redirect(safeNext(req.body.next));
});
app.post('/logout', (req, res) => { endSession(req, res); res.redirect('/'); });

// ---------- Campaigns ----------
const ownCampaign = (req) => db.prepare('SELECT * FROM campaigns WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id);

app.get('/app', requireUser, (req, res) => {
  const day = today();
  const campaigns = db.prepare('SELECT * FROM campaigns WHERE user_id = ? ORDER BY id DESC').all(req.user.id).map((c) => ({
    ...c, target: dailyTarget(c, day),
    today: db.prepare('SELECT COUNT(*) AS n FROM visits WHERE campaign_id = ? AND day = ? AND valid = 1').get(c.id, day).n,
  }));
  const since = now() - 30 * 864e5;
  const q = (valid) => db.prepare('SELECT COUNT(*) AS n FROM visits v JOIN campaigns c ON c.id = v.campaign_id WHERE c.user_id = ? AND v.valid = ? AND v.ts > ?').get(req.user.id, valid, since).n;
  const totals = { today: campaigns.reduce((a, c) => a + c.today, 0), month: q(1), rejected: q(0) };
  res.send(v.dashboard(req.user, campaigns, totals, flashOf(req)));
});

app.get('/app/campaigns/new', requireUser, (req, res) => res.send(v.campaignForm(req.user)));

function validateRange(body, p) {
  const min = Math.floor(Number(body.daily_min)), max = Math.floor(Number(body.daily_max));
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 10) return { error: 'Daily minimum must be at least 10.' };
  if (max < min) return { error: 'Daily maximum must be at least the minimum.' };
  if (max > p.maxDaily) return { error: `Your plan allows up to ${p.maxDaily.toLocaleString()} visits a day. Upgrade for more.` };
  return { min, max };
}

// Country codes: accept "UK" as an alias for GB and reject anything that isn't a real ISO region.
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
function parseCountries(raw, geo) {
  const groupCountries = GEOS[geo].countries;
  const list = [...new Set(String(raw || '').toUpperCase().split(/[\s,]+/).filter(Boolean).map((cc) => (cc === 'UK' ? 'GB' : cc)))];
  const bad = list.filter((cc) => !/^[A-Z]{2}$/.test(cc) || regionNames.of(cc) === cc || (groupCountries.length && !groupCountries.includes(cc)));
  if (bad.length) return { error: `Not valid for the chosen group: ${bad.join(', ')}. Use 2-letter country codes${groupCountries.length ? ' from: ' + groupCountries.join(', ') : ' (e.g. IN, AE, US, GB)'}.` };
  return { countries: list };
}

const asList = (x) => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const bareHost = (u) => u.hostname.toLowerCase().replace(/^www\./, '');

/**
 * Landing pages: rows of page_url[] + page_visits[]. A page may be a full URL or a path on the website.
 * Pages must be on the campaign's website (or a subdomain of it). No rows = the website URL itself.
 */
function parsePages(body, site, p, dailyMin) {
  const urls = asList(body.page_url), visits = asList(body.page_visits);
  const pages = [];
  for (let i = 0; i < urls.length; i++) {
    const raw = String(urls[i] || '').trim();
    const vis = String(visits[i] ?? '').trim();
    if (!raw) { if (vis) return { error: `Landing page ${i + 1} has a visit number but no URL.` }; continue; }
    let u;
    try { u = new URL(raw, site); } catch { return { error: `Landing page "${raw}" is not a valid URL or path.` }; }
    if (!['http:', 'https:'].includes(u.protocol)) return { error: `Landing page "${raw}" must be an http or https URL.` };
    const host = bareHost(u), siteHost = bareHost(site);
    if (host !== siteHost && !host.endsWith('.' + siteHost)) return { error: `Landing page "${raw}" is not on ${siteHost}. All landing pages must be on your website.` };
    let daily = null;
    if (vis) {
      daily = Math.floor(Number(vis));
      if (!Number.isFinite(daily) || daily < 1) return { error: `Daily visits for "${raw}" must be a whole number of at least 1, or left blank.` };
      if (daily > p.maxDaily) return { error: `Daily visits for "${raw}" are above your plan's ${p.maxDaily.toLocaleString()} a day.` };
    }
    const url = u.toString();
    if (pages.some((x) => x.url === url)) return { error: `"${url}" is listed twice.` };
    pages.push({ url, daily_visits: daily });
  }
  if (pages.length > 20) return { error: 'Use at most 20 landing pages per campaign.' };
  if (!pages.length) pages.push({ url: site.toString(), daily_visits: null });
  if (pages.every((x) => x.daily_visits)) {
    const sum = pages.reduce((a, x) => a + x.daily_visits, 0);
    if (sum < dailyMin) return { error: `Your landing pages add up to ${sum.toLocaleString()} visits a day, below your daily minimum of ${dailyMin.toLocaleString()}. Raise the page numbers, leave one blank, or lower the minimum.` };
  }
  return { pages };
}

/** Save the landing page list, keeping the IDs (and today's counts) of pages that stay. */
function savePages(campaignId, pages) {
  const existing = db.prepare('SELECT id, url FROM campaign_pages WHERE campaign_id = ?').all(campaignId);
  const keep = new Set();
  pages.forEach((pg, i) => {
    const old = existing.find((e) => e.url === pg.url);
    if (old) {
      db.prepare('UPDATE campaign_pages SET daily_visits = ?, position = ? WHERE id = ?').run(pg.daily_visits, i, old.id);
      keep.add(old.id);
    } else {
      db.prepare('INSERT INTO campaign_pages (campaign_id, url, daily_visits, position) VALUES (?, ?, ?, ?)').run(campaignId, pg.url, pg.daily_visits, i);
    }
  });
  for (const e of existing) if (!keep.has(e.id)) db.prepare('DELETE FROM campaign_pages WHERE id = ?').run(e.id);
}

/** Tell admins (other than the submitter) that a landing page needs review. */
function notifyAdmins(req, c, submitter) {
  const admins = db.prepare('SELECT email FROM users WHERE is_admin = 1 AND id != ?').all(submitter.id);
  for (const a of admins) {
    sendMail({ to: a.email, subject: `Review needed: ${c.name}`,
      text: `${submitter.email} submitted "${c.name}" (${c.url}) for landing page review.\n\nReview it at ${baseUrl(req)}/admin` })
      .catch((e) => console.error('[mail] admin notice failed:', e.message));
  }
}

app.post('/app/campaigns', requireUser, (req, res) => {
  const p = plan(req.user.plan);
  const b = req.body;
  const fail = (error) => res.status(400).send(v.campaignForm(req.user, { error, v: b }));
  const name = String(b.name || '').trim().slice(0, 80);
  if (!name) return fail('Give the campaign a name.');
  let url;
  try { url = new URL(String(b.url || '').trim()); } catch { return fail('Enter your full website URL, starting with https://'); }
  if (!['http:', 'https:'].includes(url.protocol)) return fail('The website must be an http or https URL.');
  if (!GEOS[b.geo] || !p.geos.includes(b.geo)) return fail('That geo group is not included in your plan.');
  const device = ['all', 'desktop', 'mobile'].includes(b.device) ? b.device : 'all';
  const cs = parseCountries(b.countries, b.geo);
  if (cs.error) return fail(cs.error);
  const range = validateRange(b, p);
  if (range.error) return fail(range.error);
  const pg = parsePages(b, url, p, range.min);
  if (pg.error) return fail(pg.error);
  const count = db.prepare("SELECT COUNT(*) AS n FROM campaigns WHERE user_id = ? AND status != 'rejected'").get(req.user.id).n;
  if (count >= p.maxCampaigns) return fail(`Your plan includes ${p.maxCampaigns} campaign${p.maxCampaigns > 1 ? 's' : ''}. Delete one or upgrade.`);
  // Admins run the platform, so their own campaigns don't wait for review.
  const status = req.user.is_admin ? 'active' : 'pending';
  const id = tx(() => {
    const r = db.prepare(`INSERT INTO campaigns (user_id, slug, name, url, geo, countries, device, daily_min, daily_max, credits_per_visit, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(req.user.id, newSlug(), name, url.toString(), b.geo, cs.countries.join(','), device, range.min, range.max, costPerVisit(b.geo), status, now());
    const cid = Number(r.lastInsertRowid);
    savePages(cid, pg.pages);
    return cid;
  });
  if (status === 'pending') notifyAdmins(req, { name, url: url.toString() }, req.user);
  res.redirect(`/app/campaigns/${id}?${status === 'active' ? 'launched' : 'created'}`);
});

app.get('/app/campaigns/:id', requireUser, (req, res) => {
  const c = ownCampaign(req);
  if (!c) return res.status(404).send(v.notFound(req.user));
  res.send(v.campaignPage(req.user, c, {
    stats: campaignStats(c.id), countries: breakdown(c.id, 'country'), devices: breakdown(c.id, 'device'),
    reasons: breakdown(c.id, 'reason'), target: dailyTarget(c), link: trackingLink(req, c.slug), flash: flashOf(req),
    pages: pagesWithToday(c.id), error: String(req.query.error || '').slice(0, 300), publicBase: isPublicBase(req),
  }));
});

app.post('/app/campaigns/:id/pause', requireUser, (req, res) => {
  const c = ownCampaign(req);
  if (c?.status === 'active') db.prepare("UPDATE campaigns SET status = 'paused' WHERE id = ?").run(c.id);
  res.redirect(`/app/campaigns/${req.params.id}?paused`);
});
app.post('/app/campaigns/:id/resume', requireUser, (req, res) => {
  const c = ownCampaign(req);
  if (c?.status === 'paused') db.prepare("UPDATE campaigns SET status = 'active' WHERE id = ?").run(c.id);
  res.redirect(`/app/campaigns/${req.params.id}?resumed`);
});
app.post('/app/campaigns/:id/range', requireUser, (req, res) => {
  const c = ownCampaign(req);
  if (!c) return res.status(404).send(v.notFound(req.user));
  const range = validateRange(req.body, plan(req.user.plan));
  if (range.error) return res.redirect(`/app/campaigns/${c.id}`);
  db.prepare('UPDATE campaigns SET daily_min = ?, daily_max = ? WHERE id = ?').run(range.min, range.max, c.id);
  res.redirect(`/app/campaigns/${c.id}?saved`);
});
app.post('/app/campaigns/:id/pages', requireUser, (req, res) => {
  const c = ownCampaign(req);
  if (!c) return res.status(404).send(v.notFound(req.user));
  const pg = parsePages(req.body, new URL(c.url), plan(req.user.plan), c.daily_min);
  if (pg.error) return res.redirect(`/app/campaigns/${c.id}?error=${encodeURIComponent(pg.error)}#pages`);
  const before = new Set(db.prepare('SELECT url FROM campaign_pages WHERE campaign_id = ?').all(c.id).map((r) => r.url));
  const hasNewUrl = pg.pages.some((x) => !before.has(x.url));
  const needsReview = hasNewUrl && !req.user.is_admin && ['active', 'paused', 'out_of_credits'].includes(c.status);
  tx(() => {
    savePages(c.id, pg.pages);
    if (needsReview) db.prepare("UPDATE campaigns SET status = 'pending' WHERE id = ?").run(c.id);
  });
  if (needsReview) notifyAdmins(req, c, req.user);
  res.redirect(`/app/campaigns/${c.id}?${needsReview ? 'rereview' : 'saved'}`);
});
app.post('/app/campaigns/:id/delete', requireUser, (req, res) => {
  db.prepare('DELETE FROM campaigns WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.redirect('/app?deleted');
});
app.get('/app/campaigns/:id/export.csv', requireUser, (req, res) => {
  const c = ownCampaign(req);
  if (!c || !plan(req.user.plan).export) return res.status(403).send('CSV export is included from the Starter plan.');
  const rows = db.prepare('SELECT ts, country, device, valid, reason, credits FROM visits WHERE campaign_id = ? ORDER BY ts').all(c.id);
  res.set('Content-Type', 'text/csv').set('Content-Disposition', `attachment; filename="whosentyou-${c.slug}.csv"`);
  res.send(['time,country,device,valid,reason,credits', ...rows.map((r) => [new Date(r.ts).toISOString(), r.country, r.device, r.valid, r.reason, r.credits].join(','))].join('\n'));
});

// ---------- Billing ----------
app.get('/app/billing', requireUser, (req, res) => {
  res.send(v.billingPage(req.user, {
    ledger: db.prepare('SELECT * FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT 30').all(req.user.id),
    payments: db.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 30').all(req.user.id),
    stripeOn: stripeEnabled(), devMode: devBillingAllowed(), flash: flashOf(req),
  }));
});
app.post('/app/billing/checkout', requireUser, async (req, res) => {
  const planId = String(req.body.plan || '');
  if (!PLANS[planId] || planId === 'free') return res.redirect('/app/billing');
  if (stripeEnabled()) {
    try { return res.redirect(303, await createCheckout(req.user, planId, baseUrl(req))); } catch (e) { return res.status(502).send('Payment provider error: ' + v.h(e.message)); }
  }
  if (devBillingAllowed()) {
    grantPlan(req.user.id, planId, `test_${req.user.id}_${Date.now()}`, 'test');
    return res.redirect('/app/billing?paid');
  }
  res.status(503).send('Payments are not configured.');
});

app.get('/app/api', requireUser, (req, res) => res.send(v.apiPage(req.user, baseUrl(req))));

// ---------- Admin ----------
app.get('/admin', requireAdmin, (req, res) => {
  res.send(v.adminPage(req.user, {
    pending: db.prepare("SELECT c.*, u.email FROM campaigns c JOIN users u ON u.id = c.user_id WHERE c.status = 'pending' ORDER BY c.id").all()
      .map((c) => ({ ...c, pages: db.prepare('SELECT url, daily_visits FROM campaign_pages WHERE campaign_id = ? ORDER BY position, id').all(c.id) })),
    campaigns: db.prepare("SELECT c.*, u.email FROM campaigns c JOIN users u ON u.id = c.user_id WHERE c.status IN ('active','paused','out_of_credits') ORDER BY c.id DESC").all(),
    users: db.prepare('SELECT * FROM users ORDER BY id DESC LIMIT 200').all(),
    publisherApplications: db.prepare('SELECT * FROM publisher_applications ORDER BY CASE status WHEN \'pending\' THEN 0 ELSE 1 END, id DESC LIMIT 100').all(),
    publisherScript: `${baseUrl(req)}/publisher.js`,
    adsterraConfigured: adsterraConfigured(),
    providerStatus: String(req.query.provider || ''),
    link: (slug) => trackingLink(req, slug),
  }));
});
app.post('/admin/providers/adsterra/check', requireAdmin, async (req, res) => {
  if (!adsterraConfigured()) return res.redirect('/admin?provider=missing_key');
  try {
    await adsterraAccountCheck();
    return res.redirect('/admin?provider=connected');
  } catch (error) {
    return res.redirect('/admin?provider=error');
  }
});
app.post('/admin/campaigns/:id/approve', requireAdmin, (req, res) => {
  db.prepare("UPDATE campaigns SET status = 'active', review_note = '' WHERE id = ? AND status = 'pending'").run(Number(req.params.id));
  res.redirect(req.body.back === 'campaign' ? `/app/campaigns/${Number(req.params.id)}?approved` : '/admin');
});
app.post('/admin/campaigns/:id/reject', requireAdmin, (req, res) => {
  db.prepare("UPDATE campaigns SET status = 'rejected', review_note = ? WHERE id = ?").run(String(req.body.note || '').slice(0, 300), Number(req.params.id));
  res.redirect('/admin');
});
app.post('/admin/publishers/:id/approve', requireAdmin, (req, res) => {
  db.prepare("UPDATE publisher_applications SET status = 'approved', publisher_key = COALESCE(publisher_key, ?), reviewed_at = ? WHERE id = ? AND status = 'pending'").run(randomBytes(24).toString('base64url'), now(), Number(req.params.id));
  res.redirect('/admin');
});
app.post('/admin/publishers/:id/reject', requireAdmin, (req, res) => {
  db.prepare("UPDATE publisher_applications SET status = 'rejected', reviewed_at = ? WHERE id = ? AND status = 'pending'").run(now(), Number(req.params.id));
  res.redirect('/admin');
});
app.post('/admin/users/:id/credits', requireAdmin, (req, res) => {
  const delta = Math.trunc(Number(req.body.delta));
  if (delta) tx(() => adjustCredits(Number(req.params.id), delta, `Admin: ${String(req.body.reason || '').slice(0, 120)}`));
  res.redirect('/admin');
});

// ---------- REST API ----------
const api = express.Router();
api.use((req, res, next) => {
  const key = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const u = key && db.prepare('SELECT * FROM users WHERE api_key = ?').get(key);
  if (!u) return res.status(401).json({ error: 'Invalid API key' });
  if (!plan(u.plan).api) return res.status(403).json({ error: 'API access is included on Growth and Agency' });
  req.apiUser = u;
  next();
});
const apiCampaign = (req) => db.prepare('SELECT * FROM campaigns WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.apiUser.id);
const publicCampaign = (req, c) => ({ id: c.id, name: c.name, url: c.url, status: c.status, geo: c.geo, countries: c.countries ? c.countries.split(',') : [],
  device: c.device, daily_min: c.daily_min, daily_max: c.daily_max, today_target: dailyTarget(c), credits_per_visit: c.credits_per_visit, tracking_link: trackingLink(req, c.slug) });
api.get('/me', (req, res) => res.json({ email: req.apiUser.email, plan: req.apiUser.plan, credits: req.apiUser.credits }));
api.get('/campaigns', (req, res) => res.json(db.prepare('SELECT * FROM campaigns WHERE user_id = ? ORDER BY id DESC').all(req.apiUser.id).map((c) => publicCampaign(req, c))));
api.get('/campaigns/:id/stats', (req, res) => {
  const c = apiCampaign(req);
  if (!c) return res.status(404).json({ error: 'Not found' });
  res.json({ campaign: publicCampaign(req, c), days: campaignStats(c.id, 30), countries: breakdown(c.id, 'country'), rejected: breakdown(c.id, 'reason') });
});
for (const [action, from, to] of [['pause', 'active', 'paused'], ['resume', 'paused', 'active']]) {
  api.post(`/campaigns/:id/${action}`, (req, res) => {
    const c = apiCampaign(req);
    if (!c) return res.status(404).json({ error: 'Not found' });
    if (c.status !== from) return res.status(409).json({ error: `Campaign is ${c.status}` });
    db.prepare('UPDATE campaigns SET status = ? WHERE id = ?').run(to, c.id);
    res.json({ id: c.id, status: to });
  });
}
app.use('/api/v1', api);

app.use((req, res) => res.status(404).send(v.notFound(req.user)));
app.use((err, req, res, _next) => { console.error(err); res.status(500).send('Something went wrong.'); });

// Export the Express app for Vercel's serverless function entry point.
export default app;

// Keep the existing local development/start command working.
if (!process.env.VERCEL) {
  app.listen(PORT, () => console.log(`Who Sent You? running on http://localhost:${PORT}`));
}
