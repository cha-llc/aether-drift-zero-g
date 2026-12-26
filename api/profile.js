const {
  applySecurityHeaders,
  checkRateLimit,
  dbQuery,
  ensureSchema,
  generateToken,
  getBearerToken,
  getClientIp,
  hashSecret,
  hashToken,
  isDbConfigured,
  isOriginAllowed,
  parseJsonBody,
  sanitizeCallsign,
  sendError,
  verifySecret
} = require('./_neon');

const SESSION_DAYS = 30;
const ALLOWED_PROFILE_KEYS = new Set([
  'credits', 'xp', 'totalKills', 'seenIntro', 'tutorialDone', 'eclipseUnlocked',
  'livery', 'ownedLiveries', 'medals', 'modules', 'settings', 'upgrades',
  'scores', 'sectorStats', 'lastRun', 'defeatedBosses'
]);

function validateProfilePayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const clean = {};
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_PROFILE_KEYS.has(key)) continue;
    clean[key] = raw[key];
  }
  if (clean.credits !== undefined) {
    const cr = Number(clean.credits);
    if (!Number.isFinite(cr) || cr < 0 || cr > 50000000) return null;
    clean.credits = Math.floor(cr);
  }
  if (clean.xp !== undefined) {
    const xp = Number(clean.xp);
    if (!Number.isFinite(xp) || xp < 0 || xp > 50000000) return null;
    clean.xp = Math.floor(xp);
  }
  if (Array.isArray(clean.scores)) clean.scores = clean.scores.slice(0, 10);
  if (Array.isArray(clean.medals)) clean.medals = clean.medals.slice(0, 40);
  if (Array.isArray(clean.defeatedBosses)) clean.defeatedBosses = clean.defeatedBosses.slice(0, 24);
  if (Buffer.byteLength(JSON.stringify(clean), 'utf8') > 24000) return null;
  return clean;
}

async function resolveSession(req) {
  const token = getBearerToken(req);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const { rows } = await dbQuery(
    `SELECT callsign FROM pilot_sessions WHERE token_hash = $1 AND expires_at > NOW() LIMIT 1`,
    [tokenHash]
  );
  return rows.length ? { callsign: rows[0].callsign, tokenHash } : null;
}

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end?.() || res.status(204).json({});
  if (!isOriginAllowed(req)) return sendError(res, 403, 'Origin not allowed');

  let configured = false;
  try {
    configured = isDbConfigured();
  } catch (err) {
    console.error('[profile] config error:', err.message);
    return sendError(res, 503, 'Database configuration error');
  }
  if (!configured) {
    return res.status(200).json({ ok: true, mode: 'local', profile: null });
  }

  try {
    await ensureSchema();
    const ip = getClientIp(req);

    // Authenticated GET: reads ONLY the session owner's profile
    if (req.method === 'GET') {
      if (!checkRateLimit(`prof_get:${ip}`, 30)) return sendError(res, 429, 'Rate limit exceeded');
      const session = await resolveSession(req);
      if (!session) return sendError(res, 401, 'Authentication required');

      const requested = sanitizeCallsign(req.query?.callsign || session.callsign);
      if (requested && requested !== session.callsign) return sendError(res, 403, 'Cannot access another pilot profile');

      const { rows } = await dbQuery(
        `SELECT callsign, profile_payload, profile_version, updated_at
         FROM pilot_accounts WHERE callsign = $1 LIMIT 1`,
        [session.callsign]
      );
      if (!rows.length) return sendError(res, 404, 'Account not found');
      return res.status(200).json({
        ok: true,
        mode: 'neon',
        callsign: rows[0].callsign,
        profile: rows[0].profile_payload || {},
        version: rows[0].profile_version || 1,
        updatedAt: rows[0].updated_at
      });
    }

    if (req.method === 'POST') {
      const parsed = parseJsonBody(req);
      if (!parsed.ok) return sendError(res, parsed.status, parsed.error);
      const body = parsed.value;
      const action = String(body.action || 'save');

      if (action === 'register') {
        if (!checkRateLimit(`prof_reg:${ip}`, 10)) return sendError(res, 429, 'Too many registration attempts');
        const callsign = sanitizeCallsign(body.callsign);
        const pin = String(body.pin || '').trim();
        if (callsign.length < 2) return sendError(res, 400, 'Callsign must be 2-14 characters');
        if (pin.length < 4 || pin.length > 64) return sendError(res, 400, 'PIN/passphrase must be 4-64 characters');

        const { rows: existing } = await dbQuery(`SELECT callsign FROM pilot_accounts WHERE callsign = $1 LIMIT 1`, [callsign]);
        if (existing.length) return sendError(res, 409, 'Callsign already registered');

        const initProfile = body.profile ? validateProfilePayload(body.profile) : {};
        if (body.profile && !initProfile) return sendError(res, 400, 'Invalid initial profile payload');

        const pinHash = hashSecret(pin);
        await dbQuery(
          `INSERT INTO pilot_accounts (callsign, pin_hash, profile_payload, profile_version, updated_at)
           VALUES ($1, $2, $3::jsonb, 1, NOW())`,
          [callsign, pinHash, JSON.stringify(initProfile || {})]
        );
        const token = generateToken();
        const tokenHash = hashToken(token);
        const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
        await dbQuery(
          `INSERT INTO pilot_sessions (token_hash, callsign, expires_at) VALUES ($1, $2, $3)`,
          [tokenHash, callsign, expiresAt]
        );
        return res.status(201).json({ ok: true, mode: 'neon', callsign, token, version: 1, expiresAt });
      }

      if (action === 'login') {
        if (!checkRateLimit(`prof_login:${ip}`, 15)) return sendError(res, 429, 'Too many sign-in attempts');
        const callsign = sanitizeCallsign(body.callsign);
        const pin = String(body.pin || '').trim();
        if (!callsign || !pin) return sendError(res, 400, 'Callsign and PIN required');

        const { rows } = await dbQuery(
          `SELECT callsign, pin_hash, profile_payload, profile_version FROM pilot_accounts WHERE callsign = $1 LIMIT 1`,
          [callsign]
        );
        if (!rows.length || !verifySecret(pin, rows[0].pin_hash)) {
          return sendError(res, 401, 'Invalid callsign or PIN');
        }
        const token = generateToken();
        const tokenHash = hashToken(token);
        const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
        await dbQuery(`DELETE FROM pilot_sessions WHERE expires_at < NOW()`);
        await dbQuery(
          `INSERT INTO pilot_sessions (token_hash, callsign, expires_at) VALUES ($1, $2, $3)`,
          [tokenHash, callsign, expiresAt]
        );
        return res.status(200).json({
          ok: true,
          mode: 'neon',
          callsign,
          token,
          version: rows[0].profile_version || 1,
          profile: rows[0].profile_payload || {},
          expiresAt
        });
      }

      if (action === 'logout') {
        const session = await resolveSession(req);
        if (session) await dbQuery(`DELETE FROM pilot_sessions WHERE token_hash = $1`, [session.tokenHash]);
        return res.status(200).json({ ok: true, mode: 'neon' });
      }

      if (action === 'save') {
        if (!checkRateLimit(`prof_save:${ip}`, 30)) return sendError(res, 429, 'Rate limit exceeded');
        const session = await resolveSession(req);
        if (!session) return sendError(res, 401, 'Authentication required');

        const callsign = sanitizeCallsign(body.callsign || session.callsign);
        if (callsign !== session.callsign) return sendError(res, 403, 'Cannot modify another pilot profile');

        const cleanProfile = validateProfilePayload(body.profile);
        if (!cleanProfile) return sendError(res, 400, 'Invalid profile payload');

        const expectedVersion = Number(body.expectedVersion);
        if (Number.isInteger(expectedVersion) && expectedVersion >= 1) {
          const { rows } = await dbQuery(
            `UPDATE pilot_accounts
             SET profile_payload = $2::jsonb, profile_version = profile_version + 1, updated_at = NOW()
             WHERE callsign = $1 AND profile_version = $3
             RETURNING profile_version, updated_at`,
            [session.callsign, JSON.stringify(cleanProfile), expectedVersion]
          );
          if (!rows.length) return sendError(res, 409, 'Profile version conflict — refresh before saving');
          return res.status(200).json({ ok: true, mode: 'neon', version: rows[0].profile_version, updatedAt: rows[0].updated_at });
        }

        const { rows } = await dbQuery(
          `UPDATE pilot_accounts
           SET profile_payload = $2::jsonb, profile_version = profile_version + 1, updated_at = NOW()
           WHERE callsign = $1
           RETURNING profile_version, updated_at`,
          [session.callsign, JSON.stringify(cleanProfile)]
        );
        if (!rows.length) return sendError(res, 404, 'Account not found');
        return res.status(200).json({ ok: true, mode: 'neon', version: rows[0].profile_version, updatedAt: rows[0].updated_at });
      }

      return sendError(res, 400, 'Unknown action');
    }

    return sendError(res, 405, 'Method not allowed');
  } catch (err) {
    if (err?.code === '23505') return sendError(res, 409, 'Callsign already registered');
    console.error('[profile] error:', err.message);
    return sendError(res, 500, 'Internal server error');
  }
};
