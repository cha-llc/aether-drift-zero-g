const { getDatabaseUrl, neonQuery } = require('./_neon');

module.exports = async function handler(req, res) {
  const hasDb = Boolean(getDatabaseUrl());
  if (!hasDb) {
    return res.status(200).json({
      ok: true,
      service: 'aether-drift-zero-g',
      db: 'local-fallback',
      message: 'Set DATABASE_URL from Neon in Vercel Environment Variables to enable global sync.'
    });
  }
  try {
    await neonQuery('SELECT 1 AS ok');
    return res.status(200).json({ ok: true, service: 'aether-drift-zero-g', db: 'neon-connected' });
  } catch (err) {
    return res.status(500).json({ ok: false, db: 'neon-error', error: err.message });
  }
};
