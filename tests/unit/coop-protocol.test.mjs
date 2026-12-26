import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CoopClient,
  interpolatePilotState,
  makeRoomCode,
  reconcileBossState
} from '../../src/coop.js';

test('makeRoomCode generates uppercase 6-char unambiguous room codes', () => {
  for (let i = 0; i < 20; i++) {
    const code = makeRoomCode();
    assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  }
});

test('interpolatePilotState smoothly lerps remote peer telemetry', () => {
  const start = { callsign: 'BRAVO', x: 0, y: 0, z: 0, roll: 0 };
  const target = { callsign: 'BRAVO', x: 10, y: -4, z: 2, roll: 1.0 };
  const mid = interpolatePilotState(start, target, 0.05, 10);
  assert.equal(mid.x, 5);
  assert.equal(mid.y, -2);
  assert.equal(mid.z, 1);
  assert.equal(mid.roll, 0.5);

  const clamped = interpolatePilotState(start, target, 2.0, 10);
  assert.equal(clamped.x, 10);
  assert.equal(clamped.y, -4);
  assert.equal(interpolatePilotState(null, target, 0.1).x, 10);
});

test('reconcileBossState enforces monotonic seq, bounds HP, and marks dead bosses', () => {
  const bosses = [
    { isBoss: true, bossSlot: 'A', hp: 1000, maxHp: 1000, dead: false },
    { isBoss: true, bossSlot: 'B', hp: 800, maxHp: 800, dead: false }
  ];

  const r1 = reconcileBossState(bosses, { seq: 5, hpA: 650, maxHpA: 1000, hpB: 9999, maxHpB: 800 }, 2);
  assert.equal(r1.applied, true);
  assert.equal(r1.seq, 5);
  assert.equal(bosses[0].hp, 650);
  assert.equal(bosses[1].hp, 800); // clamped to maxHp

  // Stale seq must be ignored
  const stale = reconcileBossState(bosses, { seq: 4, hpA: 100, maxHpA: 1000, hpB: 100, maxHpB: 800 }, r1.seq);
  assert.equal(stale.applied, false);
  assert.equal(bosses[0].hp, 650);

  // Zero HP marks dead
  const kill = reconcileBossState(bosses, { seq: 6, hpA: 0, maxHpA: 1000, hpB: 200, maxHpB: 800 }, r1.seq);
  assert.equal(kill.applied, true);
  assert.equal(bosses[0].dead, true);
  assert.equal(bosses[1].dead, false);
});

test('CoopClient retains Bearer token, sends seq cursor, and deduplicates events', async () => {
  const calls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ url, method: opts.method || 'GET', headers: opts.headers || {}, body });
    if (body?.action === 'host') {
      return { ok: true, status: 201, json: async () => ({ ok: true, mode: 'neon', code: body.code, role: 'host', token: 'tok_host_123' }) };
    }
    if (body?.action === 'sync') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true, mode: 'neon', peer: { callsign: 'BRAVO', x: 3, y: 1, z: 0, hullPct: 95, shieldPct: 90 },
          peerCallsign: 'BRAVO', lastSeq: 7,
          events: [{ id: 'seq_7', type: 'boss_dmg', slot: 'A', dmg: 120 }]
        })
      };
    }
    if (body?.action === 'leave') {
      return { ok: true, status: 200, json: async () => ({ ok: true, mode: 'neon' }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, mode: 'neon', rooms: [] }) };
  };

  try {
    const received = [];
    const client = new CoopClient({ callsign: 'ALPHA', onEvent: (ev) => received.push(ev) });
    const code = client.hostRoom('raid_01', 'UNIT01');
    assert.equal(code, 'UNIT01');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(client.roomToken, 'tok_host_123');
    assert.equal(client.neonOnline, true);

    client.setBossState({ hpA: 900, maxHpA: 1000, hpB: 1000, maxHpB: 1000 });
    client.tick(0.5, { callsign: 'ALPHA', x: -2, y: 0, z: 0, hullPct: 100, shieldPct: 100 }, false);
    await new Promise((r) => setTimeout(r, 20));

    const syncCall = calls.find((c) => c.body?.action === 'sync');
    assert.ok(syncCall);
    assert.equal(syncCall.headers.Authorization, 'Bearer tok_host_123');
    assert.equal(syncCall.body.bossState.hpA, 900);
    assert.equal(syncCall.body.bossState.seq, 1);
    assert.equal(client.lastSeq, 7);
    assert.equal(received.filter((e) => e.type === 'boss_dmg').length, 1);

    // Duplicate event ID must be ignored
    client._deliverEvent({ id: 'seq_7', type: 'boss_dmg', slot: 'A', dmg: 120 });
    assert.equal(received.filter((e) => e.type === 'boss_dmg').length, 1);

    client.leaveRoom();
    await new Promise((r) => setTimeout(r, 20));
    const leaveCall = calls.find((c) => c.body?.action === 'leave');
    assert.ok(leaveCall);
    assert.equal(leaveCall.headers.Authorization, 'Bearer tok_host_123');
    assert.equal(client.roomToken, null);
    assert.equal(client.roomCode, null);
    client.destroy();
  } finally {
    globalThis.fetch = origFetch;
  }
});
