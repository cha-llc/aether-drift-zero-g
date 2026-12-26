/**
 * AETHER DRIFT // ZERO-G — Custom Soundtrack Layer (src/tracks.js)
 * Only plays:
 *   - Landing / Hangar page : Kalidescope (kalidescope-p1.mp3)
 *   - Pause screen          : Mindfall Mix (mindfall-p4.mp3)
 *   - Debrief / Victory     : My Song 35 (mysong35.mp3)
 * All other pages/sectors use the game-matched procedural Web Audio synth music.
 */

export const TRACK_MAP = {
  landing: './audio/kalidescope-p1.mp3',
  pause:   './audio/mindfall-p4.mp3',
  debrief: './audio/mysong35.mp3'
};

export class TrackPlayer {
  constructor() {
    this.el = new Audio();
    this.el.loop = true;
    this.el.preload = 'auto';
    this.el.volume = 0.62;

    this.currentSrc = '';
    this.pendingSrc = '';
    this.muted = false;
    this.unlocked = false;
  }

  unlock() {
    this.unlocked = true;
    if (this.pendingSrc && !this.muted) {
      if (this.el.src === new URL(this.pendingSrc, document.baseURI).href) this._resume(this.pendingSrc);
      else this._start(this.pendingSrc);
    } else if (this.currentSrc && this.el.paused && !this.muted) {
      this.el.play().catch(() => {});
    }
  }

  resumeIfNeeded() {
    if (!document.hidden && this.unlocked && !this.muted && this.currentSrc && this.el.paused) this._resume(this.currentSrc);
  }

  setMuted(m) {
    this.muted = m;
    if (m) {
      this.el.pause();
    } else if (this.currentSrc) {
      this.el.play().catch(() => {});
    }
  }

  playScene(sceneKey) {
    const src = TRACK_MAP[sceneKey];
    if (!src) {
      this.stop();
      return;
    }
    this._queue(src);
  }

  stop() {
    this.pendingSrc = '';
    this.currentSrc = '';
    try {
      this.el.pause();
      this.el.currentTime = 0;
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

  _resume(src) {
    this.el.play().then(() => { if (this.currentSrc === src) this.pendingSrc = ''; }).catch(() => {});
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
        if (this.currentSrc === src) this.pendingSrc = src;
      });
    }
  }
}
