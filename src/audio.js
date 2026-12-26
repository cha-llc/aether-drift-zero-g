/**
 * AETHER DRIFT // ZERO-G v3.0 — Multi-Track Procedural Web Audio Synthesizer
 * Zero external audio assets. Real-time synthwave/cyber-orchestral soundtrack with
 * kick, snare, hi-hat, sidechained bass, arpeggiator, lead melody, and pad chords,
 * plus per-sector keys/tempos, boss escalation, EMP, Nova, and reward fanfares.
 */

const TRACKS = [
  // Sector 01: A minor — driving orbital launch
  { bpm: 122, root: 55.0,  scale: [0, 3, 5, 7, 10, 12], prog: [0, 0, -4, -2], lead: [0, 3, 5, 7, 5, 3, 2, 0] },
  // Sector 02: C minor — icy crystalline pulse
  { bpm: 126, root: 65.41, scale: [0, 2, 3, 7, 10, 12], prog: [0, -5, -4, -2], lead: [7, 5, 3, 2, 3, 5, 7, 10] },
  // Sector 03: D minor — heavy debris industrial
  { bpm: 130, root: 73.42, scale: [0, 3, 5, 6, 7, 10],  prog: [0, -2, -4, -5], lead: [0, 5, 6, 7, 6, 5, 3, 2] },
  // Sector 04: E minor — high-speed canyon chase
  { bpm: 134, root: 82.41, scale: [0, 2, 3, 7, 8, 12],  prog: [0, -4, -5, -2], lead: [12, 10, 7, 8, 7, 3, 2, 0] },
  // Sector 05: F minor — solar flare tension
  { bpm: 138, root: 87.31, scale: [0, 3, 5, 7, 8, 10],  prog: [0, -4, -2, -5], lead: [0, 3, 7, 8, 7, 5, 3, 5] },
  // Sector 06: G minor — cryo shipyard infiltration
  { bpm: 132, root: 49.0,  scale: [0, 2, 3, 7, 10, 12], prog: [0, -3, -5, -2], lead: [7, 10, 12, 10, 7, 3, 2, 3] },
  // Sector 07: A minor — singularity breach
  { bpm: 142, root: 55.0,  scale: [0, 1, 3, 7, 8, 12],  prog: [0, -4, -1, -2], lead: [12, 8, 7, 3, 1, 3, 7, 8] },
  // Sector 08: D minor — final reckoning
  { bpm: 146, root: 73.42, scale: [0, 3, 5, 7, 10, 12], prog: [0, -4, -2, -5], lead: [0, 7, 10, 12, 10, 7, 5, 7] },
  // Sector 09: F# Phrygian — Void Rift cosmic stalker
  { bpm: 140, root: 92.5,  scale: [0, 1, 3, 5, 7, 8, 12], prog: [0, -1, -4, -1], lead: [12, 8, 7, 3, 1, 0, 1, 3] },
  // Sector 10: C# minor — Titanium Graveyard heavy forge
  { bpm: 136, root: 69.3,  scale: [0, 2, 3, 6, 7, 10, 12], prog: [0, -5, -3, -2], lead: [0, 3, 6, 7, 10, 7, 6, 3] },
  // Sector 11: E Dorian — Quantum Citadel crystal pulse
  { bpm: 144, root: 82.41, scale: [0, 2, 3, 7, 9, 10, 12], prog: [0, -3, -5, -2], lead: [12, 9, 7, 10, 12, 14, 12, 9] },
  // Sector 12: D harmonic minor — Omega Singularity apex finale
  { bpm: 152, root: 73.42, scale: [0, 2, 3, 7, 8, 11, 12], prog: [0, -4, -1, -5], lead: [12, 11, 8, 7, 3, 7, 8, 11] }
];

const BOSS_TRACK = {
  bpm: 152, root: 55.0, scale: [0, 1, 3, 6, 7, 10, 12], prog: [0, -1, -4, -5], lead: [12, 10, 7, 6, 7, 3, 1, 0]
};

const RAID_TRACK = {
  // B minor — heroic Co-Op squad assault groove
  bpm: 142, root: 61.74, scale: [0, 2, 3, 5, 7, 10, 12], prog: [0, -4, -2, -5], lead: [0, 7, 10, 12, 10, 7, 5, 3]
};

const DOUBLE_BOSS_TRACK = {
  // C harmonic minor — relentless 160 BPM twin-lead double boss anthem
  bpm: 160, root: 65.41, scale: [0, 2, 3, 6, 7, 8, 11, 12], prog: [0, -4, -1, -5], lead: [12, 11, 7, 8, 7, 3, 2, 0], harmony: [7, 8, 3, 7, 3, 0, -1, -5]
};

const SEMI = (freq, semitones) => freq * Math.pow(2, semitones / 12);

export class SoundSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicMuted = false;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.engineOsc = null;
    this.engineSub = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.noiseBuf = null;
    this.musicStep = 0;
    this.musicAccum = 0;
    this.trackIndex = 0;
  }

  unlock() {
    if (this.ctx?.state === 'closed') this.ctx = null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.72;
    this.master.connect(this.ctx.destination);

    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicMuted ? 0 : 0.88;
    this.musicBus.connect(this.master);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = 0.75;
    this.sfxBus.connect(this.master);

    const rate = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, rate, rate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < rate; i++) data[i] = Math.random() * 2 - 1;

    this.engineOsc = this.ctx.createOscillator();
    this.engineSub = this.ctx.createOscillator();
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineGain = this.ctx.createGain();

    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 54;
    this.engineSub.type = 'sine';
    this.engineSub.frequency.value = 36;
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 180;
    this.engineGain.gain.value = 0.0;

    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxBus);

    this.engineOsc.start();
    this.engineSub.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  setMusicMuted(m) {
    this.musicMuted = m;
    if (this.musicBus && this.ctx) {
      this.musicBus.gain.setTargetAtTime(m ? 0 : 0.88, this.ctx.currentTime, 0.05);
    }
  }

  setTrack(idx) {
    this.trackIndex = idx % TRACKS.length;
  }

  updateEngine(active, boostRatio) {
    if (!this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(active ? 0.025 + boostRatio * 0.04 : 0.0, now, 0.08);
    this.engineOsc.frequency.setTargetAtTime(52 + boostRatio * 48, now, 0.06);
    this.engineSub.frequency.setTargetAtTime(34 + boostRatio * 24, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(160 + boostRatio * 480, now, 0.08);
  }

  _playKick(now) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    g.gain.setValueAtTime(0.5, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g); g.connect(this.musicBus);
    osc.start(now); osc.stop(now + 0.18);
  }

  _playSnare(now) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1600, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(flt); flt.connect(g); g.connect(this.musicBus);
    src.start(now); src.stop(now + 0.13);
  }

  _playHat(now, accent = false) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.setValueAtTime(6800, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(accent ? 0.11 : 0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    src.connect(flt); flt.connect(g); g.connect(this.musicBus);
    src.start(now); src.stop(now + 0.055);
  }

  _playPad(now, rootFreq, dur) {
    [0, 3, 7].forEach((semi) => {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(SEMI(rootFreq * 2, semi), now);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(760, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.068, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(flt); flt.connect(g); g.connect(this.musicBus);
      osc.start(now); osc.stop(now + dur + 0.02);
    });
  }

  tickMusic(dt, active, bossMode, musicMode = 'normal') {
    if (!this.ctx || this.muted || this.musicMuted || !active) return;
    if (this.ctx.state !== 'running') return;
    const isDouble = musicMode === 'doubleboss';
    const isRaid = musicMode === 'raid';
    const track = isDouble ? DOUBLE_BOSS_TRACK : bossMode ? BOSS_TRACK : isRaid ? RAID_TRACK : TRACKS[this.trackIndex % TRACKS.length];
    const stepDur = 60 / track.bpm / 4; // 16th notes
    this.musicAccum += dt;
    if (this.musicAccum < stepDur) return;
    this.musicAccum -= stepDur;

    const now = this.ctx.currentTime;
    const step = this.musicStep % 64;
    const bar = Math.floor(step / 16);
    const beatStep = step % 16;
    const chordSemi = track.prog[bar % track.prog.length];
    const chordRoot = SEMI(track.root, chordSemi);

    if (beatStep % 4 === 0) this._playKick(now);
    if (isDouble && beatStep === 14) this._playKick(now);
    if (beatStep === 4 || beatStep === 12) this._playSnare(now);
    if (beatStep % 2 === 1 || bossMode || isDouble) this._playHat(now, beatStep % 4 === 2);

    if (beatStep === 0) {
      this._playPad(now, chordRoot, stepDur * 15);
    }

    if (beatStep % 2 === 0 || bossMode || isDouble) {
      const bassOct = beatStep % 4 === 2 ? 12 : 0;
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = bossMode || isDouble ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(SEMI(chordRoot, bassOct), now);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(isDouble ? 1180 : bossMode ? 960 : 620, now);
      flt.frequency.exponentialRampToValueAtTime(140, now + stepDur * 1.4);
      g.gain.setValueAtTime(isDouble ? 0.21 : bossMode ? 0.19 : 0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 1.5);
      osc.connect(flt); flt.connect(g); g.connect(this.musicBus);
      osc.start(now); osc.stop(now + stepDur * 1.6);
    }

    const arpIdx = (step + bar) % track.scale.length;
    const arpFreq = SEMI(chordRoot * 4, track.scale[arpIdx]);
    const arp = this.ctx.createOscillator();
    const ag = this.ctx.createGain();
    arp.type = 'triangle';
    arp.frequency.setValueAtTime(arpFreq, now);
    ag.gain.setValueAtTime(isDouble ? 0.12 : bossMode ? 0.11 : 0.085, now);
    ag.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 0.9);
    arp.connect(ag); ag.connect(this.musicBus);
    arp.start(now); arp.stop(now + stepDur);

    if ((bar === 1 || bar === 3 || bossMode || isRaid || isDouble) && beatStep % 2 === 0) {
      const idx = (beatStep / 2) % track.lead.length;
      const note = track.lead[idx];
      const lead = this.ctx.createOscillator();
      const lflt = this.ctx.createBiquadFilter();
      const lg = this.ctx.createGain();
      lead.type = 'sawtooth';
      lead.frequency.setValueAtTime(SEMI(track.root * 4, note), now);
      lflt.type = 'lowpass';
      lflt.frequency.setValueAtTime(isDouble ? 2600 : bossMode ? 2200 : 1650, now);
      lg.gain.setValueAtTime(isDouble ? 0.14 : bossMode ? 0.13 : 0.105, now);
      lg.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 1.9);
      lead.connect(lflt); lflt.connect(lg); lg.connect(this.musicBus);
      lead.start(now); lead.stop(now + stepDur * 2.0);

      // Dual-lead harmony synth for Double Boss battles!
      if (isDouble && track.harmony) {
        const harm = this.ctx.createOscillator();
        const hg = this.ctx.createGain();
        harm.type = 'square';
        harm.frequency.setValueAtTime(SEMI(track.root * 4, track.harmony[idx % track.harmony.length]), now);
        hg.gain.setValueAtTime(0.075, now);
        hg.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 1.8);
        harm.connect(lflt); lflt.connect(hg); hg.connect(this.musicBus);
        harm.start(now); harm.stop(now + stepDur * 1.9);
      }
    }

    this.musicStep = (this.musicStep + 1) % 64;
  }

  playLaser(pitch = 1.0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(160 * pitch, now + 0.085);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.095);
  }

  playRailgun() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.16);
    g.gain.setValueAtTime(0.19, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.18);
  }

  playNova() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.25);
    g.gain.setValueAtTime(0.17, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.28);
  }

  playEMP() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.55);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.6);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(2400, now);
    flt.frequency.exponentialRampToValueAtTime(260, now + 0.45);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    src.connect(flt); flt.connect(ng); ng.connect(this.sfxBus);
    src.start(now); src.stop(now + 0.5);
  }

  playMissile() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(600, now);
    flt.frequency.exponentialRampToValueAtTime(2200, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    src.connect(flt); flt.connect(g); g.connect(this.sfxBus);
    src.start(now); src.stop(now + 0.26);
  }

  playLockOn() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1240, now);
    osc.frequency.setValueAtTime(1680, now + 0.045);
    g.gain.setValueAtTime(0.075, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.095);
  }

  playVoiceBlip(kind = 'ai') {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const base = kind === 'hostile' ? 180 : kind === 'command' ? 520 : kind === 'wing' ? 680 : 880;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = kind === 'hostile' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.setValueAtTime(base * 1.18, now + 0.045);
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.1);
  }

  playHyperBeam() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.95);
    osc2.frequency.setValueAtTime(280, now);
    osc2.frequency.exponentialRampToValueAtTime(1040, now + 0.18);
    osc2.frequency.exponentialRampToValueAtTime(180, now + 0.95);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    osc.connect(g); osc2.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc2.start(now);
    osc.stop(now + 1.02); osc2.stop(now + 1.02);
  }

  playBossSting() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Dramatic low brass horn chord + sub impact for boss entrances
    [55.0, 65.41, 82.41].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.85);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(900, now);
      flt.frequency.exponentialRampToValueAtTime(180, now + 0.85);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(flt); flt.connect(g); g.connect(this.sfxBus);
      osc.start(now); osc.stop(now + 0.92);
    });
  }

  playLinkBeam() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [330, 495, 660].forEach((f) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.4, now + 0.25);
      osc.frequency.exponentialRampToValueAtTime(f * 0.5, now + 0.72);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(g); g.connect(this.sfxBus);
      osc.start(now); osc.stop(now + 0.78);
    });
  }

  playTeamShield() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.04);
      g.gain.setValueAtTime(0.11, now + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.45);
      osc.connect(g); g.connect(this.sfxBus);
      osc.start(now + i * 0.04); osc.stop(now + i * 0.04 + 0.48);
    });
  }

  playTeamPulse() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [440, 659.25, 880, 1318.5].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.05);
      g.gain.setValueAtTime(0.12, now + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.34);
      osc.connect(g); g.connect(this.sfxBus);
      osc.start(now + i * 0.05); osc.stop(now + i * 0.05 + 0.36);
    });
  }

  playPickup() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.04);
      g.gain.setValueAtTime(0.09, now + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.16);
      osc.connect(g); g.connect(this.sfxBus);
      osc.start(now + i * 0.04); osc.stop(now + i * 0.04 + 0.17);
    });
  }

  tickHangarMusic(dt, active) {
    if (!this.ctx || this.muted || this.musicMuted || !active || this.ctx.state !== 'running') return;
    const stepDur = 0.42;
    this.musicAccum += dt;
    if (this.musicAccum < stepDur) return;
    this.musicAccum -= stepDur;
    const now = this.ctx.currentTime;
    const notes = [110, 130.81, 164.81, 146.83, 110, 164.81, 196.0, 164.81];
    const freq = notes[this.musicStep % notes.length];
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(480, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 1.6);
    osc.connect(flt); flt.connect(g); g.connect(this.musicBus);
    osc.start(now); osc.stop(now + stepDur * 1.7);
    this.musicStep = (this.musicStep + 1) % 64;
  }

  playCommsBeep() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1175].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      g.gain.setValueAtTime(0.055, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.06);
      osc.connect(g); g.connect(this.sfxBus);
      osc.start(now + i * 0.055); osc.stop(now + i * 0.055 + 0.065);
    });
  }

  playWarp() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.65);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.75);
  }

  playUpgrade() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.05);
      g.gain.setValueAtTime(0.11, now + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.18);
      osc.connect(g); g.connect(this.sfxBus);
      osc.start(now + i * 0.05); osc.stop(now + i * 0.05 + 0.2);
    });
  }

  playReward() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.07);
      g.gain.setValueAtTime(0.13, now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.26);
      osc.connect(g); g.connect(this.sfxBus);
      osc.start(now + i * 0.07); osc.stop(now + i * 0.07 + 0.28);
    });
  }

  playExplosion(scale = 1.0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.28 + scale * 0.25;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(900 * scale, now);
    flt.frequency.exponentialRampToValueAtTime(75, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.42, 0.25 * scale), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt); flt.connect(g); g.connect(this.sfxBus);
    src.start(now); src.stop(now + dur + 0.02);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + dur * 0.8);
    sg.gain.setValueAtTime(Math.min(0.42, 0.28 * scale), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
    sub.connect(sg); sg.connect(this.sfxBus);
    sub.start(now); sub.stop(now + dur);
  }

  playRingPass(combo = 1) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 440 * Math.pow(1.06, Math.min(combo, 12));
    [1, 1.25, 1.5].forEach((mult, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base * mult, now + idx * 0.045);
      g.gain.setValueAtTime(0.11, now + idx * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.18);
      osc.connect(g); g.connect(this.sfxBus);
      osc.start(now + idx * 0.045); osc.stop(now + idx * 0.045 + 0.2);
    });
  }

  playShieldHit() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.18);
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.21);
  }

  playBarrelRoll() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.28);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.32);
  }

  playBossAlert() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.28].forEach((offset) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now + offset);
      osc.frequency.linearRampToValueAtTime(125, now + offset + 0.22);
      g.gain.setValueAtTime(0.17, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.24);
      osc.connect(g); g.connect(this.sfxBus);
      osc.start(now + offset); osc.stop(now + offset + 0.25);
    });
  }
}
