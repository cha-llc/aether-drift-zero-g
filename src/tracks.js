/**
 * AETHER DRIFT // ZERO-G — Custom WAV Soundtrack Layer (src/tracks.js)
 * Plays sliced parts of the user's 6 WAV files across different pages/screens
 * WITHOUT modifying the existing procedural Web Audio music or SFX in src/audio.js.
 */

export const TRACK_MAP = {
  landing:  './audio/kalidescope-p1.mp3',
  intro:    './audio/kalidescope-p2.mp3',
  help:     './audio/kalidescope-p2.mp3',
  dossier:  './audio/kalidescope-p3.mp3',
  briefing: './audio/heavy-rain-p3.mp3',
  pause:    './audio/mindfall-p4.mp3',
  debrief:  './audio/mysong35.mp3',
  boss:     './audio/running-p3.mp3',
  sectors: [
    './audio/mindfall-p1.mp3',   // Sector 01 // Tungsten Corridor
    './audio/heavy-rain-p1.mp3', // Sector 02 // Cryo Eclipse
    './audio/mindfall-p2.mp3',   // Sector 03 // Debris Belt 09
    './audio/mindfall-p3.mp3',   // Sector 04 // Iron Canyon
    './audio/running-p1.mp3',    // Sector 05 // Solar Flare
    './audio/heavy-rain-p2.mp3', // Sector 06 // Nebula Foundry
    './audio/running-p2.mp3',    // Sector 07 // Singularity Spire
    './audio/running-p3.mp3'     // Sector 08 // Helios Core
  ],
  stinger: './audio/symphonic-rock.mp3'
};

export class TrackPlayer {
  constructor() {
    this.el = new Audio();
    this.el.loop = true;
    this.el.preload = 'auto';
    this.el.volume = 0.55;

    this.stingerEl = new Audio(TRACK_MAP.stinger);
    this.stingerEl.preload = 'auto';
    this.stingerEl.volume = 0.65;

    this.currentSrc = '';
    this.pendingSrc = '';
    this.muted = false;
    this.unlocked = false;
  }

  unlock() {
    this.unlocked = true;
    if (this.pendingSrc && !this.muted) {
      this._start(this.pendingSrc);
    } else if (this.currentSrc && this.el.paused && !this.muted) {
      this.el.play().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = m;
    if (m) {
      this.el.pause();
      this.stingerEl.pause();
    } else if (this.currentSrc) {
      this.el.play().catch(() => {});
    }
  }

  playScene(sceneKey) {
    const src = TRACK_MAP[sceneKey];
    if (!src) return;
    this._queue(src);
  }

  playSector(index) {
    const list = TRACK_MAP.sectors;
    const src = list[Math.abs(index) % list.length];
    this._queue(src);
  }

  playStinger() {
    if (this.muted || !this.unlocked) return;
    try {
      this.stingerEl.currentTime = 0;
      this.stingerEl.play().catch(() => {});
    } catch (_) {}
  }

  _queue(src) {
    if (this.currentSrc === src) {
      if (!this.muted && this.unlocked && this.el.paused) {
        this.el.play().catch(() => {});
      }
      return;
    }
    this.pendingSrc = src;
    this.currentSrc = src;
    if (this.muted) return;
    this._start(src);
  }

  _start(src) {
    this.el.src = src;
    this.el.currentTime = 0;
    const p = this.el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.unlocked = true;
        if (this.pendingSrc === src) this.pendingSrc = '';
      }).catch(() => {
        // Browser autoplay blocked until user gesture; will retry on unlock()
        this.pendingSrc = src;
      });
    }
  }
}
