const {
  ALLOWED_EVENTS,
  ALLOWED_RAIDS,
  applySecurityHeaders,
  checkRateLimit,
  dbQuery,
  ensureSchema,
  generateToken,
  getBearerToken,
  getClientIp,
  hashToken,
  isDbConfigured,
  isOriginAllowed,
  parseJsonBody,
  safeEqualHash,
  sanitizeCallsign,
  sanitizeRoomCode,
  sendError
} = require('./_neon');

const ROOM_TTL_MS = 15 * 60 * 1000;
const MAX_SDP_CHARS = 16000;

function sanitizePilotState(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const num = (v, min, max, def = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
  };
  return {
    callsign: sanitizeCallsign(raw.callsign || 'PILOT') || 'PILOT',
    ship: String(raw.ship || 'kestrel').replace(/[^a-z]/gi, '').slice(0, 12),
    x: Number(num(raw.x, -30, 30, 0).toFixed(2)),
    y: Number(num(raw.y, -20, 20, 0).toFixed(2)),
    z: Number(num(raw.z, -10, 10, 0).toFixed(2)),
    roll: Number(num(raw.roll, -7, 7, 0).toFixed(3)),
    hullPct: Math.round(num(raw.hullPct, 0, 100, 100)),
    shieldPct: Math.round(num(raw.shieldPct, 0, 100, 100)),
    downed: Boolean(raw.downed),
    ts: Date.now()
  };
}

function sanitizeBossState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const num = (v, min, max, def = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
  };
  return {
    seq: Math.floor(num(raw.seq, 0, 1e9, 0)),
    hpA: Math.round(num(raw.hpA, 0, 100000, 0)),
    maxHpA: Math.round(num(raw.maxHpA, 1, 100000, 1)),
    hpB: Math.round(num(raw.hpB, 0, 100000, 0)),
    maxHpB: Math.round(num(raw.maxHpB, 1, 100000, 1)),
    ts: Date.now()
  };
}

function resolveMemberRole(room, rawToken) {
  if (!rawToken) return null;
  const th = hashToken(rawToken);
  if (room.host_token_hash && safeEqualHash(th, room.host_token_hash.trim())) return 'host';
  if (room.guest_token_hash && safeEqualHash(th, room.guest_token_hash.trim())) return 'guest';
  return null;
}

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
    console.error('[coop] config error:', err.message);
    return sendError(res, 503, 'Database configuration error');
  }
  if (!configured) {
    return res.status(200).json({ ok: true, mode: 'local', rooms: [] });
  }

  try {
    await ensureSchema();
    const ip = getClientIp(req);
    if (req.method === 'GET' && !req.query?.code) {
      await dbQuery(`DELETE FROM coop_rooms WHERE expires_at < NOW()`);
    }

    if (req.method === 'GET') {
      if (!checkRateLimit(`coop_get:${ip}`, 90)) return sendError(res, 429, 'Rate limit exceeded');
      const code = sanitizeRoomCode(req.query?.code);
      if (code) {
        const { rows } = await dbQuery(
          `SELECT code, raid_id, status, host_callsign, guest_callsign, host_token_hash, guest_token_hash,
                  host_state, guest_state, boss_state, offer_sdp, answer_sdp, updated_at
           FROM coop_rooms WHERE code = $1 AND expires_at > NOW() LIMIT 1`,
          [code]
        );
        if (!rows.length) return sendError(res, 404, 'Room not found');
        const rm = rows[0];
        const role = resolveMemberRole(rm, getBearerToken(req));
        // Never leak SDP or internal token hashes to non-members
        if (!role) {
          return res.status(200).json({
            ok: true,
            mode: 'neon',
            room: {
              code: rm.code,
              raid_id: rm.raid_id,
              status: rm.status,
              host_callsign: rm.host_callsign,
              guest_callsign: rm.guest_callsign,
              updated_at: rm.updated_at
            }
          });
        }
        return res.status(200).json({
          ok: true,
          mode: 'neon',
          role,
          room: {
            code: rm.code,
            raid_id: rm.raid_id,
            status: rm.status,
            host_callsign: rm.host_callsign,
            guest_callsign: rm.guest_callsign,
            host_state: rm.host_state,
            guest_state: rm.guest_state,
            boss_state: rm.boss_state,
            offer_sdp: role === 'guest' ? rm.offer_sdp : undefined,
            answer_sdp: role === 'host' ? rm.answer_sdp : undefined,
            updated_at: rm.updated_at
          }
        });
      }

      const { rows } = await dbQuery(
        `SELECT code, raid_id, status, host_callsign, guest_callsign, updated_at
         FROM coop_rooms
         WHERE status = 'waiting' AND guest_token_hash IS NULL AND expires_at > NOW()
         ORDER BY updated_at DESC
         LIMIT 20`
      );
      return res.status(200).json({ ok: true, mode: 'neon', rooms: rows });
    }

    if (req.method === 'POST') {
      const parsed = parseJsonBody(req);
      if (!parsed.ok) return sendError(res, parsed.status, parsed.error);
      const body = parsed.value;
      const action = String(body.action || '');
      const code = sanitizeRoomCode(body.code);
      const callsign = sanitizeCallsign(body.callsign || 'PILOT') || 'PILOT';
      if (!code || code.length < 4) return sendError(res, 400, 'Invalid room code (4-8 chars)');

      if (action === 'host') {
        if (!checkRateLimit(`coop_host:${ip}`, 15)) return sendError(res, 429, 'Too many rooms created');
        await dbQuery(`DELETE FROM coop_rooms WHERE expires_at < NOW()`);
        const raidId = ALLOWED_RAIDS.has(body.raidId) ? body.raidId : 'raid_01';
        const { rows: exists } = await dbQuery(`SELECT code FROM coop_rooms WHERE code = $1 LIMIT 1`, [code]);
        if (exists.length) return sendError(res, 409, 'Room code already active');

        const hostToken = generateToken();
        const hostTokenHash = hashToken(hostToken);
        const expiresAt = new Date(Date.now() + ROOM_TTL_MS).toISOString();
        const pilotState = sanitizePilotState(body.pilot || { callsign });
        const offerSdp = typeof body.offer === 'string' && body.offer.length <= MAX_SDP_CHARS ? body.offer : null;

        await dbQuery(
          `INSERT INTO coop_rooms (code, raid_id, status, host_callsign, host_token_hash, host_state, offer_sdp, updated_at, expires_at)
           VALUES ($1, $2, 'waiting', $3, $4, $5::jsonb, $6, NOW(), $7)`,
          [code, raidId, callsign, hostTokenHash, JSON.stringify(pilotState), offerSdp, expiresAt]
        );
        return res.status(201).json({ ok: true, mode: 'neon', code, role: 'host', token: hostToken, raidId, expiresAt });
      }

      if (action === 'join') {
        if (!checkRateLimit(`coop_join:${ip}`, 20)) return sendError(res, 429, 'Too many join attempts');
        const { rows } = await dbQuery(
          `SELECT code, raid_id, status, host_callsign, guest_token_hash, host_state, offer_sdp FROM coop_rooms WHERE code = $1 AND expires_at > NOW() LIMIT 1`,
          [code]
        );
        if (!rows.length) return sendError(res, 404, 'Room not found');
        const rm = rows[0];
        if (rm.guest_token_hash) return sendError(res, 409, 'Room is full');

        const guestToken = generateToken();
        const guestTokenHash = hashToken(guestToken);
        const pilotState = sanitizePilotState(body.pilot || { callsign });
        const expiresAt = new Date(Date.now() + ROOM_TTL_MS).toISOString();
        const { rows: updated } = await dbQuery(
          `UPDATE coop_rooms
           SET guest_callsign = $2, guest_token_hash = $3, guest_state = $4::jsonb, status = 'ready', updated_at = NOW(), expires_at = $5
           WHERE code = $1 AND guest_token_hash IS NULL AND expires_at > NOW()
           RETURNING code, raid_id, host_callsign, host_state, offer_sdp`,
          [code, callsign, guestTokenHash, JSON.stringify(pilotState), expiresAt]
        );
        if (!updated.length) return sendError(res, 409, 'Room was just filled');
        return res.status(200).json({
          ok: true,
          mode: 'neon',
          code,
          role: 'guest',
          token: guestToken,
          raidId: updated[0].raid_id,
          host: updated[0].host_state,
          offerSdp: updated[0].offer_sdp || null
        });
      }

      // All remaining actions require a valid room member Bearer token
      const token = getBearerToken(req);
      const { rows } = await dbQuery(
        `SELECT code, raid_id, status, host_callsign, guest_callsign, host_token_hash, guest_token_hash,
                host_state, guest_state, boss_state, offer_sdp, answer_sdp
         FROM coop_rooms WHERE code = $1 AND expires_at > NOW() LIMIT 1`,
        [code]
      );
      if (!rows.length) return sendError(res, 404, 'Room not found');
      const rm = rows[0];
      const role = resolveMemberRole(rm, token);
      if (!role) return sendError(res, 401, 'Valid room member token required');

      if (action === 'signal') {
        if (!checkRateLimit(`coop_sig:${ip}`, 30)) return sendError(res, 429, 'Signaling rate limit exceeded');
        if (role === 'host' && typeof body.offer === 'string' && body.offer.length <= MAX_SDP_CHARS) {
          await dbQuery(`UPDATE coop_rooms SET offer_sdp = $2, updated_at = NOW() WHERE code = $1`, [code, body.offer]);
          return res.status(200).json({ ok: true, mode: 'neon', stored: 'offer' });
        }
        if (role === 'guest' && typeof body.answer === 'string' && body.answer.length <= MAX_SDP_CHARS) {
          await dbQuery(`UPDATE coop_rooms SET answer_sdp = $2, updated_at = NOW() WHERE code = $1`, [code, body.answer]);
          return res.status(200).json({ ok: true, mode: 'neon', stored: 'answer' });
        }
        return sendError(res, 400, 'Invalid signaling payload for role');
      }

      if (action === 'leave') {
        if (role === 'host') {
          await dbQuery(`DELETE FROM coop_rooms WHERE code = $1`, [code]);
        } else {
          await dbQuery(
            `UPDATE coop_rooms SET guest_callsign = NULL, guest_token_hash = NULL, guest_state = '{}'::jsonb, answer_sdp = NULL, status = 'waiting', updated_at = NOW() WHERE code = $1`,
            [code]
          );
          await dbQuery(
            `INSERT INTO coop_events (room_code, sender_role, event_type, payload) VALUES ($1, $2, 'leave', $3::jsonb)`,
            [code, role, JSON.stringify({ callsign: rm.guest_callsign || 'GUEST' })]
          );
        }
        return res.status(200).json({ ok: true, mode: 'neon' });
      }

      if (action === 'sync') {
        if (!checkRateLimit(`coop_sync:${code}:${role}`, 180)) return sendError(res, 429, 'Sync rate limit exceeded');
        const expiresAt = new Date(Date.now() + ROOM_TTL_MS).toISOString();
        const pilotState = sanitizePilotState(body.pilot || { callsign });
        if (role === 'host') {
          const bossState = body.bossState ? sanitizeBossState(body.bossState) : null;
          if (bossState) {
            await dbQuery(
              `UPDATE coop_rooms SET host_state = $2::jsonb, boss_state = $3::jsonb, status = 'active', updated_at = NOW(), expires_at = $4 WHERE code = $1`,
              [code, JSON.stringify(pilotState), JSON.stringify(bossState), expiresAt]
            );
          } else {
            await dbQuery(
              `UPDATE coop_rooms SET host_state = $2::jsonb, updated_at = NOW(), expires_at = $3 WHERE code = $1`,
              [code, JSON.stringify(pilotState), expiresAt]
            );
          }
        } else {
          await dbQuery(
            `UPDATE coop_rooms SET guest_state = $2::jsonb, updated_at = NOW(), expires_at = $3 WHERE code = $1`,
            [code, JSON.stringify(pilotState), expiresAt]
          );
        }

        if (Array.isArray(body.events)) {
          for (const ev of body.events.slice(0, 8)) {
            if (!ev || !ALLOWED_EVENTS.has(ev.type)) continue;
            const safePayload = {
              type: ev.type,
              raidId: ALLOWED_RAIDS.has(ev.raidId) ? ev.raidId : undefined,
              slot: ev.slot === 'B' ? 'B' : ev.slot === 'A' ? 'A' : undefined,
              dmg: ev.dmg !== undefined ? Math.max(0, Math.min(2000, Math.floor(Number(ev.dmg) || 0))) : undefined,
              msg: typeof ev.msg === 'string' ? ev.msg.slice(0, 80) : undefined,
              callsign: sanitizeCallsign(ev.callsign || callsign)
            };
            await dbQuery(
              `INSERT INTO coop_events (room_code, sender_role, event_type, payload) VALUES ($1, $2, $3, $4::jsonb)`,
              [code, role, ev.type, JSON.stringify(safePayload)]
            );
          }
        }

        const sinceSeq = Math.max(0, Math.floor(Number(body.sinceSeq) || 0));
        const { rows: evRows } = await dbQuery(
          `SELECT seq, sender_role, event_type, payload FROM coop_events WHERE room_code = $1 AND seq > $2 ORDER BY seq ASC LIMIT 40`,
          [code, sinceSeq]
        );
        const { rows: latest } = await dbQuery(
          `SELECT status, host_callsign, guest_callsign, host_state, guest_state, boss_state, offer_sdp, answer_sdp FROM coop_rooms WHERE code = $1 LIMIT 1`,
          [code]
        );
        const cur = latest[0] || rm;
        const maxSeq = evRows.length ? Number(evRows[evRows.length - 1].seq) : sinceSeq;
        return res.status(200).json({
          ok: true,
          mode: 'neon',
          role,
          peer: role === 'host' ? cur.guest_state : cur.host_state,
          peerCallsign: role === 'host' ? cur.guest_callsign : cur.host_callsign,
          bossState: cur.boss_state,
          offerSdp: role === 'guest' ? cur.offer_sdp : undefined,
          answerSdp: role === 'host' ? cur.answer_sdp : undefined,
          lastSeq: maxSeq,
          events: evRows
            .filter((r) => r.sender_role !== role)
            .map((r) => ({ ...r.payload, seq: Number(r.seq), id: `seq_${r.seq}` }))
        });
      }

      return sendError(res, 400, 'Unknown action');
    }

    return sendError(res, 405, 'Method not allowed');
  } catch (err) {
    if (err?.code === '23505') return sendError(res, 409, 'Room code already active');
    console.error('[coop] error:', err.message);
    return sendError(res, 500, 'Internal server error');
  }
};
