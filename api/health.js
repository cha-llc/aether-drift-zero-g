const { applySecurityHeaders, dbQuery, ensureSchema, isDbConfigured, sendError } = require('./_neon');

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end?.() || res.status(204).json({});
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendError(res, 405, 'Method not allowed');
  }
  const base = {
    service: 'aether-drift-zero-g',
    version: '6.0.0',
    isolation: 'dedicated-independent',
    timestamp: new Date().toISOString()
  };
  let configured = false;
  try {
    configured = isDbConfigured();
  } catch (err) {
    console.error('[health] config error:', err.message);
    return res.status(503).json({ ok: false, ...base, db: 'config-error' });
  }
  if (!configured) {
    return res.status(200).json({
      ok: true,
      ...base,
      db: 'unconfigured',
      message: 'Set a dedicated Neon DATABASE_URL in Vercel Environment Variables to activate cloud persistence.'
    });
  }
  try {
    await ensureSchema();
    const { rows } = await dbQuery('SELECT 1 AS ok');
    return res.status(200).json({
      ok: rows.length > 0,
      ...base,
      db: 'neon-connected'
    });
  } catch (err) {
    console.error('[health] db error:', err.message);
    return res.status(503).json({ ok: false, ...base, db: 'neon-error' });
  }
};
