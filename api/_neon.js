/**
 * Dedicated Neon Serverless PostgreSQL + Security Helpers for Aether Drift: Zero-G.
 * Uses the official @neondatabase/serverless HTTP driver.
 * Never shares credentials or schema with EmpireOS, CHA Insurance Agency LLC, or Supabase.
 */
const crypto = require('node:crypto');

const MAX_BODY_BYTES = 32768; // 32 KB ceiling per API request
const ALLOWED_SHIPS = new Set(['VX-09 KESTREL', 'MK-IV BASTION', 'S-77 PHANTOM', 'X-00 ECLIPSE']);
const ALLOWED_DIFFS = new Set(['pilot', 'ace', 'veteran']);
const ALLOWED_MODES = new Set(['campaign', 'coop', 'daily', 'endless', 'bossrush']);
const ALLOWED_RAIDS = new Set(['raid_01', 'raid_02', 'raid_03', 'raid_04']);
const ALLOWED_EVENTS = new Set(['start_raid', 'boss_dmg', 'team_link', 'team_dome', 'team_pulse', 'revive', 'ping', 'leave']);

let schemaReadyPromise = null;
const rateBuckets = new Map();
let customQueryFn = null; // Injectable for deterministic unit testing only

function getDatabaseUrl() {
  const url = (process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || '').trim();
  if (!url) return '';
  // Guard against misconfigured non-Postgres or Supabase URLs
  if (/supabase\.(co|com|in)/i.test(url)) {
    throw new Error('Forbidden database provider detected: Supabase is prohibited for this project.');
  }
  if (!/^postgres(ql)?:\/\//i.test(url)) {
    throw new Error('Invalid DATABASE_URL protocol');
  }
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('Invalid DATABASE_URL'); }
  if (!parsed.hostname.toLowerCase().endsWith('.neon.tech')) {
    throw new Error('Dedicated Neon hostname required');
  }
  return url;
}

function setQueryExecutorForTests(fn) {
  customQueryFn = fn;
  schemaReadyPromise = null;
}

function resetRateLimitsForTests() {
  rateBuckets.clear();
}

async function dbQuery(query, params = []) {
  if (customQueryFn) {
    const rows = await customQueryFn(query, params);
    return { configured: true, rows: Array.isArray(rows) ? rows : [] };
  }
  const url = getDatabaseUrl();
  if (!url) return { configured: false, rows: [] };
  const { neon } = require('@neondatabase/serverless');
  const sql = neon(url);
  const rows = await sql.query(query, params);
  return { configured: true, rows: Array.isArray(rows) ? rows : (rows?.rows || []) };
}

async function ensureSchema() {
  if (customQueryFn) return true;
  if (!getDatabaseUrl()) return false;
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await dbQuery(`
        CREATE TABLE IF NOT EXISTS pilot_accounts (
          callsign VARCHAR(16) PRIMARY KEY,
          pin_hash TEXT NOT NULL,
          profile_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
          profile_version INTEGER NOT NULL DEFAULT 1,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await dbQuery(`
        CREATE TABLE IF NOT EXISTS pilot_sessions (
          token_hash CHAR(64) PRIMARY KEY,
          callsign VARCHAR(16) NOT NULL REFERENCES pilot_accounts(callsign) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL
        );
      `);
      await dbQuery(`
        CREATE TABLE IF NOT EXISTS leaderboard (
          id BIGSERIAL PRIMARY KEY,
          callsign VARCHAR(16) NOT NULL,
          ship VARCHAR(32) NOT NULL,
          diff VARCHAR(16) NOT NULL,
          mode VARCHAR(16) NOT NULL DEFAULT 'campaign',
          sector SMALLINT NOT NULL DEFAULT 1 CHECK (sector BETWEEN 1 AND 12),
          score INTEGER NOT NULL CHECK (score > 0 AND score <= 50000000),
          verified_pilot BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await dbQuery(`
        CREATE TABLE IF NOT EXISTS coop_rooms (
          code VARCHAR(8) PRIMARY KEY,
          raid_id VARCHAR(16) NOT NULL,
          status VARCHAR(16) NOT NULL DEFAULT 'waiting',
          host_callsign VARCHAR(16) NOT NULL,
          guest_callsign VARCHAR(16),
          host_token_hash CHAR(64) NOT NULL,
          guest_token_hash CHAR(64),
          host_state JSONB NOT NULL DEFAULT '{}'::jsonb,
          guest_state JSONB NOT NULL DEFAULT '{}'::jsonb,
          boss_state JSONB NOT NULL DEFAULT '{}'::jsonb,
          offer_sdp TEXT,
          answer_sdp TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL
        );
      `);
      await dbQuery(`
        CREATE TABLE IF NOT EXISTS coop_events (
          seq BIGSERIAL PRIMARY KEY,
          room_code VARCHAR(8) NOT NULL REFERENCES coop_rooms(code) ON DELETE CASCADE,
          sender_role VARCHAR(8) NOT NULL CHECK (sender_role IN ('host', 'guest')),
          event_type VARCHAR(24) NOT NULL,
          payload JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      // Keep automatic bootstrap equivalent to the checked-in migration.
      for (const index of [
        'CREATE INDEX IF NOT EXISTS idx_pilot_sessions_callsign ON pilot_sessions(callsign)',
        'CREATE INDEX IF NOT EXISTS idx_pilot_sessions_expires ON pilot_sessions(expires_at)',
        'CREATE INDEX IF NOT EXISTS idx_leaderboard_score ON leaderboard(score DESC, created_at ASC)',
        'CREATE INDEX IF NOT EXISTS idx_coop_rooms_status_updated ON coop_rooms(status, updated_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_coop_rooms_expires ON coop_rooms(expires_at)',
        'CREATE INDEX IF NOT EXISTS idx_coop_events_room_seq ON coop_events(room_code, seq)'
      ]) await dbQuery(index);
      return true;
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

function hashSecret(secret) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(String(secret), salt, 64).toString('hex');
  return `${salt}:${key}`;
}

function verifySecret(secret, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(String(secret), salt, 64);
    const expected = Buffer.from(keyHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function generateToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function safeEqualHash(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

function getBearerToken(req) {
  const auth = req.headers?.authorization || req.headers?.Authorization || '';
  const m = String(auth).match(/^Bearer\s+([A-Za-z0-9._\-]+)$/i);
  return m ? m[1] : '';
}

function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'] || '';
  return String(fwd).split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
}

function isOriginAllowed(req) {
  const origin = req.headers?.origin || req.headers?.Origin;
  if (!origin) return true; // Same-origin GET or curl/CLI
  try {
    const host = new URL(origin).hostname.toLowerCase();
    const parsed = new URL(origin);
    if ((host === 'localhost' || host === '127.0.0.1') && ['http:', 'https:'].includes(parsed.protocol)) return true;
    if (parsed.protocol !== 'https:') return false;
    if (host === 'aetherdriftzero.vercel.app' && !parsed.port) return true;
    if (!parsed.port && /^aether-drift-zero(?:-g)?(?:-[a-z0-9-]+)?-cj-harper-adisas-projects\.vercel\.app$/.test(host)) return true;
    const extra = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    return extra.some((allowed) => {
      try { return new URL(allowed).origin === parsed.origin; } catch { return false; }
    });
  } catch {
    return false;
  }
}

function applySecurityHeaders(req, res) {
  if (typeof res.setHeader === 'function') {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const origin = req.headers?.origin || req.headers?.Origin;
    if (origin && isOriginAllowed(req)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
  }
}

function checkRateLimit(bucketKey, limit, windowMs = 60000) {
  const now = Date.now();
  let entry = rateBuckets.get(bucketKey);
  if (!entry || now >= entry.resetAt) {
    if (rateBuckets.size >= 4000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now >= v.resetAt) rateBuckets.delete(k);
      }
      if (rateBuckets.size >= 4000 && !rateBuckets.has(bucketKey)) return false;
    }
    entry = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(bucketKey, entry);
  }
  entry.count += 1;
  return entry.count <= limit;
}

function parseJsonBody(req) {
  if (req.body === undefined || req.body === null) return { ok: true, value: {} };
  if (Array.isArray(req.body)) return { ok: false, status: 400, error: 'Invalid JSON object' };
  if (typeof req.body === 'object') {
    const size = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
    if (size > MAX_BODY_BYTES) return { ok: false, status: 413, error: 'Payload too large (max 32 KB)' };
    return { ok: true, value: req.body };
  }
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
      return { ok: false, status: 413, error: 'Payload too large (max 32 KB)' };
    }
    try {
      const parsed = JSON.parse(req.body || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? { ok: true, value: parsed } : { ok: false, status: 400, error: 'Invalid JSON object' };
    } catch {
      return { ok: false, status: 400, error: 'Malformed JSON body' };
    }
  }
  return { ok: false, status: 400, error: 'Unsupported request body' };
}

function sanitizeCallsign(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, 14);
}

function sanitizeRoomCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function sendError(res, status, message) {
  return res.status(status).json({ ok: false, error: message });
}

function isDbConfigured() {
  return Boolean(customQueryFn || getDatabaseUrl());
}

module.exports = {
  MAX_BODY_BYTES,
  ALLOWED_SHIPS,
  ALLOWED_DIFFS,
  ALLOWED_MODES,
  ALLOWED_RAIDS,
  ALLOWED_EVENTS,
  getDatabaseUrl,
  isDbConfigured,
  dbQuery,
  ensureSchema,
  hashSecret,
  verifySecret,
  generateToken,
  hashToken,
  safeEqualHash,
  getBearerToken,
  getClientIp,
  isOriginAllowed,
  applySecurityHeaders,
  checkRateLimit,
  parseJsonBody,
  sanitizeCallsign,
  sanitizeRoomCode,
  sendError,
  setQueryExecutorForTests,
  resetRateLimitsForTests
};
