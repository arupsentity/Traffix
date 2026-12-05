// Delivery: every campaign gets a tracking link (/go/<slug>). That link is what you
// place as the destination URL in your ad-network campaigns. Each click that reaches
// it is checked, counted, charged, and forwarded to the customer's page with UTM tags.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { db, now, today, tx } from './db.js';
import { GEOS } from './plans.js';

const BOT_UA = /bot|crawl|spider|slurp|headless|phantom|puppeteer|playwright|selenium|curl|wget|python|httpclient|java\/|go-http|axios|node-fetch|preview|scan/i;
const DEDUPE_MS = 24 * 3600e3;
const SALT = process.env.IP_HASH_SALT || randomBytes(16).toString('hex');

export const newSlug = () => randomBytes(6).toString('base64url');

/** Today's target for a campaign: a stable pseudo-random number inside its daily range. */
export function dailyTarget(c, day = today()) {
  if (c.daily_max <= c.daily_min) return c.daily_min;
  const h = createHash('sha256').update(`${c.id}:${day}`).digest().readUInt32BE(0);
  return c.daily_min + (h % (c.daily_max - c.daily_min + 1));
}

export function costPerVisit(geo) {
  return (GEOS[geo] || GEOS.worldwide).cost;
}

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  return (process.env.TRUST_PROXY && fwd ? String(fwd).split(',')[0].trim() : req.socket.remoteAddress) || '0.0.0.0';
}

function country(req) {
  return String(req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'] || req.headers['x-country-code'] || 'ZZ').toUpperCase().slice(0, 2);
}

const deviceOf = (ua) => (/Mobi|Android|iPhone|iPad/i.test(ua) ? 'mobile' : 'desktop');

function withUtm(url, slug) {
  const u = new URL(url);
  if (!u.searchParams.has('utm_source')) u.searchParams.set('utm_source', 'whosentyou');
  if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', 'paid');
  if (!u.searchParams.has('utm_campaign')) u.searchParams.set('utm_campaign', slug);
  return u.toString();
}

/** Decide whether a click is a valid, chargeable visit. Returns '' when valid. */
function invalidReason(req, c, ipHash, ctry, device) {
  const ua = req.headers['user-agent'] || '';
  if (!ua || BOT_UA.test(ua)) return 'automated_agent';
  if (!req.headers['accept-language']) return 'no_language';
  if (req.headers['purpose'] === 'prefetch' || req.headers['sec-purpose']?.includes('prefetch')) return 'prefetch';
  if (c.device !== 'all' && c.device !== device) return 'device_mismatch';
  const allowed = c.countries ? c.countries.split(',') : (GEOS[c.geo]?.countries || []);
  if (allowed.length && ctry !== 'ZZ' && !allowed.includes(ctry)) return 'geo_mismatch';
  const dup = db.prepare('SELECT 1 FROM visits WHERE campaign_id = ? AND ip_hash = ? AND valid = 1 AND ts > ? LIMIT 1')
    .get(c.id, ipHash, now() - DEDUPE_MS);
  if (dup) return 'duplicate_24h';
  return '';
}

export const campaignPages = (campaignId) =>
  db.prepare('SELECT * FROM campaign_pages WHERE campaign_id = ? ORDER BY position, id').all(campaignId);

/** Landing pages with today's valid visits for each. */
export function pagesWithToday(campaignId, day = today()) {
  return campaignPages(campaignId).map((p) => ({
    ...p, today: db.prepare('SELECT COUNT(*) AS n FROM visits WHERE page_id = ? AND day = ? AND valid = 1').get(p.id, day).n,
  }));
}

/**
 * Choose the landing page for the next visitor. Pages with a daily visit number get traffic in
 * proportion to it and stop at it; pages without one share the rest evenly.
 * Returns { page, full } where full = every page has reached its own daily number.
 */
function pickPage(campaignId, day) {
  const pages = pagesWithToday(campaignId, day);
  const open = pages.filter((p) => !p.daily_visits || p.today < p.daily_visits);
  if (!open.length) return { page: pages[0], full: true };
  const weight = (p) => p.daily_visits || 1;
  open.sort((a, b) => a.today / weight(a) - b.today / weight(b) || a.position - b.position);
  return { page: open[0], full: false };
}

export function handleClick(req, res) {
  const c = db.prepare('SELECT * FROM campaigns WHERE slug = ?').get(req.params.slug);
  if (!c) return res.status(404).send('Unknown campaign');
  const firstPage = campaignPages(c.id)[0];
  // Not running: send the person on without counting or charging.
  if (c.status !== 'active') return res.redirect(302, withUtm(firstPage?.url || c.url, c.slug));

  const ua = req.headers['user-agent'] || '';
  const ipHash = createHash('sha256').update(SALT + clientIp(req)).digest('hex').slice(0, 32);
  const ctry = country(req);
  const device = deviceOf(ua);
  const day = today();

  const publisherId = Number(req.query.pub || 0);
  const publisherSig = String(req.query.sig || '');
  let verifiedPublisherId = null;
  if (Number.isSafeInteger(publisherId) && publisherId > 0 && publisherSig) {
    const publisher = db.prepare("SELECT id, publisher_key FROM publisher_applications WHERE id = ? AND status = 'approved'").get(publisherId);
    if (publisher?.publisher_key) {
      const expected = createHmac('sha256', publisher.publisher_key).update(`publisher:${publisher.id}`).digest('hex');
      const a = Buffer.from(expected); const b = Buffer.from(publisherSig);
      if (a.length === b.length && timingSafeEqual(a, b)) verifiedPublisherId = publisher.id;
    }
  }

  const dest = tx(() => {
    let reason = invalidReason(req, c, ipHash, ctry, device);
    let credits = 0;
    const { page, full } = pickPage(c.id, day);
    if (!reason) {
      const delivered = db.prepare('SELECT COUNT(*) AS n FROM visits WHERE campaign_id = ? AND day = ? AND valid = 1').get(c.id, day).n;
      const owner = db.prepare('SELECT credits FROM users WHERE id = ?').get(c.user_id);
      if (delivered >= dailyTarget(c, day)) reason = 'over_daily_target';
      else if (full) reason = 'pages_at_daily_limit';
      else if (owner.credits < c.credits_per_visit) {
        reason = 'no_credits';
        db.prepare("UPDATE campaigns SET status = 'out_of_credits' WHERE id = ?").run(c.id);
      } else {
        credits = c.credits_per_visit;
        db.prepare('UPDATE users SET credits = credits - ? WHERE id = ?').run(credits, c.user_id);
      }
    }
    db.prepare('INSERT INTO visits (campaign_id, page_id, day, ts, ip_hash, country, device, valid, reason, credits, publisher_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(c.id, page?.id ?? null, day, now(), ipHash, ctry, device, reason ? 0 : 1, reason, credits, verifiedPublisherId);
    return withUtm(page?.url || c.url, c.slug);
  });
  res.set('Cache-Control', 'no-store').set('Referrer-Policy', 'no-referrer-when-downgrade');
  res.redirect(302, dest);
}

export function campaignStats(campaignId, days = 14) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = today(Date.now() - i * 864e5);
    const r = db.prepare(`SELECT SUM(valid) AS valid, SUM(1 - valid) AS invalid, SUM(credits) AS credits
      FROM visits WHERE campaign_id = ? AND day = ?`).get(campaignId, day);
    out.push({ day, valid: r.valid || 0, invalid: r.invalid || 0, credits: r.credits || 0 });
  }
  return out;
}

export function breakdown(campaignId, field) {
  if (!['country', 'device', 'reason'].includes(field)) throw new Error('bad field');
  return db.prepare(`SELECT ${field} AS k, COUNT(*) AS n FROM visits WHERE campaign_id = ? AND ts > ? ${field === 'reason' ? "AND valid = 0" : 'AND valid = 1'}
    GROUP BY ${field} ORDER BY n DESC LIMIT 8`).all(campaignId, now() - 30 * 864e5);
}
