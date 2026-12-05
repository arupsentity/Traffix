import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Vercel's deployed filesystem is read-only. /tmp is writable, but ephemeral:
// use it only to keep the app bootable until a persistent database is configured.
const defaultDatabasePath = process.env.VERCEL ? '/tmp/traffix.db' : 'data/traffix.db';
const file = resolve(process.env.DATABASE_PATH || defaultDatabasePath);
mkdirSync(dirname(file), { recursive: true });

export const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  credits INTEGER NOT NULL DEFAULT 0,
  is_admin INTEGER NOT NULL DEFAULT 0,
  api_key TEXT UNIQUE,
  stripe_customer TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  geo TEXT NOT NULL,
  countries TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT 'all',
  daily_min INTEGER NOT NULL,
  daily_max INTEGER NOT NULL,
  credits_per_visit INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  review_note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  ts INTEGER NOT NULL,
  ip_hash TEXT NOT NULL,
  country TEXT NOT NULL,
  device TEXT NOT NULL,
  valid INTEGER NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  credits INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS visits_campaign_day ON visits(campaign_id, day);
CREATE INDEX IF NOT EXISTS visits_dedupe ON visits(campaign_id, ip_hash, ts);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ref TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  mode TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pending_signups (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  next TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pending_signups_email ON pending_signups(email);
CREATE TABLE IF NOT EXISTS campaign_pages (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  daily_visits INTEGER,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS campaign_pages_campaign ON campaign_pages(campaign_id);
`);

// ---- Migrations for databases created by earlier versions ----
function addColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
addColumn('users', 'google_sub', 'TEXT');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL');
addColumn('visits', 'page_id', 'INTEGER');
// Every campaign has at least one landing page; older campaigns get their URL as the only page.
db.exec(`INSERT INTO campaign_pages (campaign_id, url, daily_visits, position)
  SELECT c.id, c.url, NULL, 0 FROM campaigns c WHERE NOT EXISTS (SELECT 1 FROM campaign_pages p WHERE p.campaign_id = c.id)`);
// "UK" is not an ISO country code; the United Kingdom is "GB".
db.exec(`UPDATE campaigns SET countries = trim(replace(',' || countries || ',', ',UK,', ',GB,'), ',') WHERE ',' || countries || ',' LIKE '%,UK,%'`);
db.prepare('DELETE FROM pending_signups WHERE expires_at < ?').run(Date.now());

/** Run fn inside a transaction. */
let txDepth = 0;
export function tx(fn) {
  if (txDepth > 0) return fn(); // already inside a transaction: join it
  db.exec('BEGIN IMMEDIATE');
  txDepth++;
  try {
    const out = fn();
    txDepth--;
    db.exec('COMMIT');
    return out;
  } catch (e) {
    txDepth--;
    db.exec('ROLLBACK');
    throw e;
  }
}

export const now = () => Date.now();
export const today = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

/** Add (or remove) credits and record why. */
export function adjustCredits(userId, delta, reason) {
  db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(delta, userId);
  db.prepare('INSERT INTO ledger (user_id, delta, reason, ts) VALUES (?, ?, ?, ?)').run(userId, delta, reason, now());
}


// Publisher supply network onboarding. Applications are reviewed before any site can serve campaigns.
db.exec(`
CREATE TABLE IF NOT EXISTS publisher_applications (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  website TEXT NOT NULL,
  monthly_visitors TEXT NOT NULL DEFAULT '',
  traffic_sources TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  reviewed_at INTEGER
);
CREATE INDEX IF NOT EXISTS publisher_applications_status ON publisher_applications(status, created_at);
`);

addColumn('publisher_applications', 'publisher_key', 'TEXT');
addColumn('visits', 'publisher_id', 'INTEGER');
db.exec(`
CREATE TABLE IF NOT EXISTS publisher_impressions (
  id INTEGER PRIMARY KEY,
  publisher_id INTEGER NOT NULL REFERENCES publisher_applications(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  ts INTEGER NOT NULL,
  country TEXT NOT NULL DEFAULT 'ZZ',
  device TEXT NOT NULL DEFAULT 'unknown'
);
CREATE INDEX IF NOT EXISTS publisher_impressions_daily ON publisher_impressions(publisher_id, day);
CREATE INDEX IF NOT EXISTS visits_publisher ON visits(publisher_id, ts);
`);
