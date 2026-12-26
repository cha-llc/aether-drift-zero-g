/**
 * AETHER DRIFT // ZERO-G v6.0 — 3-Tier Live Co-Op Squad Engine
 *
 * Tier 1: Live Neon Cloud Lobby, Auth Tokens & Signaling Relay (/api/coop)
 * Tier 2: Instant Same-Device / Multi-Tab Sync (BroadcastChannel — offline/online)
 * Tier 3: Serverless Direct Internet P2P (WebRTC DataChannel — manual codes or auto-signaled)
 * Fallback: Tactical AI Wingmate ("AI SYNC") so Double Boss Raids are always playable immediately.
 */

const BC_NAME = 'aether_drift_coop_v1';
const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

export function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function interpolatePilotState(current, target, dt, rate = 12) {
  if (!target) return current || null;
  if (!current) return { ...target };
  const alpha = Math.min(1, Math.max(0, dt * rate));
  const lerp = (a, b) => (Number.isFinite(a) ? a : b) + (b - (Number.isFinite(a) ? a : b)) * alpha;
  return {
    ...target,
    x: lerp(current.x, Number(target.x) || 0),
    y: lerp(current.y, Number(target.y) || 0),
    z: lerp(current.z, Number(target.z) || 0),
    roll: lerp(current.roll, Number(target.roll) || 0)
  };
}

export function reconcileBossState(localBosses, remoteState, lastAppliedSeq = 0) {
  if (!remoteState || typeof remoteState !== 'object') {
    return { applied: false, seq: lastAppliedSeq, updated: false };
  }
  const seq = Math.floor(Number(remoteState.seq) || 0);
  if (seq <= lastAppliedSeq) {
    return { applied: false, seq: lastAppliedSeq, updated: false };
  }
  let updated = false;
  for (const e of localBosses || []) {
    if (!e || !e.isBoss || e.dead) continue;
    if (e.bossSlot === 'A' && Number.isFinite(Number(remoteState.hpA))) {
      e.maxHp = Math.max(1, Number(remoteState.maxHpA) || e.maxHp || 1);
      e.hp = Math.max(0, Math.min(e.maxHp, Number(remoteState.hpA)));
      if (e.hp <= 0) e.dead = true;
      updated = true;
    } else if (e.bossSlot === 'B' && Number.isFinite(Number(remoteState.hpB))) {
      e.maxHp = Math.max(1, Number(remoteState.maxHpB) || e.maxHp || 1);
      e.hp = Math.max(0, Math.min(e.maxHp, Number(remoteState.hpB)));
      if (e.hp <= 0) e.dead = true;
      updated = true;
    }
  }
  return { applied: true, seq, updated };
}

const b64Encode = (obj) => {
  const s = JSON.stringify(obj);
  return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64Decode = (str) => {
  const clean = String(str || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(decodeURIComponent(escape(atob(clean))));
};

export class CoopClient {
  constructor(opts = {}) {
    this.callsign = opts.callsign || 'VANGUARD';
    this.pilotId = 'p_' + Math.random().toString(36).slice(2, 9);
    this.role = null;          // 'host' | 'guest' | null
    this.roomCode = null;
    this.roomToken = null;     // Bearer token returned by /api/coop host/join
    this.raidId = 'raid_01';
    this.transport = 'none';   // 'webrtc' | 'net' | 'tab' | 'ai' | 'none'
    this.quality = 'offline';  // 'good' | 'lagging' | 'reconnecting' | 'offline'
    this.connected = false;
    this.neonOnline = false;
    this.rooms = new Map();    // code -> room summary
    this.peer = null;          // interpolated remote pilot telemetry
    this.peerTarget = null;    // latest authoritative remote pilot telemetry
    this.peerLastSeen = 0;
    this.bossState = null;     // latest host-authoritative boss snapshot
    this.bossSeq = 0;
    this.lastSeq = 0;          // cursor for /api/coop append-only coop_events
    this._lastRemoteOffer = null;
    this._lastRemoteAnswer = null;
    this._autoSignalBusy = false;
    this._syncInFlight = false;
    this.onEvent = opts.onEvent || (() => {});
    this.onRooms = opts.onRooms || (() => {});
    this.onStatus = opts.onStatus || (() => {});
    this.onBossState = opts.onBossState || (() => {});
    this.pendingEvents = [];
    this.seenEventIds = new Set();
    this.bc = null;
    this.pc = null;
    this.dc = null;
    this._syncTimer = 0;
    this._lobbyTimer = 0;
    this._beaconTimer = 0;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(BC_NAME);
        this.bc.onmessage = (e) => this._onBroadcast(e.data);
      } catch (_) {}
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      this._onPageHide = () => {
        if (this.roomCode && this.roomToken) this._sendLeaveBeacon();
      };
      window.addEventListener('pagehide', this._onPageHide);
    }
  }

  _authHeaders() {
    const h = { 'Content-Type': 'application/json' };
    if (this.roomToken) h.Authorization = `Bearer ${this.roomToken}`;
    return h;
  }

  setCallsign(name) {
    this.callsign = String(name || 'VANGUARD').slice(0, 14);
  }

  setBossState(snapshot) {
    if (this.role !== 'host' || !snapshot) return;
    this.bossSeq += 1;
    this.bossState = {
      seq: this.bossSeq,
      hpA: Math.max(0, Math.round(Number(snapshot.hpA) || 0)),
      maxHpA: Math.max(1, Math.round(Number(snapshot.maxHpA) || 1)),
      hpB: Math.max(0, Math.round(Number(snapshot.hpB) || 0)),
      maxHpB: Math.max(1, Math.round(Number(snapshot.maxHpB) || 1))
    };
  }

  _updateQuality() {
    if (this.transport === 'ai') { this.quality = 'good'; return; }
    if (!this.connected && !this.roomCode) { this.quality = 'offline'; return; }
    if (!this.peerLastSeen) { this.quality = 'reconnecting'; return; }
    const age = Date.now() - this.peerLastSeen;
    this.quality = age < 1800 ? 'good' : age < 5000 ? 'lagging' : 'reconnecting';
  }

  getStatusText() {
    this._updateQuality();
    const qSuffix = this.quality === 'lagging' ? ' [LAG]' : this.quality === 'reconnecting' && this.connected ? ' [RETRY]' : '';
    if (this.transport === 'webrtc') return `LIVE P2P · ${this.peer?.callsign || 'PARTNER'}${qSuffix}`;
    if (this.transport === 'net') return `LIVE NET · ${this.peer?.callsign || 'PARTNER'}${qSuffix}`;
    if (this.transport === 'tab') return `LIVE TAB · ${this.peer?.callsign || 'PARTNER'}${qSuffix}`;
    if (this.transport === 'ai') return 'AI SYNC · LT. WRAITH';
    if (this.roomCode) return `WAITING · ${this.roomCode}`;
    return 'OFFLINE / SOLO';
  }

  _emitStatus() {
    this._updateQuality();
    this.onStatus(this.getStatusText(), this.transport, this.roomCode, this.connected, this.quality);
  }

  _applyRemotePeer(pilot) {
    if (!pilot || typeof pilot !== 'object') return;
    this.peerTarget = pilot;
    if (!this.peer) this.peer = { ...pilot };
    this.peerLastSeen = Date.now();
  }

  _applyRemoteBossState(bossState) {
    if (!bossState || this.role === 'host') return;
    const seq = Math.floor(Number(bossState.seq) || 0);
    if (seq > 0 && seq > (this.bossState?.seq || 0)) {
      this.bossState = bossState;
      this.onBossState(bossState);
    }
  }

  _onBroadcast(msg) {
    if (!msg || msg.from === this.pilotId) return;
    if (msg.kind === 'beacon') {
      this.rooms.set(msg.code, {
        code: msg.code,
        raid_id: msg.raidId,
        host_callsign: msg.callsign,
        source: 'tab',
        ts: Date.now()
      });
      this.onRooms(Array.from(this.rooms.values()));
      return;
    }
    if (!this.roomCode || msg.code !== this.roomCode) return;

    if (msg.kind === 'join' && this.role === 'host') {
      this.transport = 'tab';
      this.connected = true;
      this._applyRemotePeer(msg.pilot || { callsign: msg.callsign, x: 4, y: 0, z: 0, hullPct: 100, shieldPct: 100 });
      this._sendBC({ kind: 'welcome', code: this.roomCode, raidId: this.raidId, from: this.pilotId, callsign: this.callsign });
      this._emitStatus();
      this.onEvent({ type: 'peer_joined', callsign: msg.callsign, raidId: this.raidId });
      return;
    }
    if (msg.kind === 'welcome' && this.role === 'guest') {
      this.transport = 'tab';
      this.connected = true;
      this.raidId = msg.raidId || this.raidId;
      this._applyRemotePeer({ callsign: msg.callsign, x: -4, y: 0, z: 0, hullPct: 100, shieldPct: 100 });
      this._emitStatus();
      this.onEvent({ type: 'peer_joined', callsign: msg.callsign, raidId: this.raidId });
      return;
    }
    if (msg.kind === 'state') {
      if (this.transport !== 'webrtc') {
        this.transport = 'tab';
        this.connected = true;
      }
      this._applyRemotePeer(msg.pilot);
      if (msg.bossState) this._applyRemoteBossState(msg.bossState);
      this._emitStatus();
      return;
    }
    if (msg.kind === 'event' && msg.event) {
      this._deliverEvent(msg.event);
    }
  }

  _sendBC(payload) {
    try { if (this.bc) this.bc.postMessage(payload); } catch (_) {}
  }

  _deliverEvent(ev) {
    if (!ev || (ev.id && this.seenEventIds.has(ev.id))) return;
    if (ev.id) {
      this.seenEventIds.add(ev.id);
      if (this.seenEventIds.size > 160) {
        const first = this.seenEventIds.values().next().value;
        this.seenEventIds.delete(first);
      }
    }
    this.onEvent(ev);
  }

  hostRoom(raidId = 'raid_01', customCode = '') {
    this.roomCode = (customCode || makeRoomCode()).toUpperCase();
    this.raidId = raidId;
    this.role = 'host';
    this.roomToken = null;
    this.lastSeq = 0;
    this.bossSeq = 0;
    this.bossState = null;
    this._lastRemoteOffer = null;
    this._lastRemoteAnswer = null;
    this.connected = false;
    this.transport = 'none';
    this.rooms.set(this.roomCode, { code: this.roomCode, raid_id: raidId, host_callsign: this.callsign, source: 'tab', ts: Date.now() });
    this._sendBC({ kind: 'beacon', code: this.roomCode, raidId, callsign: this.callsign, from: this.pilotId });
    this.onRooms(Array.from(this.rooms.values()));
    this._emitStatus();

    if (typeof fetch === 'function') {
      fetch('/api/coop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'host', code: this.roomCode, raidId, callsign: this.callsign, pilot: { callsign: this.callsign } })
      }).then((r) => r.ok ? r.json() : null).then((data) => {
        if (data && data.mode === 'neon' && data.token) {
          this.neonOnline = true;
          this.roomToken = data.token;
          this._emitStatus();
          this._autoStartHostWebRTC();
        }
      }).catch(() => {});
    }
    return this.roomCode;
  }

  joinRoom(code, raidId = 'raid_01') {
    const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!clean) return false;
    this.roomCode = clean;
    this.raidId = raidId;
    this.role = 'guest';
    this.roomToken = null;
    this.lastSeq = 0;
    this.bossState = null;
    this._lastRemoteOffer = null;
    this._lastRemoteAnswer = null;
    this.connected = false;
    this._sendBC({ kind: 'join', code: clean, callsign: this.callsign, from: this.pilotId });
    this._emitStatus();

    if (typeof fetch === 'function') {
      fetch('/api/coop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'join', code: clean, callsign: this.callsign, pilot: { callsign: this.callsign } })
      }).then((r) => r.ok ? r.json() : null).then((data) => {
        if (data && data.mode === 'neon' && data.token) {
          this.neonOnline = true;
          this.roomToken = data.token;
          this.raidId = data.raidId || this.raidId;
          this.transport = 'net';
          this.connected = true;
          if (data.host) this._applyRemotePeer(data.host);
          this.peerLastSeen = Date.now();
          this._emitStatus();
          this.onEvent({ type: 'peer_joined', callsign: this.peer?.callsign || 'HOST', raidId: this.raidId });
          if (data.offerSdp) this._autoAcceptGuestWebRTC(data.offerSdp);
        }
      }).catch(() => {});
    }
    return true;
  }

  enableAiSync() {
    this.transport = 'ai';
    this.connected = true;
    this.quality = 'good';
    this.peer = { callsign: 'LT. WRAITH [AI]', ship: 'phantom', x: 6, y: 1, z: 0, roll: 0, hullPct: 100, shieldPct: 100, firing: false };
    this.peerTarget = this.peer;
    this._emitStatus();
  }

  _sendLeaveBeacon() {
    if (!this.roomCode || !this.roomToken || typeof fetch !== 'function') return;
    try {
      fetch('/api/coop', {
        method: 'POST',
        keepalive: true,
        headers: this._authHeaders(),
        body: JSON.stringify({ action: 'leave', code: this.roomCode, callsign: this.callsign })
      }).catch(() => {});
    } catch (_) {}
  }

  leaveRoom() {
    const hadRemote = this.neonOnline && this.roomCode && this.roomToken;
    const prevCode = this.roomCode;
    const prevToken = this.roomToken;
    if (this.dc) { try { this.dc.close(); } catch (_) {} this.dc = null; }
    if (this.pc) { try { this.pc.close(); } catch (_) {} this.pc = null; }
    this.roomCode = null;
    this.roomToken = null;
    this.role = null;
    this.connected = false;
    this.transport = 'none';
    this.quality = 'offline';
    this.peer = null;
    this.peerTarget = null;
    this.bossState = null;
    this.bossSeq = 0;
    this.lastSeq = 0;
    this._lastRemoteOffer = null;
    this._lastRemoteAnswer = null;
    this.pendingEvents = [];
    this._emitStatus();

    if (hadRemote && typeof fetch === 'function') {
      fetch('/api/coop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${prevToken}` },
        body: JSON.stringify({ action: 'leave', code: prevCode, callsign: this.callsign })
      }).catch(() => {});
    }
  }

  destroy() {
    this.leaveRoom();
    if (this.bc) {
      try { this.bc.close(); } catch (_) {}
      this.bc = null;
    }
    if (this._onPageHide && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('pagehide', this._onPageHide);
      this._onPageHide = null;
    }
  }

  sendEvent(event) {
    const ev = { ...event, id: `${this.pilotId}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, from: this.pilotId, callsign: this.callsign };
    this.seenEventIds.add(ev.id);
    if (this.dc && this.dc.readyState === 'open') {
      try { this.dc.send(JSON.stringify({ kind: 'event', event: ev })); } catch (_) {}
    }
    if (this.roomCode) {
      this._sendBC({ kind: 'event', code: this.roomCode, from: this.pilotId, event: ev });
      if (this.neonOnline && this.roomToken) this.pendingEvents.push(ev);
    }
  }

  async refreshRooms() {
    const now = Date.now();
    for (const [k, v] of this.rooms.entries()) {
      if (v.source === 'tab' && now - (v.ts || 0) > 12000 && k !== this.roomCode) this.rooms.delete(k);
    }
    if (typeof fetch === 'function') {
      try {
        const res = await fetch('/api/coop');
        if (res.ok) {
          const data = await res.json();
          if (data && data.mode === 'neon') {
            this.neonOnline = true;
            for (const r of (data.rooms || [])) {
              this.rooms.set(r.code, { ...r, source: 'net', ts: Date.now() });
            }
          }
        }
      } catch (_) {}
    }
    this.onRooms(Array.from(this.rooms.values()));
    return Array.from(this.rooms.values());
  }

  // ---- Tier 3: Serverless WebRTC P2P (Auto-signaled via /api/coop OR manual codes) ----
  _waitIceComplete(pc, timeoutMs = 4500) {
    return new Promise((resolve) => {
      if (pc.iceGatheringState === 'complete') return resolve();
      const timer = setTimeout(resolve, timeoutMs);
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); }
      });
    });
  }

  _bindDC(dc) {
    this.dc = dc;
    dc.onopen = () => {
      this.transport = 'webrtc';
      this.connected = true;
      this.peerLastSeen = Date.now();
      this._emitStatus();
      this.onEvent({ type: 'peer_joined', callsign: this.peer?.callsign || 'P2P PILOT', raidId: this.raidId });
    };
    dc.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.kind === 'state' && msg.pilot) {
          this._applyRemotePeer(msg.pilot);
          if (msg.bossState) this._applyRemoteBossState(msg.bossState);
          this.transport = 'webrtc';
          this.connected = true;
        } else if (msg.kind === 'event' && msg.event) {
          this._deliverEvent(msg.event);
        }
      } catch (_) {}
    };
    dc.onclose = () => {
      if (this.transport === 'webrtc') {
        this.transport = this.neonOnline && this.roomToken ? 'net' : 'none';
        this.connected = this.transport === 'net';
        this._emitStatus();
      }
    };
  }

  async _autoStartHostWebRTC() {
    if (this._autoSignalBusy || !this.roomToken || this.role !== 'host' || typeof RTCPeerConnection === 'undefined') return;
    this._autoSignalBusy = true;
    try {
      const code = await this.createP2POffer(this.raidId);
      await fetch('/api/coop', {
        method: 'POST',
        headers: this._authHeaders(),
        body: JSON.stringify({ action: 'signal', code: this.roomCode, offer: code })
      }).catch(() => {});
    } catch (_) {
    } finally {
      this._autoSignalBusy = false;
    }
  }

  async _autoAcceptGuestWebRTC(offerSdp) {
    if (this._autoSignalBusy || !offerSdp || offerSdp === this._lastRemoteOffer || typeof RTCPeerConnection === 'undefined') return;
    this._autoSignalBusy = true;
    this._lastRemoteOffer = offerSdp;
    try {
      const ans = await this.acceptP2POffer(offerSdp);
      if (this.roomToken) {
        await fetch('/api/coop', {
          method: 'POST',
          headers: this._authHeaders(),
          body: JSON.stringify({ action: 'signal', code: this.roomCode, answer: ans })
        }).catch(() => {});
      }
    } catch (_) {
    } finally {
      this._autoSignalBusy = false;
    }
  }

  async _autoApplyHostAnswer(answerSdp) {
    if (this._autoSignalBusy || !answerSdp || answerSdp === this._lastRemoteAnswer || !this.pc) return;
    this._autoSignalBusy = true;
    this._lastRemoteAnswer = answerSdp;
    try {
      await this.applyP2PAnswer(answerSdp);
    } catch (_) {
    } finally {
      this._autoSignalBusy = false;
    }
  }

  async createP2POffer(raidId = 'raid_01') {
    if (typeof RTCPeerConnection === 'undefined') throw new Error('WebRTC unavailable on this browser');
    this.raidId = raidId;
    this.role = 'host';
    this.roomCode = this.roomCode || makeRoomCode();
    if (this.pc) { try { this.pc.close(); } catch (_) {} }
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;
    this._bindDC(pc.createDataChannel('aether'));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this._waitIceComplete(pc);
    return b64Encode({ t: 'o', r: raidId, c: this.roomCode, n: this.callsign, s: pc.localDescription.sdp });
  }

  async acceptP2POffer(offerCode) {
    if (typeof RTCPeerConnection === 'undefined') throw new Error('WebRTC unavailable on this browser');
    const data = b64Decode(offerCode);
    if (!data || data.t !== 'o' || !data.s) throw new Error('Invalid Host Squad Code');
    this.raidId = data.r || 'raid_01';
    this.roomCode = data.c || makeRoomCode();
    this.role = 'guest';
    this._applyRemotePeer({ callsign: data.n || 'HOST', x: -5, y: 0, z: 0, hullPct: 100, shieldPct: 100 });
    if (this.pc) { try { this.pc.close(); } catch (_) {} }
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;
    pc.ondatachannel = (ev) => this._bindDC(ev.channel);
    await pc.setRemoteDescription({ type: 'offer', sdp: data.s });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this._waitIceComplete(pc);
    return b64Encode({ t: 'a', n: this.callsign, s: pc.localDescription.sdp });
  }

  async applyP2PAnswer(answerCode) {
    if (!this.pc) throw new Error('Generate a Host Code first');
    const data = b64Decode(answerCode);
    if (!data || data.t !== 'a' || !data.s) throw new Error('Invalid Join Answer Code');
    this._applyRemotePeer({ callsign: data.n || 'GUEST', x: 5, y: 0, z: 0, hullPct: 100, shieldPct: 100 });
    await this.pc.setRemoteDescription({ type: 'answer', sdp: data.s });
    return true;
  }

  tick(dt, localPilot, inLobby = false) {
    if (this.transport !== 'ai' && this.peerTarget) {
      this.peer = interpolatePilotState(this.peer, this.peerTarget, dt, this.transport === 'webrtc' ? 16 : 10);
    }

    if (inLobby) {
      this._beaconTimer -= dt;
      if (this._beaconTimer <= 0 && this.role === 'host' && this.roomCode) {
        this._beaconTimer = 2.0;
        this._sendBC({ kind: 'beacon', code: this.roomCode, raidId: this.raidId, callsign: this.callsign, from: this.pilotId });
      }
      this._lobbyTimer -= dt;
      if (this._lobbyTimer <= 0) {
        this._lobbyTimer = 3.0;
        this.refreshRooms();
      }
    }

    if (!this.roomCode && this.transport !== 'webrtc') return;
    this._syncTimer -= dt;
    if (this._syncTimer > 0) return;
    this._syncTimer = this.transport === 'webrtc' ? 0.05 : this.transport === 'tab' ? 0.08 : 0.38;

    const bossPayload = this.role === 'host' && this.bossState ? this.bossState : undefined;
    if (this.dc && this.dc.readyState === 'open') {
      try { this.dc.send(JSON.stringify({ kind: 'state', pilot: localPilot, bossState: bossPayload })); } catch (_) {}
    } else if (this.roomCode) {
      this._sendBC({ kind: 'state', code: this.roomCode, from: this.pilotId, pilot: localPilot, bossState: bossPayload });
    }

    if (this.neonOnline && this.roomCode && this.roomToken && this.transport !== 'webrtc' && !this._syncInFlight) {
      this._syncInFlight = true;
      const evs = this.pendingEvents.splice(0, 8);
      fetch('/api/coop', {
        method: 'POST',
        headers: this._authHeaders(),
        body: JSON.stringify({
          action: 'sync',
          code: this.roomCode,
          callsign: this.callsign,
          sinceSeq: this.lastSeq,
          pilot: localPilot,
          bossState: bossPayload,
          events: evs
        })
      }).then(async (r) => {
        if (r.status === 404 || r.status === 401) {
          this.onEvent({ type: 'peer_left', reason: r.status === 404 ? 'Room closed' : 'Session expired' });
          this.roomCode = null;
          this.roomToken = null;
          this.connected = false;
          this.transport = 'none';
          this._emitStatus();
          return null;
        }
        return r.ok ? r.json() : null;
      }).then((data) => {
        if (!data || data.mode !== 'neon') return;
        if (data.peer && data.peer.callsign) {
          this._applyRemotePeer(data.peer);
          if (this.transport === 'none') {
            this.transport = 'net';
            this.connected = true;
            this._emitStatus();
            this.onEvent({ type: 'peer_joined', callsign: data.peerCallsign || data.peer.callsign || 'PARTNER', raidId: this.raidId });
          }
        }
        if (data.bossState) this._applyRemoteBossState(data.bossState);
        if (typeof data.lastSeq === 'number' && data.lastSeq > this.lastSeq) this.lastSeq = data.lastSeq;
        if (this.role === 'host' && data.answerSdp) this._autoApplyHostAnswer(data.answerSdp);
        if (this.role === 'guest' && data.offerSdp) this._autoAcceptGuestWebRTC(data.offerSdp);
        for (const ev of (data.events || [])) {
          this._deliverEvent(ev);
        }
      }).catch(() => {
        this._emitStatus();
      }).finally(() => {
        this._syncInFlight = false;
      });
    }
  }
}
