const {
  ALLOWED_DIFFS,
  ALLOWED_MODES,
  ALLOWED_SHIPS,
  applySecurityHeaders,
  checkRateLimit,
  dbQuery,
  ensureSchema,
  getBearerToken,
  getClientIp,
  hashToken,
  isDbConfigured,
  isOriginAllowed,
  parseJsonBody,
  sanitizeCallsign,
  sendError
} = require('./_neon');

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);
  if (req.method === 'OPTIONS') {
    res.status(204);
    return res.end();
  }
  if (!isOriginAllowed(req)) return sendError(res, 403, 'Origin not allowed');
  if (!['GET', 'POST'].includes(req.method)) return sendError(res, 405, 'Method not allowed');

  let configured = false;
  try {
    configured = isDbConfigured();
  } catch (err) {
    console.error('[leaderboard] config error:', err.message);
    return sendError(res, 503, 'Database configuration error');
  }
  if (!configured) {
    return res.status(200).json({ ok: true, mode: 'local', scores: [] });
  }

  try {
    await ensureSchema();
    const ip = getClientIp(req);

    if (req.method === 'GET') {
      if (!checkRateLimit(`lb_get:${ip}`, 60)) return sendError(res, 429, 'Rate limit exceeded');
      const { rows } = await dbQuery(
        `SELECT callsign, ship, diff, mode, sector, score, verified_pilot, created_at
         FROM leaderboard
         ORDER BY score DESC, created_at ASC
         LIMIT 10`
      );
      return res.status(200).json({ ok: true, mode: 'neon', scores: rows });
    }

    if (req.method === 'POST') {
      if (!checkRateLimit(`lb_post:${ip}`, 12)) return sendError(res, 429, 'Too many score submissions');
      const parsed = parseJsonBody(req);
      if (!parsed.ok) return sendError(res, parsed.status, parsed.error);
      const body = parsed.value;

      let callsign = sanitizeCallsign(body.callsign || 'VANGUARD') || 'VANGUARD';
      const ship = ALLOWED_SHIPS.has(body.ship) ? body.ship : null;
      const diff = ALLOWED_DIFFS.has(body.diff) ? body.diff : null;
      const mode = ALLOWED_MODES.has(body.mode) ? body.mode : null;
      const sector = Math.floor(Number(body.sector));
      const score = Math.floor(Number(body.score));

      if (!ship) return sendError(res, 400, 'Invalid spacecraft');
      if (!diff) return sendError(res, 400, 'Invalid difficulty');
      if (!mode) return sendError(res, 400, 'Invalid mode');
      if (!Number.isInteger(sector) || sector < 1 || sector > 12) return sendError(res, 400, 'Invalid sector (1-12)');
      if (!Number.isInteger(score) || score <= 0 || score > 50000000) return sendError(res, 400, 'Invalid score range');

      // Optional session verification links score to authenticated pilot callsign
      let verifiedPilot = false;
      const token = getBearerToken(req);
      if (token) {
        const th = hashToken(token);
        const { rows: sRows } = await dbQuery(
          `SELECT callsign FROM pilot_sessions WHERE token_hash = $1 AND expires_at > NOW() LIMIT 1`,
          [th]
        );
        if (sRows.length) {
          callsign = sRows[0].callsign;
          verifiedPilot = true;
        }
      }

      await dbQuery(
        `INSERT INTO leaderboard (callsign, ship, diff, mode, sector, score, verified_pilot)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [callsign, ship, diff, mode, sector, score, verifiedPilot]
      );
      return res.status(201).json({ ok: true, mode: 'neon', verifiedPilot });
    }

    return sendError(res, 405, 'Method not allowed');
  } catch (err) {
    console.error('[leaderboard] error:', err.message);
    return sendError(res, 500, 'Internal server error');
  }
};
