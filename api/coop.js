const { ensureSchema, getDatabaseUrl, neonQuery } = require('./_neon');

module.exports = async function handler(req, res) {
  if (!getDatabaseUrl()) {
    return res.status(200).json({ ok: true, mode: 'local', rooms: [] });
  }
  try {
    await ensureSchema();
    // Prune stale rooms older than 10 minutes
    await neonQuery(`DELETE FROM coop_rooms WHERE updated_at < NOW() - INTERVAL '10 minutes'`);

    if (req.method === 'GET') {
      const code = String(req.query?.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (code) {
        const { rows } = await neonQuery(
          `SELECT code, raid_id, host_callsign, guest_callsign, state, updated_at FROM coop_rooms WHERE code = $1 LIMIT 1`,
          [code]
        );
        return res.status(200).json({ ok: true, mode: 'neon', room: rows[0] || null });
      }
      const { rows } = await neonQuery(
        `SELECT code, raid_id, host_callsign, guest_callsign, updated_at FROM coop_rooms ORDER BY updated_at DESC LIMIT 20`
      );
      return res.status(200).json({ ok: true, mode: 'neon', rooms: rows });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const action = String(body.action || '');
      const code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const callsign = String(body.callsign || 'PILOT').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, 14) || 'PILOT';
      if (!code) return res.status(400).json({ ok: false, error: 'Missing room code' });

      if (action === 'host') {
        const raidId = String(body.raidId || 'raid_01').slice(0, 16);
        const initState = JSON.stringify({ host: body.pilot || null, guest: null, events: [], offer: body.offer || null });
        await neonQuery(
          `INSERT INTO coop_rooms (code, raid_id, host_callsign, guest_callsign, state, updated_at)
           VALUES ($1, $2, $3, NULL, $4::jsonb, NOW())
           ON CONFLICT (code) DO UPDATE SET raid_id = EXCLUDED.raid_id, host_callsign = EXCLUDED.host_callsign, state = EXCLUDED.state, updated_at = NOW()`,
          [code, raidId, callsign, initState]
        );
        return res.status(200).json({ ok: true, mode: 'neon', code });
      }

      if (action === 'join') {
        const { rows } = await neonQuery(`SELECT state FROM coop_rooms WHERE code = $1 LIMIT 1`, [code]);
        if (!rows.length) return res.status(404).json({ ok: false, error: 'Room not found' });
        const st = rows[0].state || {};
        st.guest = body.pilot || { callsign };
        if (body.answer) st.answer = body.answer;
        await neonQuery(
          `UPDATE coop_rooms SET guest_callsign = $2, state = $3::jsonb, updated_at = NOW() WHERE code = $1`,
          [code, callsign, JSON.stringify(st)]
        );
        return res.status(200).json({ ok: true, mode: 'neon', room: st });
      }

      if (action === 'sync') {
        const role = body.role === 'guest' ? 'guest' : 'host';
        const { rows } = await neonQuery(`SELECT state FROM coop_rooms WHERE code = $1 LIMIT 1`, [code]);
        if (!rows.length) return res.status(404).json({ ok: false, error: 'Room expired' });
        const st = rows[0].state || {};
        st[role] = body.pilot || st[role];
        if (Array.isArray(body.events) && body.events.length) {
          const prev = Array.isArray(st.events) ? st.events.slice(-24) : [];
          st.events = prev.concat(body.events.slice(-12));
        }
        await neonQuery(`UPDATE coop_rooms SET state = $2::jsonb, updated_at = NOW() WHERE code = $1`, [code, JSON.stringify(st)]);
        return res.status(200).json({ ok: true, mode: 'neon', state: st });
      }

      return res.status(400).json({ ok: false, error: 'Unknown action' });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
