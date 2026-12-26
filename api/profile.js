const { ensureSchema, getDatabaseUrl, neonQuery } = require('./_neon');

module.exports = async function handler(req, res) {
  if (!getDatabaseUrl()) {
    return res.status(200).json({ ok: true, mode: 'local', profile: null });
  }
  try {
    await ensureSchema();
    if (req.method === 'GET') {
      const callsign = String(req.query?.callsign || '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, 14);
      if (!callsign) return res.status(400).json({ ok: false, error: 'Missing callsign' });
      const { rows } = await neonQuery('SELECT payload, updated_at FROM pilot_profiles WHERE callsign = $1 LIMIT 1', [callsign]);
      return res.status(200).json({ ok: true, mode: 'neon', profile: rows[0]?.payload || null, updatedAt: rows[0]?.updated_at || null });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const callsign = String(body.callsign || '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, 14);
      if (!callsign || !body.profile || typeof body.profile !== 'object') {
        return res.status(400).json({ ok: false, error: 'Invalid callsign or profile payload' });
      }
      await neonQuery(
        `INSERT INTO pilot_profiles (callsign, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (callsign) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [callsign, JSON.stringify(body.profile)]
      );
      return res.status(200).json({ ok: true, mode: 'neon' });
    }
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
