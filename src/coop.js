/**
 * AETHER DRIFT // ZERO-G v6.0 — 3-Tier Live Co-Op Squad Engine
 *
 * Tier 1: Live Neon Cloud Lobby & HTTP Relay (/api/coop — automatic when DATABASE_URL is set)
 * Tier 2: Instant Same-Device / Multi-Tab Sync (BroadcastChannel — works immediately offline/online)
 * Tier 3: Serverless Direct Internet P2P (WebRTC DataChannel via compact copy/paste Squad Codes)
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
    this.raidId = 'raid_01';
    this.transport = 'none';   // 'webrtc' | 'net' | 'tab' | 'ai' | 'none'
    this.connected = false;
    this.neonOnline = false;
    this.rooms = new Map();    // code -> room summary
    this.peer = null;          // latest remote pilot telemetry
    this.peerLastSeen = 0;
    this.onEvent = opts.onEvent || (() => {});
    this.onRooms = opts.onRooms || (() => {});
    this.onStatus = opts.onStatus || (() => {});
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
  }

  setCallsign(name) {
    this.callsign = String(name || 'VANGUARD').slice(0, 14);
  }

  getStatusText() {
    if (this.transport === 'webrtc') return `LIVE P2P · ${this.peer?.callsign || 'PARTNER'}`;
    if (this.transport === 'net') return `LIVE NET · ${this.peer?.callsign || 'PARTNER'}`;
    if (this.transport === 'tab') return `LIVE TAB · ${this.peer?.callsign || 'PARTNER'}`;
    if (this.transport === 'ai') return 'AI SYNC · LT. WRAITH';
    if (this.roomCode) return `WAITING · ${this.roomCode}`;
    return 'OFFLINE / SOLO';
  }

  _emitStatus() {
    this.onStatus(this.getStatusText(), this.transport, this.roomCode, this.connected);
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
      this.peer = msg.pilot || { callsign: msg.callsign, x: 4, y: 0, z: 0, hullPct: 100, shieldPct: 100 };
      this.peerLastSeen = Date.now();
      this._sendBC({ kind: 'welcome', code: this.roomCode, raidId: this.raidId, from: this.pilotId, callsign: this.callsign });
      this._emitStatus();
      this.onEvent({ type: 'peer_joined', callsign: msg.callsign, raidId: this.raidId });
      return;
    }
    if (msg.kind === 'welcome' && this.role === 'guest') {
      this.transport = 'tab';
      this.connected = true;
      this.raidId = msg.raidId || this.raidId;
      this.peer = { callsign: msg.callsign, x: -4, y: 0, z: 0, hullPct: 100, shieldPct: 100 };
      this.peerLastSeen = Date.now();
      this._emitStatus();
      this.onEvent({ type: 'peer_joined', callsign: msg.callsign, raidId: this.raidId });
      return;
    }
    if (msg.kind === 'state') {
      if (this.transport !== 'webrtc') {
        this.transport = 'tab';
        this.connected = true;
      }
      this.peer = msg.pilot;
      this.peerLastSeen = Date.now();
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
      if (this.seenEventIds.size > 120) {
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
        body: JSON.stringify({ action: 'host', code: this.roomCode, raidId, callsign: this.callsign })
      }).then((r) => r.ok ? r.json() : null).then((data) => {
        if (data && data.mode === 'neon') { this.neonOnline = true; this._emitStatus(); }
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
    this.connected = false;
    this._sendBC({ kind: 'join', code: clean, callsign: this.callsign, from: this.pilotId });
    this._emitStatus();

    if (typeof fetch === 'function') {
      fetch('/api/coop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'join', code: clean, callsign: this.callsign, pilot: { callsign: this.callsign } })
      }).then((r) => r.ok ? r.json() : null).then((data) => {
        if (data && data.mode === 'neon' && data.room) {
          this.neonOnline = true;
          this.transport = 'net';
          this.connected = true;
          if (data.room.host) this.peer = data.room.host;
          this.peerLastSeen = Date.now();
          this._emitStatus();
          this.onEvent({ type: 'peer_joined', callsign: this.peer?.callsign || 'HOST', raidId: this.raidId });
        }
      }).catch(() => {});
    }
    return true;
  }

  enableAiSync() {
    this.transport = 'ai';
    this.connected = true;
    this.peer = { callsign: 'LT. WRAITH [AI]', ship: 'phantom', x: 6, y: 1, z: 0, roll: 0, hullPct: 100, shieldPct: 100, firing: false };
    this._emitStatus();
  }

  leaveRoom() {
    if (this.dc) { try { this.dc.close(); } catch (_) {} this.dc = null; }
    if (this.pc) { try { this.pc.close(); } catch (_) {} this.pc = null; }
    this.roomCode = null; this.role = null; this.connected = false;
    this.transport = 'none'; this.peer = null;
    this._emitStatus();
  }

  sendEvent(event) {
    const ev = { ...event, id: `${this.pilotId}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, from: this.pilotId, callsign: this.callsign };
    this.seenEventIds.add(ev.id);
    if (this.dc && this.dc.readyState === 'open') {
      try { this.dc.send(JSON.stringify({ kind: 'event', event: ev })); } catch (_) {}
    }
    if (this.roomCode) {
      this._sendBC({ kind: 'event', code: this.roomCode, from: this.pilotId, event: ev });
      if (this.neonOnline) this.pendingEvents.push(ev);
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

  // ---- Tier 3: Serverless WebRTC P2P Invite Codes ----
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
          this.peer = msg.pilot;
          this.peerLastSeen = Date.now();
          this.transport = 'webrtc';
          this.connected = true;
        } else if (msg.kind === 'event' && msg.event) {
          this._deliverEvent(msg.event);
        }
      } catch (_) {}
    };
    dc.onclose = () => {
      if (this.transport === 'webrtc') { this.transport = 'none'; this.connected = false; this._emitStatus(); }
    };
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
    this.peer = { callsign: data.n || 'HOST', x: -5, y: 0, z: 0, hullPct: 100, shieldPct: 100 };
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
    this.peer = { callsign: data.n || 'GUEST', x: 5, y: 0, z: 0, hullPct: 100, shieldPct: 100 };
    await this.pc.setRemoteDescription({ type: 'answer', sdp: data.s });
    return true;
  }

  tick(dt, localPilot, inLobby = false) {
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
    this._syncTimer = this.transport === 'webrtc' ? 0.05 : this.transport === 'tab' ? 0.08 : 0.4;

    if (this.dc && this.dc.readyState === 'open') {
      try { this.dc.send(JSON.stringify({ kind: 'state', pilot: localPilot })); } catch (_) {}
    } else if (this.roomCode) {
      this._sendBC({ kind: 'state', code: this.roomCode, from: this.pilotId, pilot: localPilot });
    }

    if (this.neonOnline && this.roomCode && this.transport !== 'webrtc') {
      const evs = this.pendingEvents.splice(0, 12);
      fetch('/api/coop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync', code: this.roomCode, role: this.role, callsign: this.callsign, pilot: localPilot, events: evs })
      }).then((r) => r.ok ? r.json() : null).then((data) => {
        if (data && data.mode === 'neon' && data.state) {
          const other = this.role === 'host' ? data.state.guest : data.state.host;
          if (other && other.callsign) {
            this.peer = other;
            this.peerLastSeen = Date.now();
            if (this.transport === 'none') { this.transport = 'net'; this.connected = true; this._emitStatus(); }
          }
          for (const ev of (data.state.events || [])) {
            if (ev.from !== this.pilotId) this._deliverEvent(ev);
          }
        }
      }).catch(() => {});
    }
  }
}
