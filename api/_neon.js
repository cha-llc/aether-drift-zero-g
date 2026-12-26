/**
 * Zero-dependency Neon Serverless PostgreSQL HTTP helper.
 * Uses Neon's built-in /sql HTTP endpoint with DATABASE_URL (or NEON_DATABASE_URL).
 */
function getDatabaseUrl() {
  return process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || '';
}

async function neonQuery(query, params = []) {
  const conn = getDatabaseUrl();
  if (!conn) return { configured: false, rows: [] };
  let host = '';
  try {
    host = new URL(conn).hostname;
  } catch {
    throw new Error('Invalid DATABASE_URL format');
  }
  const res = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Neon-Connection-String': conn
    },
    body: JSON.stringify({ query, params })
  });
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`Neon SQL error (${res.status}): ${msg.slice(0, 200)}`);
  }
  const data = await res.json();
  return { configured: true, rows: data.rows || [] };
}

async function ensureSchema() {
  await neonQuery(`
    CREATE TABLE IF NOT EXISTS leaderboard (
      id SERIAL PRIMARY KEY,
      callsign VARCHAR(16) NOT NULL,
      ship VARCHAR(32) NOT NULL,
      diff VARCHAR(16) NOT NULL,
      mode VARCHAR(16) NOT NULL DEFAULT 'campaign',
      sector SMALLINT NOT NULL DEFAULT 1,
      score INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await neonQuery(`
    CREATE TABLE IF NOT EXISTS pilot_profiles (
      callsign VARCHAR(16) PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await neonQuery(`
    CREATE TABLE IF NOT EXISTS coop_rooms (
      code VARCHAR(10) PRIMARY KEY,
      raid_id VARCHAR(16) NOT NULL,
      host_callsign VARCHAR(16) NOT NULL,
      guest_callsign VARCHAR(16),
      state JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

module.exports = { getDatabaseUrl, neonQuery, ensureSchema };
