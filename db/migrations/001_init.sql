-- Aether Drift: Zero-G (Dedicated Independent Neon PostgreSQL Database)
-- DO NOT share this database with EmpireOS, CHA Insurance Agency LLC, or any other project.
-- Apply once to your dedicated Neon project's main branch via Neon SQL Editor or psql "$DATABASE_URL_UNPOOLED".

CREATE TABLE IF NOT EXISTS pilot_accounts (
  callsign VARCHAR(16) PRIMARY KEY,
  pin_hash TEXT NOT NULL,
  profile_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  profile_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pilot_sessions (
  token_hash CHAR(64) PRIMARY KEY,
  callsign VARCHAR(16) NOT NULL REFERENCES pilot_accounts(callsign) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pilot_sessions_callsign ON pilot_sessions(callsign);
CREATE INDEX IF NOT EXISTS idx_pilot_sessions_expires ON pilot_sessions(expires_at);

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
CREATE INDEX IF NOT EXISTS idx_leaderboard_score ON leaderboard(score DESC, created_at ASC);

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
CREATE INDEX IF NOT EXISTS idx_coop_rooms_status_updated ON coop_rooms(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_coop_rooms_expires ON coop_rooms(expires_at);

CREATE TABLE IF NOT EXISTS coop_events (
  seq BIGSERIAL PRIMARY KEY,
  room_code VARCHAR(8) NOT NULL REFERENCES coop_rooms(code) ON DELETE CASCADE,
  sender_role VARCHAR(8) NOT NULL CHECK (sender_role IN ('host', 'guest')),
  event_type VARCHAR(24) NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_coop_events_room_seq ON coop_events(room_code, seq);
