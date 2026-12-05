import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { db, now, tx, adjustCredits } from './db.js';
import { PLANS } from './plans.js';

const SESSION_DAYS = 30;
const COOKIE = 'tfx_session';

export function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = scryptSync(pw, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export function verifyPassword(pw, stored) {
  if (!stored || !stored.includes(':')) return false; // Google-only accounts have no password
  const [salt, key] = stored.split(':');
  const want = Buffer.from(key, 'hex');
  const got = scryptSync(pw, Buffer.from(salt, 'hex'), 64);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function createUser({ email, name, password, passHash, googleSub = null }) {
  return tx(() => {
    const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase();
    const first = db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0;
    const isAdmin = first || (adminEmail && email === adminEmail) ? 1 : 0;
    const r = db.prepare(
      'INSERT INTO users (email, name, pass_hash, google_sub, is_admin, api_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(email, name, passHash ?? (password ? hashPassword(password) : ''), googleSub, isAdmin, 'tfx_' + randomBytes(20).toString('hex'), now());
    const id = Number(r.lastInsertRowid);
    adjustCredits(id, PLANS.free.credits, 'Welcome credits (Launch plan)');
    return id;
  });
}

export function startSession(res, userId) {
  const token = randomBytes(32).toString('hex');
  const expires = now() + SESSION_DAYS * 864e5;
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expires);
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_DAYS * 864e5, path: '/',
  });
}

export function endSession(req, res) {
  const token = readCookie(req, COOKIE);
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.clearCookie(COOKIE, { path: '/' });
}

export function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

/** Attach req.user when a valid session cookie is present. */
export function loadUser(req, _res, next) {
  const token = readCookie(req, COOKIE);
  req.user = null;
  if (token) {
    const u = db.prepare(
      'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?'
    ).get(token, now());
    if (u) req.user = u;
  }
  next();
}

export function requireUser(req, res, next) {
  if (!req.user) return res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.redirect('/login');
  if (!req.user.is_admin) return res.status(403).send('Admins only');
  next();
}

/** Reject cross-site form posts (cookies are SameSite=Lax; this is a second check). */
export function sameOrigin(req, res, next) {
  if (req.method !== 'POST') return next();
  const origin = req.headers.origin;
  if (origin && new URL(origin).host !== req.headers.host) return res.status(403).send('Cross-site request blocked');
  next();
}

// ---------- Email verification ----------
// Sign-ups wait in pending_signups until the person clicks the link we email them; only then
// is the account created. Only a hash of the token is stored.
const VERIFY_HOURS = 24;
const tokenHash = (t) => createHash('sha256').update(String(t)).digest('hex');

export function createPendingSignup({ email, name, password, next }) {
  const token = randomBytes(32).toString('base64url');
  tx(() => {
    db.prepare('DELETE FROM pending_signups WHERE email = ?').run(email);
    db.prepare('INSERT INTO pending_signups (token_hash, email, name, pass_hash, next, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tokenHash(token), email, name, hashPassword(password), next || '', now() + VERIFY_HOURS * 3600e3, now());
  });
  return token;
}

/** Seconds until another verification email may be sent to this address (0 = now). */
export function resendWait(email) {
  const p = db.prepare('SELECT created_at FROM pending_signups WHERE email = ? ORDER BY created_at DESC LIMIT 1').get(email);
  return p ? Math.max(0, Math.ceil((p.created_at + 60e3 - now()) / 1000)) : 0;
}

/** Consume a verification token. Returns { userId, next } or { error }. */
export function verifySignup(token) {
  return tx(() => {
    const p = db.prepare('SELECT * FROM pending_signups WHERE token_hash = ?').get(tokenHash(token));
    if (!p) return { error: 'This verification link is invalid or has already been used.' };
    db.prepare('DELETE FROM pending_signups WHERE token_hash = ?').run(p.token_hash);
    if (p.expires_at < now()) return { error: 'This verification link has expired. Sign up again to get a new one.' };
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(p.email);
    if (existing) return { userId: existing.id, next: p.next };
    return { userId: createUser({ email: p.email, name: p.name, passHash: p.pass_hash }), next: p.next };
  });
}

// ---------- Google sign-in (OpenID Connect, authorization-code flow) ----------
const GOOGLE_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
export const googleEnabled = () => Boolean(GOOGLE_ID && GOOGLE_SECRET);

export function googleAuthUrl(redirectUri, state) {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({ client_id: GOOGLE_ID, redirect_uri: redirectUri, response_type: 'code',
    scope: 'openid email profile', state, prompt: 'select_account' }).toString();
  return u.toString();
}

/** Exchange the code for an ID token and return the verified Google profile. */
export async function googleProfile(code, redirectUri) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: GOOGLE_ID, client_secret: GOOGLE_SECRET, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
  });
  const body = await res.json();
  if (!res.ok || !body.id_token) throw new Error(body.error_description || body.error || 'Google did not return an ID token');
  // The ID token came straight from Google's token endpoint over TLS, so its signature need not be
  // re-checked (OpenID Connect Core 3.1.3.7). The claims are still validated.
  const claims = JSON.parse(Buffer.from(body.id_token.split('.')[1], 'base64url').toString('utf8'));
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss)) throw new Error('Wrong token issuer');
  if (claims.aud !== GOOGLE_ID) throw new Error('Token was issued to another app');
  if (claims.exp * 1000 < now()) throw new Error('Token expired');
  if (!claims.email || claims.email_verified !== true) throw new Error('Your Google account email is not verified');
  return { sub: String(claims.sub), email: String(claims.email).toLowerCase(), name: String(claims.name || claims.email.split('@')[0]).slice(0, 80) };
}

/** Find or create the account for a Google profile. Google has already verified the email. */
export function userForGoogle({ sub, email, name }) {
  return tx(() => {
    const bySub = db.prepare('SELECT id FROM users WHERE google_sub = ?').get(sub);
    if (bySub) return bySub.id;
    const byEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (byEmail) {
      db.prepare('UPDATE users SET google_sub = ? WHERE id = ?').run(sub, byEmail.id);
      return byEmail.id;
    }
    db.prepare('DELETE FROM pending_signups WHERE email = ?').run(email);
    return createUser({ email, name, googleSub: sub });
  });
}
