/**
 * AETHER DRIFT // ZERO-G v2.0 — Procedural Web Audio Synthesizer + Dynamic Soundtrack
 * Zero external audio assets. Synthesizes combat SFX, radio comms, warp jumps, and adaptive synth pulse.
 */

export class SoundSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.engineOsc = null;
    this.engineSub = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.noiseBuf = null;
    this.musicStep = 0;
    this.musicAccum = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.42;
    this.master.connect(this.ctx.destination);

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
    this.engineGain.connect(this.master);

    this.engineOsc.start();
    this.engineSub.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  updateEngine(active, boostRatio) {
    if (!this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(active ? 0.065 + boostRatio * 0.075 : 0.0, now, 0.08);
    this.engineOsc.frequency.setTargetAtTime(52 + boostRatio * 48, now, 0.06);
    this.engineSub.frequency.setTargetAtTime(34 + boostRatio * 24, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(170 + boostRatio * 520, now, 0.08);
  }

  tickMusic(dt, active, bossMode) {
    if (!this.ctx || this.muted || !active) return;
    const stepDur = bossMode ? 0.145 : 0.19;
    this.musicAccum += dt;
    if (this.musicAccum < stepDur) return;
    this.musicAccum -= stepDur;

    const now = this.ctx.currentTime;
    const bassNotes = bossMode
      ? [55, 55, 65.4, 55, 73.4, 55, 61.7, 49]
      : [55, 55, 65.4, 55, 82.4, 73.4, 65.4, 55];
    const freq = bassNotes[this.musicStep % bassNotes.length];

    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = bossMode ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(bossMode ? 520 : 320, now);
    flt.frequency.exponentialRampToValueAtTime(110, now + stepDur * 0.9);
    g.gain.setValueAtTime(bossMode ? 0.095 : 0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 0.92);

    osc.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + stepDur);

    this.musicStep = (this.musicStep + 1) % 32;
  }

  playLaser(pitch = 1.0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(160 * pitch, now + 0.09);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + 0.1);
  }

  playRailgun() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.16);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + 0.18);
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
    src.connect(flt); flt.connect(g); g.connect(this.master);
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
    osc.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + 0.095);
  }

  playCommsBeep() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1175].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      g.gain.setValueAtTime(0.06, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.06);
      osc.connect(g); g.connect(this.master);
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
    osc.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + 0.75);
  }

  playUpgrade() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.05);
      g.gain.setValueAtTime(0.11, now + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.16);
      osc.connect(g); g.connect(this.master);
      osc.start(now + i * 0.05); osc.stop(now + i * 0.05 + 0.18);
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
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + dur + 0.02);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + dur * 0.8);
    sg.gain.setValueAtTime(Math.min(0.42, 0.28 * scale), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
    sub.connect(sg); sg.connect(this.master);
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
      osc.connect(g); g.connect(this.master);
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
    osc.connect(g); g.connect(this.master);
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
    osc.connect(g); g.connect(this.master);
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
      osc.connect(g); g.connect(this.master);
      osc.start(now + offset); osc.stop(now + offset + 0.25);
    });
  }
}
