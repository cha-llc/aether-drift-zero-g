const { ensureSchema, getDatabaseUrl, neonQuery } = require('./_neon');

module.exports = async function handler(req, res) {
  if (!getDatabaseUrl()) {
    return res.status(200).json({ ok: true, mode: 'local', scores: [] });
  }
  try {
    await ensureSchema();
    if (req.method === 'GET') {
      const { rows } = await neonQuery(
        `SELECT callsign, ship, diff, mode, sector, score, created_at
         FROM leaderboard
         ORDER BY score DESC
         LIMIT 10`
      );
      return res.status(200).json({ ok: true, mode: 'neon', scores: rows });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const callsign = String(body.callsign || 'VANGUARD').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, 14) || 'VANGUARD';
      const ship = String(body.ship || 'VX-09 KESTREL').slice(0, 28);
      const diff = String(body.diff || 'pilot').slice(0, 12);
      const mode = String(body.mode || 'campaign').slice(0, 12);
      const sector = Math.max(1, Math.min(12, Math.floor(Number(body.sector) || 1)));
      const score = Math.max(0, Math.min(50000000, Math.floor(Number(body.score) || 0)));
      if (score <= 0) return res.status(400).json({ ok: false, error: 'Score must be positive' });

      await neonQuery(
        `INSERT INTO leaderboard (callsign, ship, diff, mode, sector, score) VALUES ($1, $2, $3, $4, $5, $6)`,
        [callsign, ship, diff, mode, sector, score]
      );
      return res.status(201).json({ ok: true, mode: 'neon' });
    }
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
