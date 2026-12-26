import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const neonHelper = require('../../api/_neon.js');
const healthHandler = require('../../api/health.js');
const leaderboardHandler = require('../../api/leaderboard.js');
const profileHandler = require('../../api/profile.js');
const coopHandler = require('../../api/coop.js');

function makeRes() {
  const headers = {};
  let statusCode = 200;
  let body = null;
  let ended = false;
  return {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(c) { statusCode = c; return this; },
    json(obj) { body = obj; ended = true; return this; },
    end() { ended = true; return this; },
    get statusCode() { return statusCode; },
    get body() { return body; },
    get headers() { return headers; },
    get ended() { return ended; }
  };
}

function makeReq({ method = 'GET', body = undefined, query = {}, headers = {} } = {}) {
  return {
    method,
    body,
    query,
    headers: { ...headers },
    socket: { remoteAddress: '127.0.0.1' }
  };
}

function createMemoryDb() {
  const accounts = new Map();
  const sessions = new Map();
  const leaderboard = [];
  const rooms = new Map();
  const events = [];
  let seq = 0;

  async function query(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q === 'SELECT 1 AS ok') return [{ ok: 1 }];

    // pilot_accounts
    if (q.startsWith('SELECT callsign FROM pilot_accounts WHERE callsign = $1')) {
      const a = accounts.get(params[0]);
      return a ? [{ callsign: a.callsign }] : [];
    }
    if (q.startsWith('SELECT callsign, pin_hash, profile_payload, profile_version FROM pilot_accounts')) {
      const a = accounts.get(params[0]);
      return a ? [{ ...a }] : [];
    }
    if (q.startsWith('SELECT callsign, profile_payload, profile_version, updated_at FROM pilot_accounts')) {
      const a = accounts.get(params[0]);
      return a ? [{ ...a }] : [];
    }
    if (q.startsWith('INSERT INTO pilot_accounts')) {
      const [callsign, pin_hash, payloadStr] = params;
      if (accounts.has(callsign)) {
        const err = new Error('duplicate key');
        err.code = '23505';
        throw err;
      }
      accounts.set(callsign, {
        callsign,
        pin_hash,
        profile_payload: JSON.parse(payloadStr || '{}'),
        profile_version: 1,
        updated_at: new Date().toISOString()
      });
      return [];
    }
    if (q.startsWith('UPDATE pilot_accounts SET profile_payload = $2::jsonb') && q.includes('AND profile_version = $3')) {
      const [callsign, payloadStr, expected] = params;
      const a = accounts.get(callsign);
      if (!a || a.profile_version !== expected) return [];
      a.profile_payload = JSON.parse(payloadStr);
      a.profile_version += 1;
      a.updated_at = new Date().toISOString();
      return [{ profile_version: a.profile_version, updated_at: a.updated_at }];
    }
    if (q.startsWith('UPDATE pilot_accounts SET profile_payload = $2::jsonb')) {
      const [callsign, payloadStr] = params;
      const a = accounts.get(callsign);
      if (!a) return [];
      a.profile_payload = JSON.parse(payloadStr);
      a.profile_version += 1;
      a.updated_at = new Date().toISOString();
      return [{ profile_version: a.profile_version, updated_at: a.updated_at }];
    }

    // pilot_sessions
    if (q.startsWith('DELETE FROM pilot_sessions WHERE expires_at < NOW()')) {
      const now = Date.now();
      for (const [k, v] of sessions.entries()) {
        if (Date.parse(v.expires_at) < now) sessions.delete(k);
      }
      return [];
    }
    if (q.startsWith('DELETE FROM pilot_sessions WHERE token_hash = $1')) {
      sessions.delete(params[0]);
      return [];
    }
    if (q.startsWith('INSERT INTO pilot_sessions')) {
      sessions.set(params[0], { token_hash: params[0], callsign: params[1], expires_at: params[2] });
      return [];
    }
    if (q.startsWith('SELECT callsign FROM pilot_sessions WHERE token_hash = $1')) {
      const s = sessions.get(params[0]);
      if (!s || Date.parse(s.expires_at) <= Date.now()) return [];
      return [{ callsign: s.callsign }];
    }

    // leaderboard
    if (q.startsWith('INSERT INTO leaderboard')) {
      leaderboard.push({
        callsign: params[0], ship: params[1], diff: params[2], mode: params[3],
        sector: params[4], score: params[5], verified_pilot: params[6],
        created_at: new Date().toISOString()
      });
      return [];
    }
    if (q.includes('FROM leaderboard ORDER BY score DESC')) {
      return [...leaderboard].sort((a, b) => b.score - a.score).slice(0, 10);
    }

    // coop_rooms
    if (q.startsWith('DELETE FROM coop_rooms WHERE expires_at < NOW()')) {
      const now = Date.now();
      for (const [k, v] of rooms.entries()) {
        if (Date.parse(v.expires_at) < now) rooms.delete(k);
      }
      return [];
    }
    if (q.startsWith('DELETE FROM coop_rooms WHERE code = $1')) {
      rooms.delete(params[0]);
      for (let i = events.length - 1; i >= 0; i--) {
        if (events[i].room_code === params[0]) events.splice(i, 1);
      }
      return [];
    }
    if (q.startsWith('SELECT code FROM coop_rooms WHERE code = $1')) {
      return rooms.has(params[0]) ? [{ code: params[0] }] : [];
    }
    if (q.startsWith('INSERT INTO coop_rooms')) {
      const [code, raid_id, host_callsign, host_token_hash, host_state_str, offer_sdp, expires_at] = params;
      if (rooms.has(code)) {
        const err = new Error('duplicate room');
        err.code = '23505';
        throw err;
      }
      rooms.set(code, {
        code, raid_id, status: 'waiting', host_callsign, guest_callsign: null,
        host_token_hash, guest_token_hash: null,
        host_state: JSON.parse(host_state_str || '{}'),
        guest_state: {}, boss_state: {},
        offer_sdp: offer_sdp || null, answer_sdp: null,
        updated_at: new Date().toISOString(), expires_at
      });
      return [];
    }
    if (q.startsWith('UPDATE coop_rooms SET guest_callsign = $2')) {
      const [code, guest_callsign, guest_token_hash, guest_state_str, expires_at] = params;
      const r = rooms.get(code);
      if (!r || r.guest_token_hash || (q.includes('expires_at > NOW()') && Date.parse(r.expires_at) <= Date.now())) return [];
      r.guest_callsign = guest_callsign;
      r.guest_token_hash = guest_token_hash;
      r.guest_state = JSON.parse(guest_state_str || '{}');
      r.status = 'ready';
      r.updated_at = new Date().toISOString();
      r.expires_at = expires_at;
      return [{ code: r.code, raid_id: r.raid_id, host_callsign: r.host_callsign, host_state: r.host_state, offer_sdp: r.offer_sdp }];
    }
    if (q.startsWith('UPDATE coop_rooms SET offer_sdp = $2')) {
      const r = rooms.get(params[0]);
      if (r) { r.offer_sdp = params[1]; r.updated_at = new Date().toISOString(); }
      return [];
    }
    if (q.startsWith('UPDATE coop_rooms SET answer_sdp = $2')) {
      const r = rooms.get(params[0]);
      if (r) { r.answer_sdp = params[1]; r.updated_at = new Date().toISOString(); }
      return [];
    }
    if (q.startsWith('UPDATE coop_rooms SET guest_callsign = NULL')) {
      const r = rooms.get(params[0]);
      if (r) {
        r.guest_callsign = null;
        r.guest_token_hash = null;
        r.guest_state = {};
        r.answer_sdp = null;
        r.status = 'waiting';
      }
      return [];
    }
    if (q.startsWith('UPDATE coop_rooms SET host_state = $2::jsonb, boss_state = $3::jsonb')) {
      const r = rooms.get(params[0]);
      if (r) {
        r.host_state = JSON.parse(params[1]);
        r.boss_state = JSON.parse(params[2]);
        r.status = 'active';
        r.expires_at = params[3];
      }
      return [];
    }
    if (q.startsWith('UPDATE coop_rooms SET host_state = $2::jsonb')) {
      const r = rooms.get(params[0]);
      if (r) { r.host_state = JSON.parse(params[1]); r.expires_at = params[2]; }
      return [];
    }
    if (q.startsWith('UPDATE coop_rooms SET guest_state = $2::jsonb')) {
      const r = rooms.get(params[0]);
      if (r) { r.guest_state = JSON.parse(params[1]); r.expires_at = params[2]; }
      return [];
    }
    if (q.includes('FROM coop_rooms WHERE code = $1')) {
      const r = rooms.get(params[0]);
      if (!r) return [];
      if (q.includes('expires_at > NOW()') && Date.parse(r.expires_at) <= Date.now()) return [];
      return [{ ...r }];
    }
    if (q.includes("FROM coop_rooms WHERE status = 'waiting'")) {
      return [...rooms.values()]
        .filter((r) => r.status === 'waiting' && !r.guest_token_hash && Date.parse(r.expires_at) > Date.now())
        .map((r) => ({ code: r.code, raid_id: r.raid_id, status: r.status, host_callsign: r.host_callsign, guest_callsign: r.guest_callsign, updated_at: r.updated_at }));
    }

    // coop_events
    if (q.startsWith('INSERT INTO coop_events')) {
      seq += 1;
      events.push({ seq, room_code: params[0], sender_role: params[1], event_type: params[2], payload: JSON.parse(params[3] || '{}') });
      return [];
    }
    if (q.includes('FROM coop_events WHERE room_code = $1 AND seq > $2')) {
      return events.filter((e) => e.room_code === params[0] && e.seq > params[1]).slice(0, 40);
    }

    throw new Error(`Unhandled mock SQL: ${q}`);
  }

  return { query, accounts, sessions, leaderboard, rooms, events };
}

test('rejects Supabase database URLs and non-postgres protocols', () => {
  const prev = process.env.DATABASE_URL;
  try {
    process.env.DATABASE_URL = 'postgresql://postgres:secret@db.abc123.supabase.co:5432/postgres';
    assert.throws(() => neonHelper.getDatabaseUrl(), /Supabase is prohibited/i);

    process.env.DATABASE_URL = 'mysql://user:pass@host/db';
    assert.throws(() => neonHelper.getDatabaseUrl(), /Invalid DATABASE_URL protocol/i);

    process.env.DATABASE_URL = 'postgresql://user:pass@ep-cool.us-east-2.aws.neon.tech/neondb?sslmode=require';
    assert.match(neonHelper.getDatabaseUrl(), /^postgresql:\/\//);
  } finally {
    if (prev === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prev;
  }
});

test('scrypt hashing verifies valid secret and rejects wrong secret', () => {
  const hash = neonHelper.hashSecret('9482-pilot');
  assert.ok(hash.includes(':'));
  assert.equal(neonHelper.verifySecret('9482-pilot', hash), true);
  assert.equal(neonHelper.verifySecret('wrong-pin', hash), false);
  assert.equal(neonHelper.verifySecret('9482-pilot', 'malformed'), false);
});

test('health endpoint reports unconfigured, neon-connected, and config-error (503)', async () => {
  neonHelper.setQueryExecutorForTests(null);
  const prev = process.env.DATABASE_URL;
  try {
    delete process.env.DATABASE_URL;
    const r1 = makeRes();
    await healthHandler(makeReq(), r1);
    assert.equal(r1.statusCode, 200);
    assert.equal(r1.body.db, 'unconfigured');
    assert.equal(r1.body.isolation, 'dedicated-independent');

    process.env.DATABASE_URL = 'postgresql://u:p@xyz.supabase.co/postgres';
    const r2 = makeRes();
    await healthHandler(makeReq(), r2);
    assert.equal(r2.statusCode, 503);
    assert.equal(r2.body.db, 'config-error');

    delete process.env.DATABASE_URL;
    const db = createMemoryDb();
    neonHelper.setQueryExecutorForTests(db.query);
    const r3 = makeRes();
    await healthHandler(makeReq(), r3);
    assert.equal(r3.statusCode, 200);
    assert.equal(r3.body.db, 'neon-connected');
  } finally {
    neonHelper.setQueryExecutorForTests(null);
    if (prev === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prev;
  }
});

test('profile API enforces auth, ownership, version conflict (409), and payload limits (413)', async () => {
  neonHelper.resetRateLimitsForTests();
  const db = createMemoryDb();
  neonHelper.setQueryExecutorForTests(db.query);

  // Register NOVA
  const regRes = makeRes();
  await profileHandler(makeReq({
    method: 'POST',
    body: { action: 'register', callsign: 'nova', pin: '4321', profile: { credits: 1200, xp: 50, hackedField: 'drop' } }
  }), regRes);
  assert.equal(regRes.statusCode, 201);
  assert.equal(regRes.body.callsign, 'NOVA');
  assert.ok(regRes.body.token);
  const novaToken = regRes.body.token;
  assert.equal(db.accounts.get('NOVA').profile_payload.hackedField, undefined);

  // Duplicate callsign -> 409
  const dupRes = makeRes();
  await profileHandler(makeReq({ method: 'POST', body: { action: 'register', callsign: 'NOVA', pin: '9999' } }), dupRes);
  assert.equal(dupRes.statusCode, 409);

  // Unauthenticated GET -> 401
  const unauthRes = makeRes();
  await profileHandler(makeReq({ method: 'GET', query: { callsign: 'NOVA' } }), unauthRes);
  assert.equal(unauthRes.statusCode, 401);

  // Wrong PIN login -> 401
  const badLogin = makeRes();
  await profileHandler(makeReq({ method: 'POST', body: { action: 'login', callsign: 'NOVA', pin: '0000' } }), badLogin);
  assert.equal(badLogin.statusCode, 401);

  // Cross-user access -> 403
  const xRead = makeRes();
  await profileHandler(makeReq({
    method: 'GET',
    query: { callsign: 'VANGUARD' },
    headers: { authorization: `Bearer ${novaToken}` }
  }), xRead);
  assert.equal(xRead.statusCode, 403);

  const xWrite = makeRes();
  await profileHandler(makeReq({
    method: 'POST',
    body: { action: 'save', callsign: 'VANGUARD', profile: { credits: 9999 } },
    headers: { authorization: `Bearer ${novaToken}` }
  }), xWrite);
  assert.equal(xWrite.statusCode, 403);

  // Valid save increments version 1 -> 2
  const saveOk = makeRes();
  await profileHandler(makeReq({
    method: 'POST',
    body: { action: 'save', callsign: 'NOVA', expectedVersion: 1, profile: { credits: 2500, xp: 400 } },
    headers: { authorization: `Bearer ${novaToken}` }
  }), saveOk);
  assert.equal(saveOk.statusCode, 200);
  assert.equal(saveOk.body.version, 2);

  // Stale expectedVersion -> 409 conflict
  const conflict = makeRes();
  await profileHandler(makeReq({
    method: 'POST',
    body: { action: 'save', callsign: 'NOVA', expectedVersion: 1, profile: { credits: 100 } },
    headers: { authorization: `Bearer ${novaToken}` }
  }), conflict);
  assert.equal(conflict.statusCode, 409);

  // Oversized body -> 413
  const huge = makeRes();
  await profileHandler(makeReq({
    method: 'POST',
    body: { action: 'save', callsign: 'NOVA', profile: { pad: 'x'.repeat(35000) } },
    headers: { authorization: `Bearer ${novaToken}` }
  }), huge);
  assert.equal(huge.statusCode, 413);

  // Logout invalidates token
  const outRes = makeRes();
  await profileHandler(makeReq({
    method: 'POST',
    body: { action: 'logout' },
    headers: { authorization: `Bearer ${novaToken}` }
  }), outRes);
  assert.equal(outRes.statusCode, 200);

  const afterOut = makeRes();
  await profileHandler(makeReq({
    method: 'GET',
    headers: { authorization: `Bearer ${novaToken}` }
  }), afterOut);
  assert.equal(afterOut.statusCode, 401);

  neonHelper.setQueryExecutorForTests(null);
});

test('leaderboard API enforces allowlists, bounds, and rate limits', async () => {
  neonHelper.resetRateLimitsForTests();
  const db = createMemoryDb();
  neonHelper.setQueryExecutorForTests(db.query);

  // Bad ship -> 400
  const badShip = makeRes();
  await leaderboardHandler(makeReq({
    method: 'POST',
    body: { callsign: 'ACE', ship: 'FAKE SHIP', diff: 'pilot', mode: 'campaign', sector: 1, score: 5000 }
  }), badShip);
  assert.equal(badShip.statusCode, 400);

  // Out-of-bounds score -> 400
  const badScore = makeRes();
  await leaderboardHandler(makeReq({
    method: 'POST',
    body: { callsign: 'ACE', ship: 'VX-09 KESTREL', diff: 'pilot', mode: 'campaign', sector: 1, score: 99999999 }
  }), badScore);
  assert.equal(badScore.statusCode, 400);

  // Disallowed origin -> 403
  const badOrigin = makeRes();
  await leaderboardHandler(makeReq({
    method: 'GET',
    headers: { origin: 'https://evil.example.com' }
  }), badOrigin);
  assert.equal(badOrigin.statusCode, 403);

  // Valid submission
  const okPost = makeRes();
  await leaderboardHandler(makeReq({
    method: 'POST',
    body: { callsign: 'ACE', ship: 'X-00 ECLIPSE', diff: 'veteran', mode: 'coop', sector: 12, score: 42000 },
    headers: { origin: 'https://aetherdriftzero.vercel.app' }
  }), okPost);
  assert.equal(okPost.statusCode, 201);
  assert.equal(okPost.headers['access-control-allow-origin'], 'https://aetherdriftzero.vercel.app');

  const getRes = makeRes();
  await leaderboardHandler(makeReq({ method: 'GET' }), getRes);
  assert.equal(getRes.statusCode, 200);
  assert.equal(getRes.body.scores.length, 1);
  assert.equal(getRes.body.scores[0].score, 42000);

  // Rate limit kicks in after 12 POSTs/min
  let hit429 = false;
  for (let i = 0; i < 15; i++) {
    const r = makeRes();
    await leaderboardHandler(makeReq({
      method: 'POST',
      body: { callsign: 'ACE', ship: 'VX-09 KESTREL', diff: 'pilot', mode: 'campaign', sector: 1, score: 100 + i }
    }), r);
    if (r.statusCode === 429) { hit429 = true; break; }
  }
  assert.equal(hit429, true);

  neonHelper.setQueryExecutorForTests(null);
});

test('coop API enforces room tokens, prevents hijack/collision, relays SDP, tracks seq events, and cleans up', async () => {
  neonHelper.resetRateLimitsForTests();
  const db = createMemoryDb();
  neonHelper.setQueryExecutorForTests(db.query);

  // Host room
  const hostRes = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'host', code: 'APEX99', raidId: 'raid_02', callsign: 'ALPHA', pilot: { callsign: 'ALPHA', x: -4, y: 1 } }
  }), hostRes);
  assert.equal(hostRes.statusCode, 201);
  const hostToken = hostRes.body.token;
  assert.ok(hostToken);

  // Collision -> 409
  const colRes = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'host', code: 'APEX99', raidId: 'raid_01', callsign: 'CLONE' }
  }), colRes);
  assert.equal(colRes.statusCode, 409);

  // Host posts WebRTC offer SDP
  const sigOffer = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'signal', code: 'APEX99', offer: 'SDP_OFFER_TEST' },
    headers: { authorization: `Bearer ${hostToken}` }
  }), sigOffer);
  assert.equal(sigOffer.statusCode, 200);

  // Non-member GET does NOT leak SDP or hashes
  const anonGet = makeRes();
  await coopHandler(makeReq({ method: 'GET', query: { code: 'APEX99' } }), anonGet);
  assert.equal(anonGet.statusCode, 200);
  assert.equal(anonGet.body.room.offer_sdp, undefined);
  assert.equal(anonGet.body.room.host_token_hash, undefined);

  // Guest joins
  const joinRes = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'join', code: 'APEX99', callsign: 'BRAVO', pilot: { callsign: 'BRAVO', x: 4, y: -1 } }
  }), joinRes);
  assert.equal(joinRes.statusCode, 200);
  assert.equal(joinRes.body.offerSdp, 'SDP_OFFER_TEST');
  const guestToken = joinRes.body.token;

  // Third player blocked -> 409
  const fullRes = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'join', code: 'APEX99', callsign: 'CHARLIE' }
  }), fullRes);
  assert.equal(fullRes.statusCode, 409);

  // Unauthorized sync -> 401
  const badSync = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'sync', code: 'APEX99', pilot: { x: 0 } },
    headers: { authorization: 'Bearer forged_token' }
  }), badSync);
  assert.equal(badSync.statusCode, 401);

  // Guest posts answer SDP + boss_dmg event
  const sigAns = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'signal', code: 'APEX99', answer: 'SDP_ANSWER_TEST' },
    headers: { authorization: `Bearer ${guestToken}` }
  }), sigAns);
  assert.equal(sigAns.statusCode, 200);

  const gSync = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: {
      action: 'sync', code: 'APEX99', sinceSeq: 0,
      pilot: { callsign: 'BRAVO', x: 5, y: 2, hullPct: 90, shieldPct: 80 },
      events: [{ type: 'boss_dmg', slot: 'A', dmg: 145 }]
    },
    headers: { authorization: `Bearer ${guestToken}` }
  }), gSync);
  assert.equal(gSync.statusCode, 200);
  // Guest does not echo its own event back
  assert.equal(gSync.body.events.length, 0);

  // Host sync receives answer SDP, guest event with seq, and persists authoritative bossState
  const hSync = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: {
      action: 'sync', code: 'APEX99', sinceSeq: 0,
      pilot: { callsign: 'ALPHA', x: -3, y: 0, hullPct: 100, shieldPct: 100 },
      bossState: { seq: 1, hpA: 1200, maxHpA: 1500, hpB: 1500, maxHpB: 1500 }
    },
    headers: { authorization: `Bearer ${hostToken}` }
  }), hSync);
  assert.equal(hSync.statusCode, 200);
  assert.equal(hSync.body.answerSdp, 'SDP_ANSWER_TEST');
  assert.equal(hSync.body.events.length, 1);
  assert.equal(hSync.body.events[0].type, 'boss_dmg');
  assert.equal(hSync.body.events[0].dmg, 145);
  assert.equal(hSync.body.lastSeq, 1);

  // Guest receives host bossState
  const gSync2 = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'sync', code: 'APEX99', sinceSeq: 1, pilot: { callsign: 'BRAVO', x: 5, y: 2 } },
    headers: { authorization: `Bearer ${guestToken}` }
  }), gSync2);
  assert.equal(gSync2.body.bossState.hpA, 1200);
  assert.equal(gSync2.body.bossState.seq, 1);

  // Guest leaves -> slot reopens
  const gLeave = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'leave', code: 'APEX99' },
    headers: { authorization: `Bearer ${guestToken}` }
  }), gLeave);
  assert.equal(gLeave.statusCode, 200);
  assert.equal(db.rooms.get('APEX99').status, 'waiting');

  // Host leaves -> room deleted
  const hLeave = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'leave', code: 'APEX99' },
    headers: { authorization: `Bearer ${hostToken}` }
  }), hLeave);
  assert.equal(hLeave.statusCode, 200);
  assert.equal(db.rooms.has('APEX99'), false);

  // Expired room cannot be joined or synced even without prior pruning
  const expHost = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'host', code: 'OLD001', raidId: 'raid_01', callsign: 'ALPHA' }
  }), expHost);
  assert.equal(expHost.statusCode, 201);
  db.rooms.get('OLD001').expires_at = new Date(Date.now() - 60000).toISOString();

  const expJoin = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'join', code: 'OLD001', callsign: 'BRAVO' }
  }), expJoin);
  assert.equal(expJoin.statusCode, 404);

  const expSync = makeRes();
  await coopHandler(makeReq({
    method: 'POST',
    body: { action: 'sync', code: 'OLD001', pilot: { x: 0 } },
    headers: { authorization: `Bearer ${expHost.body.token}` }
  }), expSync);
  assert.equal(expSync.statusCode, 404);

  neonHelper.setQueryExecutorForTests(null);
});

test('database isolation rejects other Postgres hosts and malformed Neon URLs', () => {
  const prev = process.env.DATABASE_URL;
  try {
    for (const invalid of ['postgresql://u:p@db.example.com/db','postgresql://u:p@neon.tech.example.com/db','postgresql://']) {
      process.env.DATABASE_URL = invalid;
      assert.throws(() => neonHelper.getDatabaseUrl());
    }
  } finally { if (prev === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = prev; }
});

test('CORS only trusts the production alias, account previews and exact configured origins', () => {
  for (const origin of ['https://aetherdriftzero.vercel.app','https://aether-drift-zero-m2vdpequr-cj-harper-adisas-projects.vercel.app','http://localhost:8080']) assert.equal(neonHelper.isOriginAllowed(makeReq({headers:{origin}})),true);
  for (const origin of ['https://aether-drift-imposter.vercel.app','http://aetherdriftzero.vercel.app','https://aetherdriftzero.vercel.app:8443']) assert.equal(neonHelper.isOriginAllowed(makeReq({headers:{origin}})),false);
});

test('rejects array JSON bodies and unsupported methods even while cloud is offline', async () => {
  for (const body of [[], '[1,2]']) assert.equal(neonHelper.parseJsonBody(makeReq({body})).status,400);
  neonHelper.setQueryExecutorForTests(null);
  for (const handler of [profileHandler, leaderboardHandler, coopHandler]) {
    const res = makeRes();
    await handler(makeReq({method:'PUT'}), res);
    assert.equal(res.statusCode,405);
  }
});

test('preflight finalizes exactly once even when end returns undefined', async () => {
  for (const handler of [healthHandler, profileHandler, leaderboardHandler, coopHandler]) {
    const res = makeRes();
    let ended = 0;
    res.end = () => { ended++; };
    res.json = () => { throw new Error('Double response'); };
    await handler(makeReq({method:'OPTIONS'}),res);
    assert.equal(res.statusCode,204);
    assert.equal(ended,1);
  }
});

test('profile save without expectedVersion cannot silently overwrite progress', async () => {
  const db = createMemoryDb();
  neonHelper.resetRateLimitsForTests();
  neonHelper.setQueryExecutorForTests(db.query);
  try {
    const reg = makeRes();
    await profileHandler(makeReq({method:'POST',body:{action:'register',callsign:'VERSION',pin:'4321',profile:{credits:10}}}),reg);
    assert.equal(reg.statusCode,201);
    const res = makeRes();
    await profileHandler(makeReq({method:'POST',headers:{authorization:'Bearer '+reg.body.token},body:{action:'save',profile:{credits:0}}}),res);
    assert.equal(res.statusCode,400);
    assert.equal(db.accounts.get('VERSION').profile_payload.credits,10);
  } finally { neonHelper.setQueryExecutorForTests(null); }
});
