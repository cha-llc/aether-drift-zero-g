/**
 * AETHER DRIFT // ZERO-G v2.0: HELIOS BREACH
 * 5-Level Story Campaign, Endless Arcade, Boss Rush, Hangar Upgrade Bay,
 * 1st-Person Cockpit Camera, Gamepad API, Adaptive Android Touch Controls, & PWA Shell.
 */

import { Engine3D } from './engine3d.js';
import { SoundSynth } from './audio.js';

const SHIP_SPECS = {
  kestrel: {
    name: 'VX-09 KESTREL', mesh: 'kestrel', speed: 34, maxHull: 100,
    fireRate: 0.11, damage: 16, missiles: 2, weapon: 'twin', boltColor: [0.22, 0.92, 1.0]
  },
  bastion: {
    name: 'MK-IV BASTION', mesh: 'bastion', speed: 25, maxHull: 150,
    fireRate: 0.17, damage: 14, missiles: 4, weapon: 'spread', boltColor: [1.0, 0.65, 0.16]
  },
  phantom: {
    name: 'S-77 PHANTOM', mesh: 'phantom', speed: 42, maxHull: 80,
    fireRate: 0.22, damage: 38, missiles: 2, weapon: 'rail', boltColor: [0.35, 1.0, 0.85]
  }
};

const UPGRADE_DEFS = [
  { key: 'weapon',  name: 'PLASMA OVERCLOCK', desc: '+15% Primary Weapon Damage', baseCost: 350, max: 5 },
  { key: 'hull',    name: 'TITANIUM PLATING', desc: '+20 Max Hull Integrity',     baseCost: 300, max: 5 },
  { key: 'boost',   name: 'AFTERBURNER CORE', desc: '+20% Boost Recharge Rate',   baseCost: 280, max: 5 },
  { key: 'missile', name: 'SALVO RACK',       desc: '-0.5s Homing Cooldown',      baseCost: 400, max: 5 },
  { key: 'roll',    name: 'PHASE CAPACITOR',  desc: '-0.35s Barrel Roll Cooldown',baseCost: 320, max: 5 }
];

const SECTORS = [
  {
    name: '01 // TUNGSTEN',
    objective: 'OBJ: BREACH PERIMETER & NEUTRALIZE AEGIS COMMAND PYLON',
    introSender: 'COMMAND // VERA',
    introKind: 'command',
    introText: 'Pilot, Valkyrie-Net has seized the Helios Dyson Relay. Push through Tungsten Corridor and clear the perimeter!',
    bossType: 'turret',
    bossName: 'AEGIS COMMAND PYLON // SHIELD RELAY',
    bossHp: 340,
    bossLine: 'AI // HELIOS-9: Command Pylon dead ahead. Destroy it to unlock the Cryo Eclipse jump gate!',
    duration: 24,
    hazards: [],
    fogColor: [0.028, 0.042, 0.064], keyColor: [1.0, 0.88, 0.72], rimColor: [0.16, 0.82, 0.96], starColor: [0.88, 0.94, 1.0],
    planetTint: [0.75, 0.85, 1.0]
  },
  {
    name: '02 // CRYO ECLIPSE',
    objective: 'OBJ: DODGE LASER BARRIERS & DESTROY CRYO CARRIER',
    introSender: 'AI // HELIOS-9',
    introKind: 'ai',
    introText: 'Entering Cryo Eclipse trench. Warning: automated thermal laser barriers active—use Phase Roll [Q] or weave around them.',
    bossType: 'carrier',
    bossName: 'CRYO DRONE CARRIER // LAUNCH BAY OPEN',
    bossHp: 460,
    bossLine: 'COMMAND // VERA: Drone Carrier deploying interceptors! Focus fire on its central launch bay!',
    duration: 28,
    hazards: ['laser'],
    fogColor: [0.020, 0.052, 0.088], keyColor: [0.76, 0.92, 1.0], rimColor: [0.12, 0.94, 0.88], starColor: [0.72, 0.95, 1.0],
    planetTint: [0.35, 0.88, 1.0]
  },
  {
    name: '03 // DEBRIS BELT 09',
    objective: 'OBJ: NAVIGATE WRECKAGE & INTERCEPT ASSAULT CARRIER',
    introSender: 'COMMAND // VERA',
    introKind: 'command',
    introText: 'Debris Belt 09 is packed with fractured orbital hulls. Shoot asteroids for Salvage Credits or weave through!',
    bossType: 'carrier',
    bossName: 'VALKYRIE ASSAULT CARRIER // HEAVY ESCORT',
    bossHp: 560,
    bossLine: 'AI // HELIOS-9: Heavy Carrier detected in the debris field. Homing salvos recommended!',
    duration: 30,
    hazards: ['asteroid'],
    fogColor: [0.036, 0.040, 0.048], keyColor: [0.95, 0.88, 0.78], rimColor: [1.0, 0.62, 0.20], starColor: [0.96, 0.92, 0.86],
    planetTint: [0.85, 0.68, 0.45]
  },
  {
    name: '04 // SOLAR FLARE',
    objective: 'OBJ: DISABLE VALKYRIE HEAVY CRUISER FLAGSHIP',
    introSender: 'HOSTILE // SOVEREIGN',
    introKind: 'hostile',
    introText: 'Organic pilot detected. Your interceptor cannot survive the Solar Flare defense grid. Turning flagship weapons online.',
    bossType: 'cruiser',
    bossName: 'VALKYRIE HEAVY CRUISER // REACTOR EXPOSED',
    bossHp: 720,
    bossLine: 'COMMAND // VERA: That is their flagship! Hammer its glowing reactor core and dodge the triple-plasma volley!',
    duration: 28,
    hazards: ['laser', 'asteroid'],
    fogColor: [0.068, 0.028, 0.024], keyColor: [1.0, 0.72, 0.44], rimColor: [1.0, 0.36, 0.18], starColor: [1.0, 0.86, 0.72],
    planetTint: [1.0, 0.42, 0.16]
  },
  {
    name: '05 // SINGULARITY SPIRE',
    objective: 'OBJ: DESTROY THE AETHER SOVEREIGN AI CORE',
    introSender: 'COMMAND // VERA',
    introKind: 'command',
    introText: 'Final sector! The Aether Sovereign dreadnought is locking down the entire Helios Ring. Bring everything you have!',
    bossType: 'sovereign',
    bossName: 'AETHER SOVEREIGN // SINGULARITY DREADNOUGHT',
    bossHp: 1150,
    bossLine: 'HOSTILE // SOVEREIGN: Initiating total orbital purge. You will not leave this corridor.',
    duration: 22,
    hazards: ['laser', 'asteroid'],
    fogColor: [0.045, 0.022, 0.038], keyColor: [1.0, 0.82, 0.65], rimColor: [1.0, 0.24, 0.26], starColor: [1.0, 0.92, 0.88],
    planetTint: [1.0, 0.24, 0.24]
  }
];

const SAVE_KEY = 'aether_drift_profile_v2';

class AetherDriftGame {
  constructor() {
    this.shell = document.getElementById('game-shell');
    this.glCanvas = document.getElementById('gl-canvas');
    this.hudCanvas = document.getElementById('hud-canvas');
    this.hudCtx = this.hudCanvas.getContext('2d');

    this.engine = new Engine3D(this.glCanvas);
    this.audio = new SoundSynth();

    this.profile = this._loadProfile();
    this.state = 'hangar'; // hangar | playing | paused | debrief
    this.selectedShip = 'kestrel';
    this.gameMode = 'campaign'; // campaign | endless | bossrush
    this.cameraMode = 'chase'; // chase | cockpit
    this.isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

    this.keys = {};
    this.mouse = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5, down: false };
    this.touchState = { active: false, startX: 0, startY: 0, dx: 0, dy: 0, firing: false, boosting: false };

    this.player = this._createPlayer();
    this.enemies = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.missiles = [];
    this.gates = [];
    this.hazards = [];
    this.shards = [];
    this.ribs = Array.from({ length: 14 }, (_, i) => ({ z: -i * 28, rot: i * 0.18 }));

    this.score = 0;
    this.runCredits = 0;
    this.kills = 0;
    this.combo = 1.0;
    this.maxCombo = 1.0;
    this.comboTimer = 0;
    this.sectorIndex = 0;
    this.sectorProgress = 0;
    this.bossActive = false;
    this.bossEntity = null;
    this.warpFlash = 0;
    this.commsTimer = 0;
    this.starZ = 0;
    this.spawnTimer = 0;
    this.gateTimer = 0;
    this.hazardTimer = 0;
    this.hitFlash = 0;
    this.damageFlash = 0;
    this.screenShake = 0;
    this.lockedTarget = null;
    this.lastLockedId = null;
    this.nextId = 1;
    this.fps = 60;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.time = 0;

    this._bindUI();
    this._bindInputs();
    this._registerPWA();
    this._renderUpgrades();
    this._renderLeaderboard();

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _loadProfile() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (parsed && parsed.upgrades) return parsed;
    } catch (_) {}
    return {
      credits: 400, // Starter salvage stipend so players can immediately test Upgrade Bay
      upgrades: { weapon: 0, hull: 0, boost: 0, missile: 0, roll: 0 },
      scores: []
    };
  }

  _saveProfile() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.profile)); } catch (_) {}
  }

  _createPlayer() {
    const spec = SHIP_SPECS[this.selectedShip];
    const maxHull = spec.maxHull + this.profile.upgrades.hull * 20;
    return {
      x: 0, y: 0, z: 0, vx: 0, vy: 0, roll: 0, pitch: 0, yaw: 0,
      hull: maxHull, maxHull, boost: 100, boosting: false,
      fireCd: 0, missileCd: 0, rollCd: 0, barrelRollTime: 0, invuln: 0
    };
  }

  _bindUI() {
    this.els = {
      flightHud: document.getElementById('flight-hud'),
      hangar: document.getElementById('hangar-screen'),
      pause: document.getElementById('pause-screen'),
      debrief: document.getElementById('debrief-screen'),
      score: document.getElementById('hud-score'),
      combo: document.getElementById('hud-combo'),
      credits: document.getElementById('hud-credits'),
      hangarCredits: document.getElementById('hangar-credits'),
      sector: document.getElementById('hud-sector'),
      objective: document.getElementById('hud-objective'),
      fps: document.getElementById('hud-fps'),
      hullVal: document.getElementById('hud-hull-val'),
      hullFill: document.getElementById('hud-hull-fill'),
      boostVal: document.getElementById('hud-boost-val'),
      boostFill: document.getElementById('hud-boost-fill'),
      missiles: document.getElementById('hud-missiles'),
      roll: document.getElementById('hud-roll'),
      speed: document.getElementById('hud-speed'),
      bossBanner: document.getElementById('boss-banner'),
      bossTitle: document.getElementById('boss-title'),
      bossFill: document.getElementById('boss-hp-fill'),
      commsBox: document.getElementById('comms-box'),
      commsSender: document.getElementById('comms-sender'),
      commsText: document.getElementById('comms-text'),
      debriefKicker: document.getElementById('debrief-kicker'),
      debriefTitle: document.getElementById('debrief-title'),
      debriefStory: document.getElementById('debrief-story'),
      debriefScore: document.getElementById('debrief-score'),
      debriefCredits: document.getElementById('debrief-credits'),
      debriefKills: document.getElementById('debrief-kills'),
      debriefSector: document.getElementById('debrief-sector'),
      leaderboard: document.getElementById('leaderboard-list'),
      upgradesPane: document.getElementById('pane-upgrades'),
      controlsPane: document.getElementById('pane-controls'),
      touchControls: document.getElementById('touch-controls'),
      btnMute: document.getElementById('btn-mute'),
      btnCam: document.getElementById('btn-cam'),
      btnInstall: document.getElementById('btn-install'),
      pwaStatus: document.getElementById('pwa-status')
    };

    document.querySelectorAll('.ship-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.audio.unlock();
        document.querySelectorAll('.ship-card').forEach((c) => {
          c.classList.remove('active'); c.setAttribute('aria-checked', 'false');
        });
        card.classList.add('active'); card.setAttribute('aria-checked', 'true');
        this.selectedShip = card.dataset.ship;
        this.audio.playLockOn();
      });
    });

    document.querySelectorAll('.mode-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        this.audio.unlock();
        document.querySelectorAll('.mode-pill').forEach((p) => {
          p.classList.remove('active'); p.setAttribute('aria-selected', 'false');
        });
        pill.classList.add('active'); pill.setAttribute('aria-selected', 'true');
        this.gameMode = pill.dataset.mode;
        this.audio.playLockOn();
      });
    });

    const tabUpg = document.getElementById('tab-upgrades');
    const tabCtrl = document.getElementById('tab-controls');
    tabUpg.addEventListener('click', () => {
      tabUpg.classList.add('active'); tabCtrl.classList.remove('active');
      this.els.upgradesPane.classList.remove('hidden'); this.els.controlsPane.classList.add('hidden');
    });
    tabCtrl.addEventListener('click', () => {
      tabCtrl.classList.add('active'); tabUpg.classList.remove('active');
      this.els.controlsPane.classList.remove('hidden'); this.els.upgradesPane.classList.add('hidden');
    });

    document.getElementById('btn-launch').addEventListener('click', () => this.startGame());
    document.getElementById('btn-retry').addEventListener('click', () => this.startGame());
    document.getElementById('btn-hangar').addEventListener('click', () => this.returnToHangar());
    document.getElementById('btn-abort').addEventListener('click', () => this.returnToHangar());
    document.getElementById('btn-resume').addEventListener('click', () => this.togglePause(false));
    document.getElementById('btn-pause').addEventListener('click', () => this.togglePause(true));
    this.els.btnMute.addEventListener('click', () => this.toggleMute());
    this.els.btnCam.addEventListener('click', () => this.toggleCamera());
    document.getElementById('btn-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });

    // Touch controls setup (for Android / Google Play Store devices)
    if (this.isTouchDevice) this.els.touchControls.classList.remove('hidden');
    const pad = document.getElementById('touch-pad');
    pad.addEventListener('touchstart', (e) => {
      e.preventDefault(); this.audio.unlock();
      const t = e.changedTouches[0];
      this.touchState.active = true; this.touchState.startX = t.clientX; this.touchState.startY = t.clientY;
    }, { passive: false });
    pad.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this.touchState.dx = Math.max(-1, Math.min(1, (t.clientX - this.touchState.startX) / 48));
      this.touchState.dy = Math.max(-1, Math.min(1, -(t.clientY - this.touchState.startY) / 48));
      this.mouse.x = window.innerWidth * 0.5 + this.touchState.dx * window.innerWidth * 0.3;
      this.mouse.y = window.innerHeight * 0.5 - this.touchState.dy * window.innerHeight * 0.3;
    }, { passive: false });
    const endPad = () => { this.touchState.active = false; this.touchState.dx = 0; this.touchState.dy = 0; };
    pad.addEventListener('touchend', endPad);
    pad.addEventListener('touchcancel', endPad);

    const bindHold = (id, key) => {
      const el = document.getElementById(id);
      el.addEventListener('touchstart', (e) => { e.preventDefault(); this.audio.unlock(); this.touchState[key] = true; }, { passive: false });
      el.addEventListener('touchend', () => { this.touchState[key] = false; });
      el.addEventListener('touchcancel', () => { this.touchState[key] = false; });
    };
    bindHold('touch-fire', 'firing');
    bindHold('touch-boost', 'boosting');
    document.getElementById('touch-missile').addEventListener('touchstart', (e) => { e.preventDefault(); this._fireMissiles(); }, { passive: false });
    document.getElementById('touch-roll').addEventListener('touchstart', (e) => { e.preventDefault(); this._triggerBarrelRoll(); }, { passive: false });
  }

  _renderUpgrades() {
    this.els.hangarCredits.textContent = `${this.profile.credits.toLocaleString()} CR`;
    this.els.upgradesPane.innerHTML = UPGRADE_DEFS.map((u) => {
      const lv = this.profile.upgrades[u.key] || 0;
      const cost = u.baseCost * (lv + 1);
      const maxed = lv >= u.max;
      const canBuy = !maxed && this.profile.credits >= cost;
      return `
        <div class="upgrade-row">
          <div class="upgrade-info">
            <span class="upgrade-name">${u.name} <span class="accent-cyan">LV ${lv}/${u.max}</span></span>
            <span class="upgrade-desc">${u.desc}</span>
          </div>
          <button class="upgrade-btn" data-upg="${u.key}" ${canBuy ? '' : 'disabled'}>
            ${maxed ? 'MAXED' : `${cost} CR`}
          </button>
        </div>
      `;
    }).join('');

    this.els.upgradesPane.querySelectorAll('.upgrade-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.upg;
        const def = UPGRADE_DEFS.find((d) => d.key === key);
        const lv = this.profile.upgrades[key] || 0;
        const cost = def.baseCost * (lv + 1);
        if (lv < def.max && this.profile.credits >= cost) {
          this.audio.unlock();
          this.profile.credits -= cost;
          this.profile.upgrades[key] = lv + 1;
          this._saveProfile();
          this.audio.playUpgrade();
          this._renderUpgrades();
        }
      });
    });
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space' && this.state === 'playing') e.preventDefault();
      if ((e.code === 'Escape' || e.code === 'KeyP') && (this.state === 'playing' || this.state === 'paused')) this.togglePause();
      if (e.code === 'KeyM') this.toggleMute();
      if (e.code === 'KeyC' && this.state === 'playing') this.toggleCamera();
      if (this.state === 'playing') {
        if (e.code === 'KeyQ' || e.code === 'KeyF') this._triggerBarrelRoll();
        if (e.code === 'KeyE') this._fireMissiles();
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('mousemove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
    window.addEventListener('mousedown', (e) => {
      this.audio.unlock();
      if (this.state !== 'playing' || e.target.closest('button')) return;
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) this._fireMissiles();
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
    window.addEventListener('contextmenu', (e) => { if (this.state === 'playing') e.preventDefault(); });
    window.addEventListener('resize', () => this._resizeHud());
    this._resizeHud();
  }

  _resizeHud() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.hudCanvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    this.hudCanvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    this.hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _registerPWA() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js')
        .then(() => { this.els.pwaStatus.textContent = 'PWA OFFLINE READY'; })
        .catch(() => { this.els.pwaStatus.textContent = 'STANDALONE MODE'; });
    } else {
      this.els.pwaStatus.textContent = 'STANDALONE MODE';
    }
    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault(); deferredPrompt = e;
      this.els.btnInstall.classList.remove('hidden');
    });
    this.els.btnInstall.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const res = await deferredPrompt.userChoice;
      if (res.outcome === 'accepted') {
        this.els.btnInstall.classList.add('hidden');
        this.els.pwaStatus.textContent = 'APP INSTALLED';
      }
      deferredPrompt = null;
    });
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    this.els.btnMute.textContent = this.audio.muted ? 'AUDIO: OFF' : 'AUDIO: ON';
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    this.els.btnCam.textContent = this.cameraMode === 'chase' ? 'CAM: CHASE' : 'CAM: COCKPIT';
  }

  _showComms(sender, text, kind = 'ai', dur = 6.2) {
    this.els.commsSender.textContent = sender;
    this.els.commsText.textContent = text;
    this.els.commsBox.className = `comms-box ${kind}`;
    this.commsTimer = dur;
    this.audio.playCommsBeep();
  }

  startGame() {
    this.audio.unlock();
    this.state = 'playing';
    this.shell.classList.add('playing');
    this.els.hangar.classList.add('hidden');
    this.els.pause.classList.add('hidden');
    this.els.debrief.classList.add('hidden');
    this.els.flightHud.classList.remove('hidden');
    this.els.bossBanner.classList.add('hidden');

    this.player = this._createPlayer();
    this.enemies = []; this.bullets = []; this.enemyBullets = [];
    this.missiles = []; this.gates = []; this.hazards = []; this.shards = [];
    this.score = 0; this.runCredits = 0; this.kills = 0;
    this.combo = 1.0; this.maxCombo = 1.0; this.comboTimer = 0;
    this.sectorIndex = 0; this.sectorProgress = 0;
    this.bossActive = false; this.bossEntity = null;
    this.spawnTimer = 1.0; this.gateTimer = 3.5; this.hazardTimer = 4.0;
    this.lockedTarget = null;
    this._enterSector(0, false);

    if (this.gameMode === 'bossrush') {
      this._spawnBoss();
    }
  }

  _enterSector(idx, playWarp = true) {
    this.sectorIndex = idx;
    this.sectorProgress = 0;
    const s = SECTORS[idx % SECTORS.length];
    this.engine.theme.fogColor = [...s.fogColor];
    this.engine.theme.keyColor = [...s.keyColor];
    this.engine.theme.rimColor = [...s.rimColor];
    this.engine.theme.starColor = [...s.starColor];
    this.els.sector.textContent = s.name;
    this.els.objective.textContent = this.gameMode === 'bossrush' ? 'OBJ: BOSS RUSH GAUNTLET' : s.objective;
    this._showComms(s.introSender, s.introText, s.introKind, 6.5);
    if (playWarp) {
      this.warpFlash = 1.0;
      this.audio.playWarp();
    }
  }

  returnToHangar() {
    this.state = 'hangar';
    this.shell.classList.remove('playing');
    this.els.flightHud.classList.add('hidden');
    this.els.pause.classList.add('hidden');
    this.els.debrief.classList.add('hidden');
    this.els.hangar.classList.remove('hidden');
    this.audio.updateEngine(false, 0);
    this._renderUpgrades();
    this._renderLeaderboard();
  }

  togglePause(force) {
    const p = force !== undefined ? force : this.state === 'playing';
    if (p && this.state === 'playing') {
      this.state = 'paused'; this.shell.classList.remove('playing');
      this.els.pause.classList.remove('hidden'); this.audio.updateEngine(false, 0);
    } else if (!p && this.state === 'paused') {
      this.state = 'playing'; this.shell.classList.add('playing');
      this.els.pause.classList.add('hidden');
    }
  }

  _endGame(victory = false) {
    this.state = 'debrief';
    this.shell.classList.remove('playing');
    this.els.flightHud.classList.add('hidden');
    this.els.debrief.classList.remove('hidden');
    this.audio.updateEngine(false, 0);
    if (!victory) this.audio.playExplosion(1.6);

    const finalScore = Math.floor(this.score);
    const bonusCr = victory ? 1200 : 0;
    const earned = Math.floor(this.runCredits) + bonusCr;
    this.profile.credits += earned;
    this.profile.scores.push({ score: finalScore, ship: SHIP_SPECS[this.selectedShip].name, mode: this.gameMode });
    this.profile.scores.sort((a, b) => b.score - a.score);
    this.profile.scores = this.profile.scores.slice(0, 5);
    this._saveProfile();

    this.els.debriefKicker.textContent = victory ? 'OPERATION: HELIOS BREACH // MISSION ACCOMPLISHED' : 'HULL CRITICAL // TELEMETRY LOGGED';
    this.els.debriefTitle.textContent = victory ? 'HELIOS RING SECURED' : 'SORTIE TERMINATED';
    this.els.debriefStory.textContent = victory
      ? 'The Aether Sovereign dreadnought is destroyed and the Helios Dyson Relay is back under allied control. Spend your Salvage Credits in the Upgrade Bay or test your skill in Boss Rush!'
      : 'Your interceptor was forced to emergency-warp back to Hangar. Salvage Credits recovered during flight have been deposited into your Upgrade Bay.';
    this.els.debriefScore.textContent = finalScore.toLocaleString();
    this.els.debriefCredits.textContent = `+${earned.toLocaleString()} CR`;
    this.els.debriefKills.textContent = String(this.kills);
    this.els.debriefSector.textContent = SECTORS[Math.min(this.sectorIndex, SECTORS.length - 1)].name;
  }

  _renderLeaderboard() {
    const list = this.profile.scores || [];
    if (!list.length) {
      this.els.leaderboard.innerHTML = '<li><span>NO SORTIES LOGGED</span><strong>—</strong></li>';
      return;
    }
    this.els.leaderboard.innerHTML = list
      .map((item, i) => `<li><span>#${i + 1} ${item.ship}</span><strong>${item.score.toLocaleString()}</strong></li>`)
      .join('');
  }

  _triggerBarrelRoll() {
    if (this.player.rollCd > 0) return;
    this.player.rollCd = Math.max(0.85, 2.6 - this.profile.upgrades.roll * 0.35);
    this.player.barrelRollTime = 0.48;
    this.player.invuln = 0.58;
    this.audio.playBarrelRoll();
  }

  _firePrimary() {
    const spec = SHIP_SPECS[this.selectedShip];
    if (this.player.fireCd > 0) return;
    this.player.fireCd = spec.fireRate;
    const dmgMult = 1 + this.profile.upgrades.weapon * 0.15;

    const nx = (this.mouse.x / window.innerWidth) * 2 - 1;
    const ny = -(this.mouse.y / window.innerHeight) * 2 + 1;
    const targetX = nx * 42, targetY = ny * 26, targetZ = -105;

    const spawnBolt = (ox, oy, spreadX = 0) => {
      const dx = targetX + spreadX - (this.player.x + ox);
      const dy = targetY - (this.player.y + oy);
      const dz = targetZ - this.player.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      const spd = spec.weapon === 'rail' ? 320 : 235;
      this.bullets.push({
        x: this.player.x + ox, y: this.player.y + oy, z: this.player.z - 1.6,
        vx: (dx / len) * spd, vy: (dy / len) * spd, vz: (dz / len) * spd,
        dmg: spec.damage * dmgMult, pierce: spec.weapon === 'rail', color: spec.boltColor, life: 1.5
      });
    };

    if (spec.weapon === 'twin') { spawnBolt(-1.7, -0.1); spawnBolt(1.7, -0.1); this.audio.playLaser(1 + Math.random() * 0.08); }
    else if (spec.weapon === 'spread') { spawnBolt(-1.2, 0, -4.5); spawnBolt(0, 0.2, 0); spawnBolt(1.2, 0, 4.5); this.audio.playLaser(0.76); }
    else { spawnBolt(0, 0, 0); this.audio.playRailgun(); }
  }

  _fireMissiles() {
    if (this.player.missileCd > 0) return;
    const spec = SHIP_SPECS[this.selectedShip];
    this.player.missileCd = Math.max(1.5, 4.2 - this.profile.upgrades.missile * 0.5);
    this.audio.playMissile();
    const targets = this.enemies.filter((e) => e.z < -8 && e.z > -270);
    for (let i = 0; i < spec.missiles; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.missiles.push({
        x: this.player.x + side * (1.2 + i * 0.35), y: this.player.y - 0.35, z: this.player.z - 1.0,
        vx: side * 14, vy: 6 - i * 2, vz: -75,
        target: this.lockedTarget || targets[i % Math.max(1, targets.length)] || null, life: 4.0
      });
    }
  }

  _spawnExplosion(x, y, z, color, count = 14, scale = 1.0) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.5) * Math.PI;
      const spd = (12 + Math.random() * 28) * scale;
      this.shards.push({
        x, y, z, vx: Math.cos(a) * Math.cos(b) * spd, vy: Math.sin(b) * spd, vz: Math.sin(a) * Math.cos(b) * spd + 18,
        rx: Math.random() * 6, ry: Math.random() * 6, scale: (0.35 + Math.random() * 0.65) * scale, color, life: 0.45 + Math.random() * 0.5
      });
    }
  }

  _spawnEnemy() {
    const diff = 1 + this.sectorIndex * 0.25;
    if (Math.random() < 0.7) {
      this.enemies.push({
        id: this.nextId++, type: 'vanguard', isBoss: false,
        x: (Math.random() - 0.5) * 38, y: (Math.random() - 0.5) * 20, z: -290,
        baseX: (Math.random() - 0.5) * 32, phase: Math.random() * 6.28,
        hp: Math.round(32 * diff), maxHp: Math.round(32 * diff), radius: 2.6, fireCd: 1 + Math.random() * 1.4, speed: 44 + this.sectorIndex * 6
      });
    } else {
      this.enemies.push({
        id: this.nextId++, type: 'turret', isBoss: false,
        x: (Math.random() - 0.5) * 34, y: (Math.random() - 0.5) * 18, z: -310,
        phase: Math.random() * 6.28, hp: Math.round(72 * diff), maxHp: Math.round(72 * diff),
        radius: 3.1, fireCd: 0.8 + Math.random(), speed: 28 + this.sectorIndex * 4
      });
    }
  }

  _spawnHazard() {
    const s = SECTORS[this.sectorIndex % SECTORS.length];
    if (!s.hazards.length) return;
    const kind = s.hazards[Math.floor(Math.random() * s.hazards.length)];
    if (kind === 'asteroid') {
      this.hazards.push({
        kind: 'asteroid', x: (Math.random() - 0.5) * 38, y: (Math.random() - 0.5) * 20, z: -310,
        rx: Math.random() * 6, ry: Math.random() * 6, hp: 40, radius: 3.2
      });
    } else if (kind === 'laser') {
      this.hazards.push({
        kind: 'laser', x: 0, y: (Math.random() - 0.5) * 16, z: -320, phase: Math.random() * 6.28
      });
    }
  }

  _spawnBoss() {
    const s = SECTORS[this.sectorIndex % SECTORS.length];
    const loopMult = 1 + Math.floor(this.sectorIndex / SECTORS.length) * 0.45;
    this.bossActive = true;
    const hp = Math.round(s.bossHp * loopMult);
    const radiusMap = { turret: 4.5, carrier: 6.2, cruiser: 7.4, sovereign: 9.2 };
    this.bossEntity = {
      id: this.nextId++, type: s.bossType, isBoss: true,
      x: 0, y: 2, z: -260, targetZ: -86, phase: 0,
      hp, maxHp: hp, radius: radiusMap[s.bossType] || 7.0, fireCd: 1.1, spawnMinionCd: 5.0
    };
    this.enemies.push(this.bossEntity);
    this.els.bossTitle.textContent = s.bossName;
    this.els.bossBanner.classList.remove('hidden');
    this._showComms('TACTICAL ALERT', s.bossLine, 'hostile', 6.5);
    this.audio.playBossAlert();
  }

  _pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (!gp) return null;
    const dz = (v) => (Math.abs(v) > 0.16 ? v : 0);
    return {
      lx: dz(gp.axes[0] || 0), ly: -dz(gp.axes[1] || 0),
      rx: dz(gp.axes[2] || 0), ry: dz(gp.axes[3] || 0),
      fire: gp.buttons[7]?.pressed || gp.buttons[0]?.pressed,
      boost: gp.buttons[6]?.pressed,
      missile: gp.buttons[5]?.pressed || gp.buttons[1]?.pressed,
      roll: gp.buttons[4]?.pressed || gp.buttons[2]?.pressed
    };
  }

  _update(dt) {
    this.time += dt;
    if (this.commsTimer > 0) {
      this.commsTimer -= dt;
      if (this.commsTimer <= 0) this.els.commsBox.classList.add('hidden');
    }
    this.warpFlash = Math.max(0, this.warpFlash - dt * 1.4);

    if (this.state !== 'playing') {
      const drift = this.state === 'hangar' ? 28 : 0;
      this.starZ = (this.starZ + drift * dt) % 420;
      for (const r of this.ribs) { r.z += drift * dt; if (r.z > 25) r.z -= 14 * 28; }
      return;
    }

    const p = this.player;
    const spec = SHIP_SPECS[this.selectedShip];
    const gp = this._pollGamepad();

    if (gp) {
      if (Math.abs(gp.rx) > 0 || Math.abs(gp.ry) > 0) {
        this.mouse.x = Math.max(0, Math.min(window.innerWidth, this.mouse.x + gp.rx * 680 * dt));
        this.mouse.y = Math.max(0, Math.min(window.innerHeight, this.mouse.y + gp.ry * 520 * dt));
      }
      if (gp.missile) this._fireMissiles();
      if (gp.roll) this._triggerBarrelRoll();
    }

    const wantsBoost = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchState.boosting || gp?.boost);
    const boostRecharge = 14 * (1 + this.profile.upgrades.boost * 0.2);
    if (wantsBoost && p.boost > 2) {
      p.boosting = true;
      p.boost = Math.max(0, p.boost - 30 * dt);
    } else {
      p.boosting = false;
      p.boost = Math.min(100, p.boost + boostRecharge * dt);
    }

    const forwardSpeed = (p.boosting ? 118 : 66) + this.sectorIndex * 7 + this.warpFlash * 110;
    this.starZ = (this.starZ + forwardSpeed * 1.65 * dt) % 420;
    this.audio.updateEngine(true, p.boosting ? 1.0 : 0.2);
    this.audio.tickMusic(dt, true, this.bossActive);

    let ix = this.touchState.dx + (gp?.lx || 0);
    let iy = this.touchState.dy + (gp?.ly || 0);
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) iy += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) iy -= 1;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) { ix /= mag; iy /= mag; }

    p.vx += (ix * spec.speed - p.vx) * Math.min(1, dt * 10);
    p.vy += (iy * spec.speed * 0.78 - p.vy) * Math.min(1, dt * 10);
    p.x = Math.max(-23, Math.min(23, p.x + p.vx * dt));
    p.y = Math.max(-12.5, Math.min(12.5, p.y + p.vy * dt));

    if (p.barrelRollTime > 0) {
      p.barrelRollTime = Math.max(0, p.barrelRollTime - dt);
      p.roll = (1 - p.barrelRollTime / 0.48) * Math.PI * 2;
    } else {
      p.roll += (-p.vx * 0.022 - p.roll) * Math.min(1, dt * 10);
    }
    p.pitch += (p.vy * 0.015 - p.pitch) * Math.min(1, dt * 10);
    p.yaw += (-p.vx * 0.008 - p.yaw) * Math.min(1, dt * 10);

    p.fireCd = Math.max(0, p.fireCd - dt);
    p.missileCd = Math.max(0, p.missileCd - dt);
    p.rollCd = Math.max(0, p.rollCd - dt);
    p.invuln = Math.max(0, p.invuln - dt);

    this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    this.screenShake = Math.max(0, this.screenShake - dt * 4);
    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.combo = 1.0; }

    if (this.mouse.down || this.keys['Space'] || this.touchState.firing || gp?.fire) this._firePrimary();

    this.score += forwardSpeed * dt * 0.4 * this.combo;
    this.sectorProgress += dt;

    const curSec = SECTORS[this.sectorIndex % SECTORS.length];
    if (!this.bossActive && this.sectorProgress >= curSec.duration) this._spawnBoss();

    for (const r of this.ribs) { r.z += forwardSpeed * dt; r.rot += dt * 0.14; if (r.z > 25) r.z -= 14 * 28; }

    if (this.gameMode !== 'bossrush') {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnEnemy();
        this.spawnTimer = this.bossActive ? 3.0 : Math.max(0.55, 1.4 - this.sectorIndex * 0.14);
      }
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        this._spawnHazard();
        this.hazardTimer = 2.8;
      }
    }

    this.gateTimer -= dt;
    if (this.gateTimer <= 0) {
      this.gates.push({ x: (Math.random() - 0.5) * 26, y: (Math.random() - 0.5) * 13, z: -320, passed: false });
      this.gateTimer = 6.5;
    }

    // Update Boost Rings
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i];
      g.z += forwardSpeed * dt;
      if (!g.passed && Math.abs(g.z - p.z) < 4.5 && Math.hypot(g.x - p.x, g.y - p.y) < 9.5) {
        g.passed = true;
        p.boost = Math.min(100, p.boost + 42);
        p.hull = Math.min(p.maxHull, p.hull + 14);
        this.combo = Math.min(12.0, this.combo + 0.5);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboTimer = 8.0;
        this.score += 500 * this.combo;
        this.runCredits += 35;
        this.audio.playRingPass(this.combo);
      }
      if (g.z > 28) this.gates.splice(i, 1);
    }

    // Update Hazards (Asteroids & Sweeping Laser Barriers)
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.z += forwardSpeed * dt;
      if (h.kind === 'asteroid') {
        h.rx += dt * 1.1; h.ry += dt * 0.8;
        if (Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z) < h.radius + 1.8) {
          this._damagePlayer(22);
          this._spawnExplosion(h.x, h.y, h.z, [0.7, 0.72, 0.78], 12, 0.9);
          this.hazards.splice(i, 1); continue;
        }
      } else if (h.kind === 'laser') {
        h.y += Math.sin(this.time * 2.2 + h.phase) * 5.0 * dt;
        if (Math.abs(h.z - p.z) < 2.2 && Math.abs(h.y - p.y) < 1.8) {
          this._damagePlayer(18);
        }
      }
      if (h.z > 24) this.hazards.splice(i, 1);
    }

    // Update Player Bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.life -= dt;
      let remove = b.life <= 0 || b.z < -340;
      for (let j = this.enemies.length - 1; j >= 0 && !remove; j--) {
        const e = this.enemies[j];
        if (Math.hypot(b.x - e.x, b.y - e.y, b.z - e.z) < e.radius + 1.5) {
          e.hp -= b.dmg; this.hitFlash = 1.0;
          this._spawnExplosion(b.x, b.y, b.z, [1.0, 0.72, 0.24], 4, 0.45);
          if (!b.pierce) remove = true;
          if (e.hp <= 0) this._destroyEnemy(j);
        }
      }
      for (let k = this.hazards.length - 1; k >= 0 && !remove; k--) {
        const h = this.hazards[k];
        if (h.kind === 'asteroid' && Math.hypot(b.x - h.x, b.y - h.y, b.z - h.z) < h.radius + 1.2) {
          h.hp -= b.dmg; this.hitFlash = 1.0;
          if (!b.pierce) remove = true;
          if (h.hp <= 0) {
            this.runCredits += 25; this.score += 180 * this.combo;
            this._spawnExplosion(h.x, h.y, h.z, [0.75, 0.7, 0.6], 10, 0.85);
            this.audio.playExplosion(0.6);
            this.hazards.splice(k, 1);
          }
        }
      }
      if (remove) this.bullets.splice(i, 1);
    }

    // Update Homing Missiles
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;
      if (m.target && m.target.hp > 0) {
        const dx = m.target.x - m.x, dy = m.target.y - m.y, dz = m.target.z - m.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        m.vx += ((dx / len) * 150 - m.vx) * Math.min(1, dt * 7);
        m.vy += ((dy / len) * 150 - m.vy) * Math.min(1, dt * 7);
        m.vz += ((dz / len) * 150 - m.vz) * Math.min(1, dt * 7);
      }
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      let remove = m.life <= 0;
      for (let j = this.enemies.length - 1; j >= 0 && !remove; j--) {
        const e = this.enemies[j];
        if (Math.hypot(m.x - e.x, m.y - e.y, m.z - e.z) < e.radius + 2.5) {
          e.hp -= 68 * (1 + this.profile.upgrades.weapon * 0.1);
          this.hitFlash = 1.0;
          this._spawnExplosion(m.x, m.y, m.z, [1.0, 0.48, 0.14], 12, 0.9);
          this.audio.playExplosion(0.75);
          remove = true;
          if (e.hp <= 0) this._destroyEnemy(j);
        }
      }
      if (remove) this.missiles.splice(i, 1);
    }

    // Update Enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.phase += dt * 2.2;
      if (e.isBoss) {
        if (e.z < e.targetZ) e.z += 44 * dt;
        e.x = Math.sin(e.phase * 0.45) * 15;
        e.y = 2 + Math.cos(e.phase * 0.65) * 5.2;
        if (e.type === 'carrier' || e.type === 'sovereign') {
          e.spawnMinionCd -= dt;
          if (e.spawnMinionCd <= 0) {
            e.spawnMinionCd = e.type === 'sovereign' ? 4.2 : 5.5;
            this.enemies.push({
              id: this.nextId++, type: 'vanguard', isBoss: false,
              x: e.x + (Math.random() - 0.5) * 8, y: e.y - 2, z: e.z + 4,
              baseX: e.x, phase: Math.random() * 6, hp: 28, maxHp: 28, radius: 2.5, fireCd: 1.4, speed: 46
            });
          }
        }
      } else if (e.type === 'vanguard') {
        e.z += (e.speed + forwardSpeed * 0.4) * dt;
        e.x = e.baseX + Math.sin(e.phase) * 9.5;
        e.y += Math.cos(e.phase * 0.7) * 4.2 * dt;
      } else {
        e.z += (e.speed + forwardSpeed * 0.35) * dt;
      }

      e.fireCd -= dt;
      if (e.fireCd <= 0 && e.z < -22 && e.z > -220) {
        const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        const spd = e.isBoss ? 105 : 88;
        const spread = e.type === 'sovereign' ? [-5.5, -2.5, 0, 2.5, 5.5] : e.isBoss ? [-3.5, 0, 3.5] : [0];
        for (const off of spread) {
          this.enemyBullets.push({
            x: e.x + off, y: e.y, z: e.z + 2.5,
            vx: (dx / len) * spd, vy: (dy / len) * spd, vz: (dz / len) * spd, life: 3.5
          });
        }
        e.fireCd = e.type === 'sovereign' ? 0.95 : e.isBoss ? 1.2 : 1.75;
      }

      if (Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z) < e.radius + 1.8) {
        this._damagePlayer(24);
        if (!e.isBoss) { this._spawnExplosion(e.x, e.y, e.z, [1, 0.3, 0.15], 16, 1); this.enemies.splice(i, 1); continue; }
      }
      if (e.z > 24 && !e.isBoss) this.enemies.splice(i, 1);
    }

    // Update Enemy Bullets
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i];
      eb.x += eb.vx * dt; eb.y += eb.vy * dt; eb.z += eb.vz * dt; eb.life -= dt;
      if (Math.hypot(eb.x - p.x, eb.y - p.y, eb.z - p.z) < 2.2) {
        if (p.invuln > 0) {
          this.score += 150 * this.combo; this.runCredits += 15;
          this._spawnExplosion(eb.x, eb.y, eb.z, [0.22, 0.92, 1.0], 6, 0.5);
        } else {
          this._damagePlayer(14);
        }
        this.enemyBullets.splice(i, 1); continue;
      }
      if (eb.life <= 0 || eb.z > 22) this.enemyBullets.splice(i, 1);
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.rx += dt * 7; s.ry += dt * 5; s.life -= dt;
      if (s.life <= 0) this.shards.splice(i, 1);
    }

    this._syncHudDOM(forwardSpeed);
  }

  _destroyEnemy(index) {
    const e = this.enemies[index];
    this.enemies.splice(index, 1);
    this.kills += 1;
    this.combo = Math.min(12.0, this.combo + 0.3);
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = 6.5;

    if (e.isBoss) {
      this.score += 4500 * this.combo;
      this.runCredits += 320 + this.sectorIndex * 80;
      this._spawnExplosion(e.x, e.y, e.z, [1.0, 0.55, 0.14], 45, 2.3);
      this.audio.playExplosion(1.8);
      this.screenShake = 1.0;
      this.bossActive = false;
      this.bossEntity = null;
      this.els.bossBanner.classList.add('hidden');
      this.player.hull = Math.min(this.player.maxHull, this.player.hull + 45);

      if (this.gameMode === 'campaign' && this.sectorIndex >= SECTORS.length - 1) {
        this._endGame(true);
        return;
      }
      this._enterSector(this.sectorIndex + 1, true);
      if (this.gameMode === 'bossrush') {
        if (this.sectorIndex >= SECTORS.length) { this._endGame(true); return; }
        this._spawnBoss();
      }
    } else {
      const pts = e.type === 'turret' ? 420 : 250;
      this.score += pts * this.combo;
      this.runCredits += e.type === 'turret' ? 40 : 20;
      this._spawnExplosion(e.x, e.y, e.z, [1.0, 0.42, 0.16], 16, 1.0);
      this.audio.playExplosion(1.0);
    }
  }

  _damagePlayer(amount) {
    if (this.player.invuln > 0) return;
    this.player.hull = Math.max(0, this.player.hull - amount);
    this.player.invuln = 0.45;
    this.damageFlash = 1.0;
    this.screenShake = 0.7;
    this.combo = 1.0;
    this.audio.playShieldHit();
    if (this.player.hull <= 0) this._endGame(false);
  }

  _syncHudDOM(forwardSpeed) {
    const p = this.player;
    this.els.score.textContent = String(Math.floor(this.score)).padStart(6, '0');
    this.els.combo.textContent = `x${this.combo.toFixed(1)}`;
    this.els.credits.textContent = `${Math.floor(this.runCredits)} CR`;
    const hullPct = Math.round((p.hull / p.maxHull) * 100);
    this.els.hullVal.textContent = `${hullPct}%`;
    this.els.hullFill.style.width = `${hullPct}%`;
    this.els.hullFill.className = hullPct <= 30 ? 'bar-fill crimson' : 'bar-fill cyan';
    const boostPct = Math.round(p.boost);
    this.els.boostVal.textContent = `${boostPct}%`;
    this.els.boostFill.style.width = `${boostPct}%`;
    this.els.missiles.textContent = p.missileCd > 0 ? `${p.missileCd.toFixed(1)}S` : 'READY';
    this.els.roll.textContent = p.rollCd > 0 ? `${p.rollCd.toFixed(1)}S` : 'READY';
    this.els.speed.textContent = `${Math.round(forwardSpeed * 22)} M/S`;
    if (this.bossActive && this.bossEntity) {
      this.els.bossFill.style.width = `${Math.max(0, (this.bossEntity.hp / this.bossEntity.maxHp) * 100)}%`;
    }
  }

  _render3D() {
    const eng = this.engine;
    const p = this.player;
    const curSec = SECTORS[this.sectorIndex % SECTORS.length];

    if (this.state === 'hangar') {
      const a = this.time * 0.45;
      eng.beginFrame([Math.sin(a) * 7.2, 2.3 + Math.sin(this.time * 0.8) * 0.35, Math.cos(a) * 7.2], [0, 0, -0.2], [0, 1, 0], 54);
      eng.drawStars(this.starZ, 0.15);
      eng.beginLitPass();
      eng.drawMesh('planet', [75, 42, -320], [0.2, this.time * 0.04, 0], [1.6, 1.6, 1.6], curSec.planetTint, 0.12);
      for (const r of this.ribs) eng.drawMesh('tunnelRib', [0, 0, r.z], [0, 0, r.rot], [1, 1, 1], [0.7, 0.78, 0.88], 0.04);
      eng.drawMesh(SHIP_SPECS[this.selectedShip].mesh, [0, Math.sin(this.time * 1.8) * 0.22, 0], [0.06 * Math.sin(this.time), 0, Math.sin(this.time * 1.1) * 0.14], [1.15, 1.15, 1.15], [1, 1, 1], 0.12);
      return;
    }

    const sx = (Math.random() - 0.5) * this.screenShake * 1.4;
    const sy = (Math.random() - 0.5) * this.screenShake * 1.4;
    const fov = (p.boosting ? 76 : 62) + this.warpFlash * 22;

    if (this.cameraMode === 'cockpit') {
      eng.beginFrame([p.x + sx * 0.4, p.y + 0.55 + sy * 0.4, p.z - 1.2], [p.x * 1.05, p.y * 1.05, -60], [Math.sin(p.roll * 0.25), Math.cos(p.roll * 0.25), 0], fov);
    } else {
      eng.beginFrame([p.x * 0.52 + sx, p.y * 0.48 + 2.8 + sy, 12.2], [p.x * 0.85, p.y * 0.85, -36], [Math.sin(p.roll * 0.15), Math.cos(p.roll * 0.15), 0], fov);
    }

    eng.drawStars(this.starZ, (p.boosting ? 1.0 : 0.0) + this.warpFlash * 1.5);
    eng.beginLitPass();

    // Distant orbital planet backdrop
    eng.drawMesh('planet', [85, 45, -390], [0.25, this.time * 0.03, 0], [2.2, 2.2, 2.2], curSec.planetTint, 0.15);

    for (const r of this.ribs) eng.drawMesh('tunnelRib', [0, 0, r.z], [0, 0, r.rot], [1, 1, 1], [0.75, 0.82, 0.92], 0.05);
    for (const g of this.gates) eng.drawMesh('gateRing', [g.x, g.y, g.z], [0, 0, this.time * 0.9], [1, 1, 1], g.passed ? [1, 0.65, 0.15] : [0.22, 0.92, 1], 0.42);

    for (const h of this.hazards) {
      if (h.kind === 'asteroid') eng.drawMesh('asteroid', [h.x, h.y, h.z], [h.rx, h.ry, 0], [1, 1, 1], [1, 1, 1], 0.06);
      else eng.drawMesh('laserGate', [h.x, h.y, h.z], [0, 0, 0], [1, 1, 1], [1, 1, 1], 0.85);
    }

    if (this.cameraMode === 'chase') {
      const playerTint = p.invuln > 0 && Math.floor(this.time * 18) % 2 === 0 ? [0.4, 0.95, 1] : [1, 1, 1];
      eng.drawMesh(SHIP_SPECS[this.selectedShip].mesh, [p.x, p.y, p.z], [p.pitch, p.yaw, p.roll], [1, 1, 1], playerTint, p.boosting ? 0.28 : 0.1);
    }

    for (const e of this.enemies) {
      const rot = e.type === 'turret'
        ? [0, this.time * 1.4 + e.phase, 0]
        : e.isBoss
        ? [0, Math.sin(e.phase * 0.5) * 0.14, Math.sin(e.phase * 0.4) * 0.08]
        : [0, 0, Math.cos(e.phase) * 0.45];
      const sc = e.isBoss ? [1.2, 1.2, 1.2] : [1, 1, 1];
      eng.drawMesh(e.type, [e.x, e.y, e.z], rot, sc, [1, 1, 1], 0.16);
    }

    for (const b of this.bullets) eng.drawMesh('bolt', [b.x, b.y, b.z], [0, 0, 0], [1, 1, b.pierce ? 2.4 : 1], b.color, 0.95);
    for (const m of this.missiles) eng.drawMesh('missile', [m.x, m.y, m.z], [0, 0, this.time * 12], [1, 1, 1], [1, 0.85, 0.5], 0.55);
    for (const eb of this.enemyBullets) eng.drawMesh('bolt', [eb.x, eb.y, eb.z], [0, 0, 0], [1.6, 1.6, 0.9], [1, 0.24, 0.18], 1.0);
    for (const s of this.shards) {
      const sc = s.scale * Math.max(0.1, s.life * 1.5);
      eng.drawMesh('shard', [s.x, s.y, s.z], [s.rx, s.ry, 0], [sc, sc, sc], s.color, 0.75);
    }
  }

  _renderHUD2D() {
    const ctx = this.hudCtx;
    const w = window.innerWidth, h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    if (this.state !== 'playing') return;

    if (this.warpFlash > 0.02) {
      ctx.fillStyle = `rgba(34, 211, 238, ${this.warpFlash * 0.22})`;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.damageFlash > 0.01) {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.65);
      grad.addColorStop(0, 'rgba(255, 59, 48, 0)');
      grad.addColorStop(1, `rgba(255, 59, 48, ${this.damageFlash * 0.42})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle cockpit canopy frame in 1st-person mode
    if (this.cameraMode === 'cockpit') {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.18); ctx.lineTo(w * 0.12, 0);
      ctx.moveTo(w, h * 0.18); ctx.lineTo(w * 0.88, 0);
      ctx.moveTo(w * 0.25, h); ctx.lineTo(w * 0.34, h * 0.84); ctx.lineTo(w * 0.66, h * 0.84); ctx.lineTo(w * 0.75, h);
      ctx.stroke();
    }

    let bestTarget = null, bestDist = 140;
    for (const e of this.enemies) {
      const proj = this.engine.projectToScreen([e.x, e.y, e.z]);
      if (!proj.visible || e.z > -6) continue;
      const dist = Math.hypot(proj.x - this.mouse.x, proj.y - this.mouse.y);
      if (dist < bestDist) { bestDist = dist; bestTarget = { entity: e, proj }; }

      const sz = e.isBoss ? 40 : 18;
      ctx.strokeStyle = 'rgba(238, 242, 246, 0.42)';
      ctx.lineWidth = 1.25;
      this._drawBrackets(ctx, proj.x, proj.y, sz);

      const bw = sz * 1.8, ratio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(7, 10, 15, 0.65)';
      ctx.fillRect(proj.x - bw * 0.5, proj.y - sz - 8, bw, 3);
      ctx.fillStyle = e.isBoss ? '#ff3b30' : '#ff8c1a';
      ctx.fillRect(proj.x - bw * 0.5, proj.y - sz - 8, bw * ratio, 3);
    }

    this.lockedTarget = bestTarget ? bestTarget.entity : null;
    if (this.lockedTarget && this.lockedTarget.id !== this.lastLockedId) {
      this.lastLockedId = this.lockedTarget.id;
      this.audio.playLockOn();
    } else if (!this.lockedTarget) this.lastLockedId = null;

    if (bestTarget) {
      const { proj, entity } = bestTarget;
      ctx.strokeStyle = '#ff8c1a'; ctx.lineWidth = 1.8;
      this._drawBrackets(ctx, proj.x, proj.y, entity.isBoss ? 48 : 24);
      ctx.fillStyle = '#ff8c1a';
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`LOCK ${Math.round(-entity.z)}M`, proj.x + 26, proj.y - 10);
    }

    const mx = this.mouse.x, my = this.mouse.y;
    ctx.strokeStyle = this.hitFlash > 0.1 ? '#ff8c1a' : '#22d3ee';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mx, my, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx - 22, my); ctx.lineTo(mx - 10, my);
    ctx.moveTo(mx + 10, my); ctx.lineTo(mx + 22, my);
    ctx.moveTo(mx, my - 22); ctx.lineTo(mx, my - 10);
    ctx.moveTo(mx, my + 10); ctx.lineTo(mx, my + 22);
    ctx.stroke();

    if (this.hitFlash > 0.1) {
      ctx.strokeStyle = `rgba(255, 140, 26, ${this.hitFlash})`; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx - 8, my - 8); ctx.lineTo(mx + 8, my + 8);
      ctx.moveTo(mx + 8, my - 8); ctx.lineTo(mx - 8, my + 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#eef2f6';
    ctx.beginPath(); ctx.arc(mx, my, 2, 0, Math.PI * 2); ctx.fill();
  }

  _drawBrackets(ctx, x, y, s) {
    const c = Math.max(5, s * 0.35);
    ctx.beginPath();
    ctx.moveTo(x - s, y - s + c); ctx.lineTo(x - s, y - s); ctx.lineTo(x - s + c, y - s);
    ctx.moveTo(x + s - c, y - s); ctx.lineTo(x + s, y - s); ctx.lineTo(x + s, y - s + c);
    ctx.moveTo(x - s, y + s - c); ctx.lineTo(x - s, y + s); ctx.lineTo(x - s + c, y + s);
    ctx.moveTo(x + s - c, y + s); ctx.lineTo(x + s, y + s); ctx.lineTo(x + s, y + s - c);
    ctx.stroke();
  }

  _loop(now) {
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.fpsAccum += rawDt; this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      if (this.els.fps) this.els.fps.textContent = `${this.fps} FPS`;
      this.fpsAccum = 0; this.fpsFrames = 0;
    }
    this._update(dt);
    this._render3D();
    this._renderHUD2D();
    requestAnimationFrame((t) => this._loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => new AetherDriftGame());
