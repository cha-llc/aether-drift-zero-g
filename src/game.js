/**
 * AETHER DRIFT // ZERO-G v5.0: APEX EDITION
 * Complete upgrade bundle:
 * - Purchasable & Equippable AUTO-AIM GIMBAL & AUTO-HOMING MISSILE POD (Salvage Credits)
 * - Wingman AI Escort (Lt. Kael "Wraith" Torres in 3D)
 * - Energy Shield Generator, Auto-Repair Nanites, Missile Capacity, Overcharge Hyper-Beam
 * - Mid-Flight 3D Power-Up Drops (Repair / Shield / Rapid Fire / Salvage)
 * - Secret 4th Apex Ship (X-00 ECLIPSE)
 * - Daily Challenge Sortie, Branching Story Choices, 8 Sectors, Cast & SVG Portraits
 * - Multi-Track Procedural Synth OST + Ambient Hangar Music + Voice Blips
 * - Play Store Options (Sensitivity, Auto-Fire, Graphics Quality, Haptics)
 */

import { renderSize, readGamepad, AutoQuality } from './device-compat.mjs';
import { Engine3D } from './engine3d.js';
import { SoundSynth } from './audio.js';
import { TrackPlayer } from './tracks.js';
import { BOSS_DOSSIERS, SECTOR_BOSS_DOSSIER_IDS, COOP_MISSIONS } from './lore.js';
import { CoopClient, reconcileBossState } from './coop.js';
import { PlayerIntel } from './player-intel.mjs';
import { createIntelUI } from './intel-ui.js';

const CLOUD_SESSION_PREFIX = 'aether_drift_cloud_session_v1__';

const SHIP_SPECS = {
  kestrel: { name: 'VX-09 KESTREL', mesh: 'kestrel', speed: 34, maxHull: 100, maxShield: 60,  missiles: 2, defaultWpn: 'twin' },
  bastion: { name: 'MK-IV BASTION', mesh: 'bastion', speed: 26, maxHull: 150, maxShield: 90,  missiles: 4, defaultWpn: 'spread' },
  phantom: { name: 'S-77 PHANTOM',  mesh: 'phantom', speed: 42, maxHull: 80,  maxShield: 55,  missiles: 2, defaultWpn: 'rail' },
  eclipse: { name: 'X-00 ECLIPSE',  mesh: 'phantom', speed: 46, maxHull: 140, maxShield: 120, missiles: 5, defaultWpn: 'nova' }
};

const WEAPONS = {
  twin:   { id: 'twin',   key: '1', label: 'TWIN',   name: 'TWIN PLASMA',   rate: 0.11, dmg: 16, spd: 240, color: [0.22, 0.92, 1.0], pierce: false },
  spread: { id: 'spread', key: '2', label: 'FLAK',   name: 'SCATTER FLAK',  rate: 0.17, dmg: 14, spd: 225, color: [1.0, 0.65, 0.16], pierce: false },
  rail:   { id: 'rail',   key: '3', label: 'RAIL',   name: 'RAIL-LANCE',    rate: 0.22, dmg: 38, spd: 330, color: [0.35, 1.0, 0.85], pierce: true },
  nova:   { id: 'nova',   key: '4', label: 'NOVA',   name: 'NOVA BURST',    rate: 0.14, dmg: 26, spd: 280, color: [1.0, 0.82, 0.20], pierce: true },
  arc:    { id: 'arc',    key: '5', label: 'ARC',    name: 'ARC COIL',      rate: 0.15, dmg: 20, spd: 265, color: [0.38, 0.82, 1.0], pierce: false },
  vortex: { id: 'vortex', key: '6', label: 'VORTEX', name: 'PLASMA VORTEX', rate: 0.30, dmg: 48, spd: 205, color: [0.78, 0.36, 1.0], pierce: true }
};

const MODULES = [
  { key: 'autoAim',       name: 'AUTO-AIM GIMBAL [Z]',       desc: 'Automatically tracks & leads the nearest locked hostile with primary fire.', cost: 750 },
  { key: 'autoMissile',   name: 'AUTO-HOMING MISSILE POD [V]',desc: 'Automatically locks targets and fires homing missile salvos when ready.',    cost: 950 },
  { key: 'wingman',       name: 'WRAITH WINGMAN ESCORT',     desc: 'Lt. Kael Torres flies beside you in 3D firing support plasma bolts.',        cost: 800 },
  { key: 'magnetMod',     name: 'MAGNETIC SALVAGE DRONE',    desc: 'Pulls 3D power-ups from long range & grants +25% Salvage Credits.',          cost: 500 },
  { key: 'aegisBarrier',  name: 'AEGIS REFLECTOR SHIELD',    desc: 'Auto-deflects 1 incoming enemy shot every 8s and awards +20 CR.',            cost: 900 },
  { key: 'novaShield',    name: 'SHIELD NOVA BURST',         desc: 'When shields break, unleashes a shockwave clearing nearby shots & foes.',    cost: 850 },
  { key: 'overdriveCore', name: 'COMBO OVERDRIVE CORE',      desc: 'Doubles combo timer & grants +30% fire rate at x2.5+ combo.',                cost: 650 },
  { key: 'droneSwarm',    name: 'INTERCEPTOR SWARM',         desc: 'Launches autonomous strike drones every 3.5s that seek & hit hostiles.',    cost: 1100 }
];

const UPGRADE_DEFS = [
  { key: 'weapon',      name: 'PLASMA OVERCLOCK',  desc: '+15% Primary Weapon Damage',             baseCost: 300, max: 5 },
  { key: 'crit',        name: 'TARGETING OPTICS',  desc: '+12% Crit Chance (2x DMG)',              baseCost: 320, max: 5 },
  { key: 'shield',      name: 'ENERGY SHIELD GEN', desc: '+25 Max Shield & faster regen',          baseCost: 280, max: 5 },
  { key: 'shieldBoost', name: 'SHIELD BOOSTER',    desc: '-15% recharge delay & +20% regen speed', baseCost: 310, max: 5 },
  { key: 'hull',        name: 'TITANIUM PLATING',  desc: '+20 Max Hull Integrity',                 baseCost: 260, max: 5 },
  { key: 'nanites',     name: 'AUTO-REPAIR NANITES',desc: 'Slowly regenerates Hull in flight',     baseCost: 360, max: 4 },
  { key: 'boost',       name: 'AFTERBURNER CORE',  desc: '+20% Boost Recharge Rate',               baseCost: 250, max: 5 },
  { key: 'missile',     name: 'SALVO RACK',        desc: '-0.5s Homing Cooldown',                  baseCost: 350, max: 5 },
  { key: 'missileCap',  name: 'MISSILE CAPACITY',  desc: '+1 Homing Missile per Salvo',            baseCost: 420, max: 4 },
  { key: 'emp',         name: 'EMP CAPACITOR',     desc: '-1.5s EMP Shockwave Cooldown',           baseCost: 380, max: 4 },
  { key: 'chrono',      name: 'CHRONO CAPACITOR',  desc: '-2.0s Chrono [T] CD & +0.6s duration',   baseCost: 350, max: 4 },
  { key: 'vampire',     name: 'SYPHON CORE',       desc: '+3 Shield & +2 Hull per hostile kill',   baseCost: 380, max: 4 },
  { key: 'overcharge',  name: 'HYPER REACTOR',     desc: '+25% Hyper-Beam charge rate',            baseCost: 340, max: 4 },
  { key: 'roll',        name: 'PHASE CAPACITOR',   desc: '-0.35s Barrel Roll Cooldown',            baseCost: 280, max: 5 },
  { key: 'salvage',     name: 'SALVAGE SCAVENGER', desc: '+15% Salvage Credits per sortie',        baseCost: 290, max: 5 }
];

const LIVERIES = [
  { id: 'titanium', name: 'TITANIUM',  dot: '#a8b5c4', tint: [1.0, 1.0, 1.0],   cost: 0 },
  { id: 'crimson',  name: 'CRIMSON',   dot: '#ff4b4b', tint: [1.0, 0.52, 0.48], cost: 450 },
  { id: 'cryo',     name: 'CRYO',      dot: '#22d3ee', tint: [0.55, 0.95, 1.0], cost: 600 },
  { id: 'obsidian', name: 'OBSIDIAN',  dot: '#38bdf8', tint: [0.32, 0.42, 0.58],cost: 750 },
  { id: 'solar',    name: 'SOLAR',     dot: '#ffae2b', tint: [1.0, 0.84, 0.42], cost: 900 },
  { id: 'apex',     name: 'APEX GOLD', dot: '#fde047', tint: [1.0, 0.92, 0.25], cost: 1200 }
];

const DIFFICULTIES = {
  pilot:   { label: 'PILOT',   enemyHp: 1.0,  enemySpd: 1.0,  rewardMult: 1.0 },
  ace:     { label: 'ACE',     enemyHp: 1.32, enemySpd: 1.15, rewardMult: 1.35 },
  veteran: { label: 'VETERAN', enemyHp: 1.68, enemySpd: 1.28, rewardMult: 1.75 }
};

const DAILY_MODS = [
  { name: 'RAIL-LANCE ONLY', desc: 'Piercing beams only · 2x Salvage!', wpn: 'rail', mult: 2.0 },
  { name: 'HYPER SALVAGE',   desc: 'Double credit drops · Faster foes', mult: 2.2 },
  { name: 'GLASS CANNON',    desc: 'High damage, lighter hull · 2x CR', dmgMult: 1.6, hullMult: 0.7, mult: 2.0 },
  { name: 'BOSS GAUNTLET',   desc: 'Rapid boss escalation · 2.5x CR',   bossFast: true, mult: 2.5 }
];

const RANKS = [
  { xp: 0,     name: 'CADET' },
  { xp: 600,   name: 'ENSIGN' },
  { xp: 1500,  name: 'LIEUTENANT' },
  { xp: 2800,  name: 'CAPTAIN' },
  { xp: 4500,  name: 'COMMANDER' },
  { xp: 6800,  name: 'WING LEADER' },
  { xp: 10000, name: 'APEX ACE' }
];

const CHARACTERS = {
  vera: {
    name: 'COMMAND // VERA', fullName: 'Commander Vera Vance', role: 'FLEET OPS LEAD', kind: 'command',
    bio: 'Commands the surviving Helios defense fleet. Cool under fire and relentless in reclaiming the Dyson Relay.',
    svg: '<svg viewBox="0 0 40 40" width="100%" height="100%"><rect width="40" height="40" fill="#141922"/><polygon points="20,6 32,20 20,34 8,20" fill="#ff8c1a" opacity="0.22"/><circle cx="20" cy="16" r="6" fill="#ff8c1a"/><path d="M10,34 C10,26 30,26 30,34" fill="#eef2f6"/><rect x="13" y="13" width="14" height="4" rx="1" fill="#070a0f"/></svg>'
  },
  helios: {
    name: 'AI // HELIOS-9', fullName: 'HELIOS-9', role: 'TACTICAL STATION AI', kind: 'ai',
    bio: 'Fractured neural core salvaged from Sector 01. Predicts hostile vectors and routes warp gates in real time.',
    svg: '<svg viewBox="0 0 40 40" width="100%" height="100%"><rect width="40" height="40" fill="#0c1824"/><circle cx="20" cy="20" r="13" fill="none" stroke="#22d3ee" stroke-width="2"/><polygon points="20,9 29,20 20,31 11,20" fill="#22d3ee" opacity="0.3"/><circle cx="20" cy="20" r="4" fill="#22d3ee"/></svg>'
  },
  wraith: {
    name: 'WING // WRAITH', fullName: 'Lt. Kael "Wraith" Torres', role: 'RECON WINGMAN', kind: 'wing',
    bio: 'Daredevil interceptor ace who survived the first Sovereign purge. Flies beside you when Wingman Escort is equipped!',
    svg: '<svg viewBox="0 0 40 40" width="100%" height="100%"><rect width="40" height="40" fill="#0d1e19"/><polygon points="20,5 34,30 20,24 6,30" fill="#34d399" opacity="0.85"/><polygon points="20,11 26,23 20,20 14,23" fill="#070a0f"/></svg>'
  },
  soren: {
    name: 'ENG // SOREN', fullName: 'Dr. Soren Lindqvist', role: 'CHIEF ENGINEER', kind: 'ai',
    bio: 'Architect of the Auto-Aim Gimbal, Auto-Homing Missile Pod, EMP Shockwave, Chrono Field, and Hyper-Beam Reactor.',
    svg: '<svg viewBox="0 0 40 40" width="100%" height="100%"><rect width="40" height="40" fill="#141821"/><rect x="10" y="10" width="20" height="20" rx="4" fill="none" stroke="#a7b7cc" stroke-width="2"/><circle cx="20" cy="20" r="5" fill="#ff8c1a"/><line x1="20" y1="6" x2="20" y2="34" stroke="#22d3ee" stroke-width="1.5" opacity="0.6"/></svg>'
  },
  vex: {
    name: 'HOSTILE // VEX', fullName: 'Admiral Vex', role: 'ROGUE FLEET COMMANDER', kind: 'hostile',
    bio: 'Defecting officer who sold the outer relay codes to Sovereign in exchange for total orbital supremacy.',
    svg: '<svg viewBox="0 0 40 40" width="100%" height="100%"><rect width="40" height="40" fill="#210e12"/><polygon points="8,10 32,10 20,33" fill="#ff3b30" opacity="0.8"/><rect x="12" y="15" width="16" height="4" fill="#070a0f"/></svg>'
  },
  sovereign: {
    name: 'HOSTILE // SOVEREIGN', fullName: 'Aether Sovereign', role: 'SENTIENT DREADNOUGHT AI', kind: 'hostile',
    bio: 'Born inside the Singularity Spire. Believes humanity is an orbital anomaly that must be purged.',
    svg: '<svg viewBox="0 0 40 40" width="100%" height="100%"><rect width="40" height="40" fill="#1f0a0f"/><polygon points="20,4 35,14 35,26 20,36 5,26 5,14" fill="none" stroke="#ff3b30" stroke-width="2.5"/><circle cx="20" cy="20" r="6" fill="#ff3b30"/><circle cx="20" cy="20" r="2.5" fill="#ff8c1a"/></svg>'
  }
};

const MEDALS = [
  { id: 'first_blood',   name: 'FIRST BLOOD',      desc: 'Destroy 1 hostile craft',          reward: 150 },
  { id: 'ace_pilot',     name: 'ACE INTERCEPTOR',  desc: 'Destroy 25 total hostiles',        reward: 400 },
  { id: 'ring_master',   name: 'WARP RUNNER',      desc: 'Thread 3 energy rings in 1 sortie',reward: 300 },
  { id: 'emp_specialist',name: 'SIGNAL BREAKER',   desc: 'Trigger EMP Shockwave in combat',  reward: 250 },
  { id: 'chrono_master', name: 'TIME BENDER',      desc: 'Activate Chrono Field [T] in combat',reward: 250 },
  { id: 'hyper_user',    name: 'NOVA CONDUIT',     desc: 'Fire the Hyper-Beam Overcharge',   reward: 350 },
  { id: 'boss_slayer',   name: 'FLAGSHIP BREAKER', desc: 'Defeat any Sector Boss',           reward: 500 },
  { id: 'combo_king',    name: 'UNSTOPPABLE',      desc: 'Reach a x4.0 combo multiplier',    reward: 450 },
  { id: 'hero_helios',   name: 'HELIOS SAVIOR',    desc: 'Beat Sector 08 — Aether Sovereign',reward: 1500 },
  { id: 'omega_victor',  name: 'OMEGA SLAYER',     desc: 'Beat Sector 12 — Aether Omega',    reward: 2500 },
  { id: 'squad_pact',    name: 'SQUADRON PACT',    desc: 'Deploy into a live Co-Op Raid',    reward: 300 },
  { id: 'tether_master', name: 'TETHER MASTER',    desc: 'Fire Squad Link Beam [U]',         reward: 400 },
  { id: 'dual_slayer',   name: 'TWIN BREAKER',     desc: 'Defeat a Double Boss Raid pair',   reward: 1200 }
];

const SECTORS = [
  {
    name: '01 // TUNGSTEN', objective: 'OBJ: CLEAR PERIMETER & AEGIS PYLON',
    char: 'vera', text: 'Pilot, Admiral Vex handed the Dyson Relay to Aether Sovereign. Punch through Tungsten Corridor!',
    bossType: 'turret', bossName: 'AEGIS COMMAND PYLON // RELAY LOCK', bossHp: 320, bossChar: 'wraith',
    bossLine: 'Command Pylon dead ahead! Watch its plasma sweeps and hammer the center core!',
    duration: 22, hazards: [], challenge: { kind: 'kills', goal: 6, label: 'DESTROY 6 HOSTILES', reward: 220 },
    fogColor: [0.028, 0.042, 0.064], keyColor: [1.0, 0.88, 0.72], rimColor: [0.16, 0.82, 0.96], starColor: [0.88, 0.94, 1.0], planetTint: [0.75, 0.85, 1.0]
  },
  {
    name: '02 // CRYO ECLIPSE', objective: 'OBJ: DODGE LASERS & CRYO CARRIER',
    char: 'helios', text: 'Automated cryo-laser barriers online. Press [X] for EMP Shockwave or [T] for Chrono Field!',
    bossType: 'carrier', bossName: 'CRYO DRONE CARRIER // BAY OPEN', bossHp: 440, bossChar: 'vera',
    bossLine: 'Carrier is launching Vanguard drones—use Homing Missiles [E] or Auto-Homing Pod!',
    duration: 24, hazards: ['laser'], challenge: { kind: 'rings', goal: 2, label: 'PASS 2 WARP RINGS', reward: 260 },
    fogColor: [0.020, 0.052, 0.088], keyColor: [0.76, 0.92, 1.0], rimColor: [0.12, 0.94, 0.88], starColor: [0.72, 0.95, 1.0], planetTint: [0.35, 0.88, 1.0]
  },
  {
    name: '03 // DEBRIS BELT 09', objective: 'OBJ: SHATTER ASTEROIDS & ASSAULT CARRIER',
    char: 'soren', text: 'Dr. Soren here! Grab floating 3D power-ups and check the AUTO TOOLS tab for Auto-Aim!',
    bossType: 'carrier', bossName: 'ASSAULT CARRIER // HEAVY ESCORT', bossHp: 540, bossChar: 'wraith',
    bossLine: 'Heavy carrier closing in through the wreckage. Watch your six!',
    duration: 26, hazards: ['asteroid'], challenge: { kind: 'asteroids', goal: 3, label: 'SHATTER 3 ASTEROIDS', reward: 300 },
    fogColor: [0.036, 0.040, 0.048], keyColor: [0.95, 0.88, 0.78], rimColor: [1.0, 0.62, 0.20], starColor: [0.96, 0.92, 0.86], planetTint: [0.85, 0.68, 0.45]
  },
  {
    name: '04 // IRON CANYON', objective: 'OBJ: DEFLECT SHOTS & IRONCLAD GATE',
    char: 'wraith', text: 'Tight lane ahead! Choose your tactical doctrine before breaching the Ironclad Gate!',
    bossType: 'turret', bossName: 'IRONCLAD GATEKEEPER // HEAVY RELAY', bossHp: 620, bossChar: 'vex',
    bossLine: 'You made it past the belt, little pilot. Let us see how long you survive my bastion.',
    duration: 25, hazards: ['laser', 'asteroid'], challenge: { kind: 'deflect', goal: 2, label: 'DEFLECT 2 SHOTS [Q]', reward: 320 },
    choices: [
      { id: 'overclock', label: 'OVERCLOCK WEAPONS', desc: '+30% weapon damage this sector' },
      { id: 'fortify',   label: 'REINFORCE SHIELDS', desc: 'Full shield + hull boost & +150 CR' }
    ],
    fogColor: [0.042, 0.038, 0.032], keyColor: [1.0, 0.82, 0.60], rimColor: [0.95, 0.52, 0.22], starColor: [1.0, 0.94, 0.84], planetTint: [0.92, 0.62, 0.32]
  },
  {
    name: '05 // SOLAR FLARE', objective: 'OBJ: DISABLE VALKYRIE HEAVY CRUISER',
    char: 'vera', text: 'Solar radiation spiking! Valkyrie Heavy Cruiser is defending the inner ring. Break its reactor!',
    bossType: 'cruiser', bossName: 'VALKYRIE HEAVY CRUISER // REACTOR EXPOSED', bossHp: 740, bossChar: 'sovereign',
    bossLine: 'Your primitive thrusters amuse me. Burning you from the Helios corridor now.',
    duration: 24, hazards: ['laser', 'asteroid'], challenge: { kind: 'kills', goal: 8, label: 'DESTROY 8 HOSTILES', reward: 360 },
    fogColor: [0.068, 0.028, 0.024], keyColor: [1.0, 0.72, 0.44], rimColor: [1.0, 0.36, 0.18], starColor: [1.0, 0.86, 0.72], planetTint: [1.0, 0.42, 0.16]
  },
  {
    name: '06 // NEBULA FOUNDRY', objective: 'OBJ: BREACH CRYO DREADNOUGHT FOUNDRY',
    char: 'soren', text: 'This is where Sovereign manufactures drones. Cut right through their shipyard lanes!',
    bossType: 'cruiser', bossName: 'CRYO DREADNOUGHT // FOUNDRY CORE', bossHp: 880, bossChar: 'helios',
    bossLine: 'Warning: dreadnought armor amplified. Fire your Hyper-Beam [B] when charged!',
    duration: 24, hazards: ['laser'], challenge: { kind: 'combo', goal: 3, label: 'REACH x3.0 COMBO', reward: 420 },
    fogColor: [0.018, 0.044, 0.068], keyColor: [0.74, 0.90, 1.0], rimColor: [0.22, 0.78, 0.98], starColor: [0.78, 0.94, 1.0], planetTint: [0.28, 0.72, 1.0]
  },
  {
    name: '07 // SINGULARITY SPIRE', objective: 'OBJ: CONFRONT ADMIRAL VEX',
    char: 'vex', text: 'Only one pilot ever pushed this far. Pick your approach before facing my Flagship!',
    bossType: 'cruiser', bossName: 'ADMIRAL VEX // VANGUARD FLAGSHIP', bossHp: 1020, bossChar: 'wraith',
    bossLine: 'Take Vex down! Once his flagship breaks, Sovereign is completely exposed!',
    duration: 22, hazards: ['laser', 'asteroid'], challenge: { kind: 'kills', goal: 10, label: 'DESTROY 10 HOSTILES', reward: 450 },
    choices: [
      { id: 'ambush', label: 'AMBUSH VEX', desc: 'Start with 100% Hyper-Beam charge!' },
      { id: 'convoy', label: 'SAVE CONVOY', desc: '+400 bonus Salvage Credits now!' }
    ],
    fogColor: [0.048, 0.022, 0.036], keyColor: [1.0, 0.76, 0.60], rimColor: [1.0, 0.28, 0.26], starColor: [1.0, 0.90, 0.86], planetTint: [0.95, 0.30, 0.35]
  },
  {
    name: '08 // HELIOS CORE', objective: 'OBJ: DESTROY AETHER SOVEREIGN AI',
    char: 'vera', text: 'Destroy the Aether Sovereign dreadnought and breach into the Outer Void Rift!',
    bossType: 'sovereign', bossName: 'AETHER SOVEREIGN // CORE DREADNOUGHT', bossHp: 1320, bossChar: 'sovereign',
    bossLine: 'TOTAL ORBITAL PURGE INITIATED. END OF TRANSMISSION.',
    duration: 18, hazards: ['laser', 'asteroid'], challenge: { kind: 'emp', goal: 2, label: 'TRIGGER 2 EMP BLASTS', reward: 600 },
    fogColor: [0.056, 0.018, 0.028], keyColor: [1.0, 0.82, 0.56], rimColor: [1.0, 0.20, 0.22], starColor: [1.0, 0.92, 0.84], planetTint: [1.0, 0.22, 0.18]
  },
  {
    name: '09 // VOID RIFT', objective: 'OBJ: HUNT THE VOID LEVIATHAN',
    char: 'wraith', text: 'Sovereign tore open a subspace rift! A Void Leviathan is stalking the outer perimeter!',
    bossType: 'leviathan', bossName: 'VOID LEVIATHAN // RIFT STALKER', bossHp: 1480, bossChar: 'wraith',
    bossLine: 'Watch those twin violet wings—trigger Chrono Field [T] to slow its 5-way void volleys!',
    duration: 24, hazards: ['laser', 'asteroid'], challenge: { kind: 'chrono', goal: 1, label: 'TRIGGER CHRONO [T]', reward: 680 },
    fogColor: [0.040, 0.018, 0.068], keyColor: [0.85, 0.72, 1.0], rimColor: [0.72, 0.30, 1.0], starColor: [0.92, 0.84, 1.0], planetTint: [0.65, 0.28, 0.95]
  },
  {
    name: '10 // TITANIUM GRAVEYARD', objective: 'OBJ: CLEAR SALVAGE HULK & CARRIER',
    char: 'soren', text: 'Abandoned dreadnought hulls ahead! Shatter asteroids and take down the Omega Carrier!',
    bossType: 'carrier', bossName: 'OMEGA CARRIER // SALVAGE HULK', bossHp: 1650, bossChar: 'soren',
    bossLine: 'Use Plasma Vortex [6] or Arc Coil [5] to sweep its escort drones!',
    duration: 24, hazards: ['asteroid', 'laser'], challenge: { kind: 'asteroids', goal: 4, label: 'SHATTER 4 ASTEROIDS', reward: 700 },
    fogColor: [0.030, 0.036, 0.046], keyColor: [0.96, 0.88, 0.76], rimColor: [0.22, 0.86, 0.96], starColor: [0.90, 0.94, 1.0], planetTint: [0.55, 0.65, 0.82]
  },
  {
    name: '11 // QUANTUM CITADEL', objective: 'OBJ: SHATTER THE CHRONO NEXUS',
    char: 'helios', text: 'The Quantum Citadel warps incoming fire. Choose your tactical doctrine before engaging the Nexus!',
    bossType: 'nexus', bossName: 'CHRONO NEXUS // CITADEL CORE', bossHp: 1850, bossChar: 'helios',
    bossLine: 'Rotating crystalline core detected—aim center-mass and unleash Hyper-Beam [B]!',
    duration: 22, hazards: ['laser', 'asteroid'], challenge: { kind: 'rings', goal: 3, label: 'PASS 3 WARP RINGS', reward: 780 },
    choices: [
      { id: 'overclock', label: 'CHRONO OVERCLOCK', desc: '+30% weapon damage this sector' },
      { id: 'fortify',   label: 'QUANTUM ARMOR',    desc: 'Full shield + hull boost & +150 CR' }
    ],
    fogColor: [0.014, 0.048, 0.072], keyColor: [0.76, 0.96, 1.0], rimColor: [0.18, 0.95, 0.86], starColor: [0.80, 0.98, 1.0], planetTint: [0.22, 0.88, 0.94]
  },
  {
    name: '12 // OMEGA SINGULARITY', objective: 'OBJ: ANNIHILATE AETHER OMEGA',
    char: 'vera', text: 'This is the true heart of the Sovereign network. End Aether Omega once and for all, Pilot!',
    bossType: 'sovereign', bossName: 'AETHER OMEGA // APEX OVERMIND', bossHp: 2250, bossChar: 'sovereign',
    bossLine: 'OMEGA PROTOCOL ENGAGED. YOU CANNOT ESCAPE THE SINGULARITY.',
    duration: 20, hazards: ['laser', 'asteroid'], challenge: { kind: 'kills', goal: 14, label: 'DESTROY 14 HOSTILES', reward: 1000 },
    fogColor: [0.064, 0.014, 0.038], keyColor: [1.0, 0.78, 0.54], rimColor: [1.0, 0.24, 0.36], starColor: [1.0, 0.88, 0.88], planetTint: [1.0, 0.18, 0.28]
  }
];

const SAVE_KEY = 'aether_drift_profile_v5';
const ACTIVE_PILOT_KEY = 'aether_drift_active_pilot_v1';
const PILOT_LIST_KEY = 'aether_drift_pilots_v1';

class AetherDriftGame {
  constructor() {
    this.shell = document.getElementById('game-shell');
    this.glCanvas = document.getElementById('gl-canvas');
    this.hudCanvas = document.getElementById('hud-canvas');
    this.hudCtx = this.hudCanvas.getContext('2d');

    this.engine = new Engine3D(this.glCanvas);
    this.audio = new SoundSynth();
    this.tracks = new TrackPlayer();
    this.tracks.playScene('landing');

    this.pilots = this._loadPilotList();
    this.activePilotId = this._loadActivePilotId();
    this.profile = this._loadProfile();
    let intelStorage = null; try { intelStorage = window.localStorage; } catch (_) {}
    this.intel = new PlayerIntel({ storage: intelStorage, pilotId: this.activePilotId });
    this.state = 'hangar';
    this.selectedShip = 'kestrel';
    this.activeWeapon = 'twin';
    this.gameMode = 'campaign';
    this.difficulty = 'pilot';
    this.startSector = 0;
    this.cameraMode = 'chase';
    this.sectorChoice = null;
    this.isTouchDevice = ('ontouchstart' in window)
      || navigator.maxTouchPoints > 0
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      || Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    this.dailyMod = DAILY_MODS[new Date().getDate() % DAILY_MODS.length];
    this.autoQuality = new AutoQuality();
    this.engine.setQuality(this.profile.settings?.gfx || 'high');

    this.keys = {};
    this.mouse = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5, down: false };
    this.touchState = { active: false, padTouchId: null, startX: 0, startY: 0, dx: 0, dy: 0, firing: false, fireIds: new Set(), boosting: false, boostIds: new Set() };

    this.player = this._createPlayer();
    this.enemies = []; this.bullets = []; this.enemyBullets = [];
    this.missiles = []; this.gates = []; this.hazards = [];
    this.pickups = []; this.shards = []; this.shockwaves = []; this.popups = [];
    this.ribs = Array.from({ length: 14 }, (_, i) => ({ z: -i * 28, rot: i * 0.18 }));
    this.wingmanTimer = 0;
    this.aegisTimer = 0;
    this.droneTimer = 0;
    this.chronoTime = 0;
    this.selectedRaidId = COOP_MISSIONS[0].id;
    this.bossEntity2 = null;
    this.teamDomeTime = 0;
    this.teamOverdriveTime = 0;
    this.linkBeamTime = 0;
    this.linkCd = 0; this.domeCd = 0; this.pulseCd = 0;
    this.downedTime = 0; this.aiReviveUsed = false;
    this.bossSyncTimer = 0; this.appliedBossSeq = 0;
    this.lastLocalBossHitAt = 0; this.lastPeerBossHitAt = 0;
    this.aiMate = { x: 7.5, y: 1.0, z: 0, roll: 0, fireCd: 0 };
    this.coop = new CoopClient({
      callsign: this._getActivePilot()?.callsign || 'VANGUARD',
      onEvent: (ev) => this._handleCoopEvent(ev),
      onRooms: (rooms) => this._renderCoopRooms(rooms),
      onStatus: (text) => this._syncCoopStatusUI(text),
      onBossState: (bs) => this._handleRemoteBossState(bs)
    });
    this.tutorialStep = -1;
    this.tutorialTimer = 0;
    this.sectorElapsed = 0;
    this._confirmCb = null;

    this.score = 0; this.runCredits = 0; this.runXp = 0; this.kills = 0;
    this.runRings = 0; this.runAsteroids = 0; this.runEmps = 0; this.runChallengesDone = 0;
    this.sectorKills = 0; this.sectorRings = 0; this.sectorAsteroids = 0; this.sectorEmps = 0;
    this.sectorChronos = 0; this.sectorDeflects = 0; this.sectorCrits = 0; this.sectorLinks = 0; this.sectorSyncs = 0;
    this.challengeDone = false;
    this.combo = 1.0; this.maxCombo = 1.0; this.comboTimer = 0;
    this.sectorIndex = 0; this.sectorProgress = 0;
    this.bossActive = false; this.bossEntity = null;
    this.warpFlash = 0; this.empFlash = 0; this.hyperTime = 0; this.rapidTime = 0;
    this.hitStop = 0; this.commsTimer = 0; this.toastTimer = 0;
    this.starZ = 0; this.spawnTimer = 0; this.gateTimer = 0; this.hazardTimer = 0;
    this.hitFlash = 0; this.damageFlash = 0; this.screenShake = 0;
    this.lockedTarget = null; this.lastLockedId = null; this.nextId = 1;
    this.fps = 60; this.fpsAccum = 0; this.fpsFrames = 0; this.time = 0;

    this._bindUI();
    this._bindInputs();
    this.intelUI = createIntelUI(this.intel, this, { ships: SHIP_SPECS, weapons: WEAPONS, sectors: SECTORS, bosses: BOSS_DOSSIERS, sectorBossIds: SECTOR_BOSS_DOSSIER_IDS, raids: COOP_MISSIONS });
    this._registerPWA();
    this._populateSectorSelect();
    this._renderModules();
    this._renderLiveries();
    this._renderUpgrades();
    this._renderBossDossiers();
    this._renderCrew();
    this._renderMedals();
    this._renderLeaderboard();
    this._renderRaidList();
    this._syncRankHeader();
    this._syncOptionLabels();
    this._syncEclipseCard();

    if (!this.profile.seenIntro) this._openIntro();

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _pilotSaveKey(id = this.activePilotId) {
    return !id || id === 'pilot_1' ? SAVE_KEY : `${SAVE_KEY}__${id}`;
  }

  _loadPilotList() {
    try {
      const list = JSON.parse(localStorage.getItem(PILOT_LIST_KEY) || 'null');
      if (Array.isArray(list) && list.length > 0) return list;
    } catch (_) {}
    const def = [{ id: 'pilot_1', callsign: 'VANGUARD', lastSeen: Date.now() }];
    try { localStorage.setItem(PILOT_LIST_KEY, JSON.stringify(def)); } catch (_) {}
    return def;
  }

  _savePilotList() {
    try { localStorage.setItem(PILOT_LIST_KEY, JSON.stringify(this.pilots)); } catch (_) {}
  }

  _loadActivePilotId() {
    try {
      const id = localStorage.getItem(ACTIVE_PILOT_KEY);
      if (id && this.pilots.some((p) => p.id === id)) return id;
    } catch (_) {}
    const fallback = this.pilots[0]?.id || 'pilot_1';
    try { localStorage.setItem(ACTIVE_PILOT_KEY, fallback); } catch (_) {}
    return fallback;
  }

  _getActivePilot() {
    return this.pilots.find((p) => p.id === this.activePilotId) || this.pilots[0];
  }

  _defaultProfile(prevCr = 650, prevXp = 0) {
    return {
      credits: prevCr, xp: prevXp, totalKills: 0, seenIntro: false,
      eclipseUnlocked: false,
      livery: 'titanium', ownedLiveries: ['titanium'], medals: [],
      modules: {
        autoAim:       { owned: false, active: true },
        autoMissile:   { owned: false, active: true },
        wingman:       { owned: false, active: true },
        magnetMod:     { owned: false, active: true },
        aegisBarrier:  { owned: false, active: true },
        novaShield:    { owned: false, active: true },
        overdriveCore: { owned: false, active: true },
        droneSwarm:    { owned: false, active: true }
      },
      settings: { autoFire: false, gfx: 'high', haptics: true, sens: 1.0 },
      upgrades: { weapon: 0, crit: 0, shield: 0, shieldBoost: 0, hull: 0, nanites: 0, boost: 0, missile: 0, missileCap: 0, emp: 0, chrono: 0, vampire: 0, overcharge: 0, roll: 0, salvage: 0 },
      scores: []
    };
  }

  _loadProfile(pilotId = this.activePilotId) {
    const key = this._pilotSaveKey(pilotId);
    try {
      const p = JSON.parse(localStorage.getItem(key) || 'null');
      if (p && p.upgrades && p.modules) return p;
    } catch (_) {}
    // Migrate credits/xp from v3 only for the default first pilot
    let prevCr = 650, prevXp = 0;
    if (pilotId === 'pilot_1') {
      try {
        const v3 = JSON.parse(localStorage.getItem('aether_drift_profile_v3') || 'null');
        if (v3) { prevCr = Math.max(650, v3.credits || 0); prevXp = v3.xp || 0; }
      } catch (_) {}
    }
    return this._defaultProfile(prevCr, prevXp);
  }

  _saveProfile() {
    try { localStorage.setItem(this._pilotSaveKey(), JSON.stringify(this.profile)); } catch (_) {}
    const cur = this._getActivePilot();
    if (cur) { cur.lastSeen = Date.now(); this._savePilotList(); }
  }

  _cloudSessionKey(id = this.activePilotId) {
    return `${CLOUD_SESSION_PREFIX}${id || 'pilot_1'}`;
  }

  _loadCloudSession(id = this.activePilotId) {
    try {
      const s = JSON.parse(localStorage.getItem(this._cloudSessionKey(id)) || 'null');
      return s && s.token ? s : null;
    } catch (_) {
      return null;
    }
  }

  _saveCloudSession(session, id = this.activePilotId) {
    try {
      if (session) localStorage.setItem(this._cloudSessionKey(id), JSON.stringify(session));
      else localStorage.removeItem(this._cloudSessionKey(id));
    } catch (_) {}
  }

  _syncCloudUI(msg = '') {
    const sess = this._loadCloudSession();
    const badge = document.getElementById('cloud-status-badge');
    const syncBtn = document.getElementById('btn-cloud-sync');
    const outBtn = document.getElementById('btn-cloud-logout');
    const msgEl = document.getElementById('cloud-msg');
    if (badge) {
      badge.textContent = sess ? `LINKED · v${sess.version || 1}` : 'LOCAL ONLY';
      badge.className = sess ? 'chip accent-emerald' : 'chip';
    }
    if (syncBtn) syncBtn.classList.toggle('hidden', !sess);
    if (outBtn) outBtn.classList.toggle('hidden', !sess);
    if (msgEl && msg !== undefined) msgEl.textContent = msg;
  }

  async _cloudAuth(action) {
    const pin = (document.getElementById('cloud-pin-input')?.value || '').trim();
    const callsign = this._getActivePilot()?.callsign || 'VANGUARD';
    if (pin.length < 4) { this._syncCloudUI('PIN must be 4+ characters.'); return; }
    this._syncCloudUI(action === 'register' ? 'Registering...' : 'Signing in...');
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, callsign, pin, profile: action === 'register' ? this.profile : undefined })
      });
      const data = await res.json();
      if (data?.mode === 'local') {
        this._syncCloudUI('Cloud DB not configured yet — saved locally.');
        return;
      }
      if (!res.ok || !data?.token) {
        this._syncCloudUI(data?.error || 'Cloud sign-in failed.');
        return;
      }
      this._saveCloudSession({ callsign: data.callsign, token: data.token, version: data.version || 1 });
      if (action === 'login' && data.profile && typeof data.profile === 'object' && Object.keys(data.profile).length) {
        this.profile = { ...this._defaultProfile(650, 0), ...data.profile };
        this._saveProfile();
        this._refreshHangarAfterPilotChange();
      }
      const pinEl = document.getElementById('cloud-pin-input');
      if (pinEl) pinEl.value = '';
      this._syncCloudUI(action === 'register' ? `Registered ${data.callsign} in Neon.` : `Loaded ${data.callsign} (v${data.version || 1}).`);
    } catch (_) {
      this._syncCloudUI('Offline — local save active.');
    }
  }

  async _cloudSyncNow() {
    const sess = this._loadCloudSession();
    if (!sess) return;
    this._syncCloudUI('Syncing...');
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.token}` },
        body: JSON.stringify({
          action: 'save',
          callsign: sess.callsign,
          expectedVersion: sess.version || 1,
          profile: this.profile
        })
      });
      const data = await res.json();
      if (data?.mode === 'local') { this._syncCloudUI('Cloud DB unconfigured — local save kept.'); return; }
      if (res.status === 409) {
        this._syncCloudUI('Cloud version conflict — sign in again to pull latest.');
        return;
      }
      if (res.status === 401) {
        this._saveCloudSession(null);
        this._syncCloudUI('Session expired — please sign in again.');
        return;
      }
      if (!res.ok) { this._syncCloudUI(data?.error || 'Sync failed.'); return; }
      this._saveCloudSession({ ...sess, version: data.version || (sess.version + 1) });
      this._syncCloudUI(`Synced cloud save (v${data.version}).`);
    } catch (_) {
      this._syncCloudUI('Offline — local save kept.');
    }
  }

  async _cloudLogout() {
    const sess = this._loadCloudSession();
    if (sess) {
      try {
        await fetch('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.token}` },
          body: JSON.stringify({ action: 'logout' })
        });
      } catch (_) {}
    }
    this._saveCloudSession(null);
    this._syncCloudUI('Signed out — local save active.');
  }

  _refreshHangarAfterPilotChange() {
    this._renderModules(); this._renderLiveries(); this._renderUpgrades();
    this._renderBossDossiers(); this._renderMedals(); this._renderLeaderboard();
    this._syncRankHeader(); this._syncEclipseCard(); this._syncQuickLaunch();
    this._syncSectorBest(); this._syncOptionLabels();
  }

  _openPilotModal() {
    this._renderPilotList();
    this._syncCloudUI('');
    const modal = document.getElementById('pilot-screen');
    if (modal) modal.classList.remove('hidden');
    const inp = document.getElementById('pilot-new-input');
    if (inp) inp.value = '';
  }

  _closePilotModal() {
    const modal = document.getElementById('pilot-screen');
    if (modal) modal.classList.add('hidden');
  }

  _readPilotSummary(id) {
    try {
      const p = id === this.activePilotId ? this.profile : JSON.parse(localStorage.getItem(this._pilotSaveKey(id)) || 'null');
      if (!p) return { xp: 0, cr: 650, stars: 0 };
      const stars = Object.values(p.sectorStats || {}).reduce((sum, s) => sum + (s?.stars || 0), 0);
      return { xp: Math.floor(p.xp || 0), cr: Math.floor(p.credits || 0), stars };
    } catch (_) {
      return { xp: 0, cr: 650, stars: 0 };
    }
  }

  _renderPilotList() {
    const listEl = document.getElementById('pilot-list');
    if (!listEl) return;
    listEl.innerHTML = this.pilots.map((p) => {
      const isActive = p.id === this.activePilotId;
      const sum = this._readPilotSummary(p.id);
      const safeName = String(p.callsign || 'PILOT').replace(/[<>&"]/g, '');
      const actions = isActive
        ? `<span class="pilot-active-tag">ACTIVE</span>`
        : `<button class="upgrade-btn" data-pilot-switch="${p.id}" type="button">SWITCH</button>${this.pilots.length > 1 ? `<button class="pilot-del-btn" data-pilot-del="${p.id}" type="button" aria-label="Delete ${safeName}">DEL</button>` : ''}`;
      return `
        <div class="pilot-row ${isActive ? 'active' : ''}">
          <div class="pilot-meta">
            <span class="pilot-name">${safeName}</span>
            <span class="pilot-sub">${sum.cr.toLocaleString()} CR · ${sum.xp.toLocaleString()} XP · ${sum.stars}/36 ★</span>
          </div>
          <div class="pilot-row-actions">${actions}</div>
        </div>
      `;
    }).join('');
    listEl.querySelectorAll('[data-pilot-switch]').forEach((btn) => {
      btn.addEventListener('click', () => this._switchPilot(btn.dataset.pilotSwitch));
    });
    listEl.querySelectorAll('[data-pilot-del]').forEach((btn) => {
      btn.addEventListener('click', () => this._deletePilot(btn.dataset.pilotDel));
    });
  }

  _switchPilot(id) {
    if (!id || !this.pilots.some((p) => p.id === id)) return;
    this._saveProfile();
    this.activePilotId = id;
    try { localStorage.setItem(ACTIVE_PILOT_KEY, id); } catch (_) {}
    this.profile = this._loadProfile(id);
    this.intel.load(id); this.intelUI.applySettings();
    this._renderModules();
    this._renderLiveries();
    this._renderUpgrades();
    this._renderCrew();
    this._renderBossDossiers();
    this._renderMedals();
    this._renderLeaderboard();
    this._syncRankHeader();
    this._syncOptionLabels();
    this._syncEclipseCard();
    this._syncQuickLaunch();
    this._syncSectorBest();
    this._closePilotModal();
    const cur = this._getActivePilot();
    if (this.coop) this.coop.setCallsign(cur?.callsign || 'VANGUARD');
    this._showToast(`PILOT: ${cur?.callsign || 'PILOT'}`, 'PROFILE LOADED');
  }

  _createPilot(rawName) {
    const clean = String(rawName || '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, 14);
    if (!clean) return;
    this._saveProfile();
    const id = 'p_' + Date.now().toString(36) + Math.floor(Math.random() * 999).toString(36);
    this.pilots.push({ id, callsign: clean, lastSeen: Date.now() });
    this._savePilotList();
    try { localStorage.setItem(this._pilotSaveKey(id), JSON.stringify(this._defaultProfile(650, 0))); } catch (_) {}
    this._switchPilot(id);
  }

  _deletePilot(id) {
    if (this.pilots.length <= 1 || id === this.activePilotId) return;
    const target = this.pilots.find((p) => p.id === id);
    this._confirmPurchase(
      `DELETE PILOT ${target?.callsign || ''}?`,
      'This removes the local save for this callsign from this device. Active pilot is unaffected.',
      () => {
        this.pilots = this.pilots.filter((p) => p.id !== id);
        this._savePilotList();
        try { localStorage.removeItem(this._pilotSaveKey(id)); this.intel.deletePilot(id); } catch (_) {}
        this._renderPilotList();
      }
    );
  }

  _haptic(ms = 25) {
    if (this.profile.settings.haptics && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (_) {}
    }
  }

  _getRank() {
    let cur = RANKS[0], lv = 1;
    for (let i = 0; i < RANKS.length; i++) if (this.profile.xp >= RANKS[i].xp) { cur = RANKS[i]; lv = i + 1; }
    return { name: cur.name, lv };
  }

  _syncRankHeader() {
    const r = this._getRank();
    this.els.hangarRank.textContent = r.name;
    this.els.hangarXp.textContent = `LV ${r.lv} · ${Math.floor(this.profile.xp)} XP`;
    this.els.hangarCredits.textContent = `${Math.floor(this.profile.credits).toLocaleString()} CR`;
    const cs = document.getElementById('hangar-callsign');
    if (cs) cs.textContent = this._getActivePilot()?.callsign || 'VANGUARD';
  }

  _syncEclipseCard() {
    const unlocked = this.profile.eclipseUnlocked || this.profile.medals.length >= 6;
    const card = document.getElementById('card-eclipse');
    const tag = document.getElementById('eclipse-lock');
    if (!card || !tag) return;
    card.classList.toggle('locked', !unlocked);
    tag.textContent = unlocked ? '[UNLOCKED]' : '[2,500 CR / 6 MEDALS]';
    tag.className = unlocked ? 'accent-emerald' : 'accent-amber';
  }

  _createPlayer() {
    const spec = SHIP_SPECS[this.selectedShip];
    const dailyHull = this.gameMode === 'daily' && this.dailyMod.hullMult ? this.dailyMod.hullMult : 1;
    const maxHull = Math.round((spec.maxHull + (this.profile.upgrades.hull || 0) * 20) * dailyHull);
    const maxShield = spec.maxShield + (this.profile.upgrades.shield || 0) * 25;
    return {
      x: 0, y: 0, z: 0, vx: 0, vy: 0, roll: 0, pitch: 0, yaw: 0,
      hull: maxHull, maxHull, shield: maxShield, maxShield, shieldDelay: 0,
      boost: 100, boosting: false, hyper: 0,
      fireCd: 0, missileCd: 0, empCd: 0, chronoCd: 0, rollCd: 0, barrelRollTime: 0, invuln: 0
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
      hangarRank: document.getElementById('hangar-rank'),
      hangarXp: document.getElementById('hangar-xp'),
      sector: document.getElementById('hud-sector'),
      challenge: document.getElementById('hud-challenge'),
      objective: document.getElementById('hud-objective'),
      fps: document.getElementById('hud-fps'),
      shieldVal: document.getElementById('hud-shield-val'),
      shieldFill: document.getElementById('hud-shield-fill'),
      hullVal: document.getElementById('hud-hull-val'),
      hullFill: document.getElementById('hud-hull-fill'),
      boostVal: document.getElementById('hud-boost-val'),
      boostFill: document.getElementById('hud-boost-fill'),
      hyper: document.getElementById('hud-hyper'),
      weapon: document.getElementById('hud-weapon'),
      emp: document.getElementById('hud-emp'),
      chrono: document.getElementById('hud-chrono'),
      missiles: document.getElementById('hud-missiles'),
      roll: document.getElementById('hud-roll'),
      auto: document.getElementById('hud-auto'),
      bossBanner: document.getElementById('boss-banner'),
      bossTitle: document.getElementById('boss-title'),
      bossFill: document.getElementById('boss-hp-fill'),
      commsBox: document.getElementById('comms-box'),
      commsAvatar: document.getElementById('comms-avatar'),
      commsSender: document.getElementById('comms-sender'),
      commsRole: document.getElementById('comms-role'),
      commsText: document.getElementById('comms-text'),
      rewardToast: document.getElementById('reward-toast'),
      rewardTitle: document.getElementById('reward-title'),
      rewardSub: document.getElementById('reward-sub'),
      debriefKicker: document.getElementById('debrief-kicker'),
      debriefTitle: document.getElementById('debrief-title'),
      debriefGrade: document.getElementById('debrief-grade'),
      debriefStory: document.getElementById('debrief-story'),
      debriefScore: document.getElementById('debrief-score'),
      debriefCredits: document.getElementById('debrief-credits'),
      debriefXp: document.getElementById('debrief-xp'),
      debriefKills: document.getElementById('debrief-kills'),
      leaderboard: document.getElementById('leaderboard-list'),
      modulesPane: document.getElementById('pane-modules'),
      upgradesPane: document.getElementById('pane-upgrades'),
      crewPane: document.getElementById('pane-crew'),
      rewardsPane: document.getElementById('pane-rewards'),
      controlsPane: document.getElementById('pane-controls'),
      liveryBar: document.getElementById('livery-bar'),
      sectorSelect: document.getElementById('sector-select'),
      weaponSummary: document.getElementById('weapon-summary'),
      touchControls: document.getElementById('touch-controls'),
      touchCoopActions: document.getElementById('touch-coop-actions'),
      downedBanner: document.getElementById('downed-banner'),
      downedTimer: document.getElementById('downed-timer'),
      btnMute: document.getElementById('btn-mute'),
      btnMusic: document.getElementById('btn-music'),
      btnCam: document.getElementById('btn-cam'),
      btnOptions: document.getElementById('btn-options'),
      introScreen: document.getElementById('intro-screen'),
      missionScreen: document.getElementById('mission-screen'),
      helpScreen: document.getElementById('help-screen'),
      briefingAvatar: document.getElementById('briefing-avatar'),
      briefingKicker: document.getElementById('briefing-kicker'),
      briefingTitle: document.getElementById('briefing-title'),
      briefingStory: document.getElementById('briefing-story'),
      briefingObj: document.getElementById('briefing-obj'),
      briefingChallenge: document.getElementById('briefing-challenge'),
      briefingBoss: document.getElementById('briefing-boss'),
      briefingChoice: document.getElementById('briefing-choice'),
      optMusic: document.getElementById('opt-music'),
      optSfx: document.getElementById('opt-sfx'),
      optCam: document.getElementById('opt-cam'),
      optAutoFire: document.getElementById('opt-autofire'),
      optGfx: document.getElementById('opt-gfx'),
      optHaptics: document.getElementById('opt-haptics'),
      optSens: document.getElementById('opt-sens'),
      optSensVal: document.getElementById('opt-sens-val'),
      btnHelpHangar: document.getElementById('btn-help-hangar'),
      btnInstall: document.getElementById('btn-install'),
      pwaStatus: document.getElementById('pwa-status')
    };

    document.querySelectorAll('.ship-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.audio.unlock();
        const ship = card.dataset.ship;
        if (ship === 'eclipse' && !(this.profile.eclipseUnlocked || this.profile.medals.length >= 6)) {
          if (this.profile.credits >= 2500) {
            this._confirmPurchase('UNLOCK X-00 ECLIPSE?', 'Spend 2,500 CR to permanently unlock the Secret Apex Prototype?', () => {
              this.profile.credits -= 2500;
              this.profile.eclipseUnlocked = true;
              this._saveProfile();
              this._syncRankHeader();
              this._syncEclipseCard();
              this.audio.playReward();
              this._showToast('X-00 ECLIPSE UNLOCKED', 'APEX PROTOTYPE EQUIPPED');
              card.click();
            });
          } else {
            this.audio.playShieldHit();
          }
          return;
        }
        document.querySelectorAll('.ship-card').forEach((c) => { c.classList.remove('active'); c.setAttribute('aria-checked', 'false'); });
        card.classList.add('active'); card.setAttribute('aria-checked', 'true');
        this.selectedShip = ship;
        this.activeWeapon = SHIP_SPECS[ship].defaultWpn;
        this.els.weaponSummary.textContent = `WPN: ${WEAPONS[this.activeWeapon].name}`;
        this.audio.playLockOn();
      });
    });

    this.els.modeInfo = document.getElementById('mode-info');
    this.els.btnLaunch = document.getElementById('btn-launch');

    document.querySelectorAll('.mode-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        this.audio.unlock(); this.tracks.unlock();
        document.querySelectorAll('.mode-pill').forEach((p) => { p.classList.remove('active'); p.setAttribute('aria-selected', 'false'); });
        pill.classList.add('active'); pill.setAttribute('aria-selected', 'true');
        this.gameMode = pill.dataset.mode;
        this._syncModeInfo();
        this.audio.playLockOn();
      });
    });

    document.querySelectorAll('.diff-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        this.audio.unlock(); this.tracks.unlock();
        document.querySelectorAll('.diff-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        this.difficulty = pill.dataset.diff;
        this._syncModeInfo();
        this.audio.playLockOn();
      });
    });

    this._syncModeInfo();

    this.els.bossesPane = document.getElementById('pane-bosses');
    this.els.bossBanner2 = document.getElementById('boss-banner-2');
    this.els.bossTitle2 = document.getElementById('boss-title-2');
    this.els.bossFill2 = document.getElementById('boss-hp-fill-2');
    this.els.briefingBossLore = document.getElementById('briefing-boss-lore');
    this.els.squadHud = document.getElementById('squad-hud');
    this.els.squadConnTag = document.getElementById('squad-conn-tag');
    this.els.squadName = document.getElementById('squad-name');
    this.els.squadShieldFill = document.getElementById('squad-shield-fill');
    this.els.squadHullFill = document.getElementById('squad-hull-fill');
    this.els.hudLinkCd = document.getElementById('hud-link-cd');
    this.els.hudDomeCd = document.getElementById('hud-dome-cd');
    this.els.hudPulseCd = document.getElementById('hud-pulse-cd');
    this.els.coopScreen = document.getElementById('coop-screen');
    this.els.coopStatusBadge = document.getElementById('coop-status-badge');
    this.els.coopRooms = document.getElementById('coop-rooms');
    this.els.coopP2pMsg = document.getElementById('coop-p2p-msg');
    this.els.btnCoopLeave = document.getElementById('btn-coop-leave');

    const tabs = [
      ['tab-modules',  this.els.modulesPane],
      ['tab-upgrades', this.els.upgradesPane],
      ['tab-bosses',   this.els.bossesPane],
      ['tab-crew',     this.els.crewPane],
      ['tab-rewards',  this.els.rewardsPane],
      ['tab-controls', this.els.controlsPane]
    ];
    tabs.forEach(([id, pane]) => {
      document.getElementById(id).addEventListener('click', () => {
        this.tracks.unlock();
        tabs.forEach(([tid, p]) => {
          document.getElementById(tid).classList.toggle('active', tid === id);
          p.classList.toggle('hidden', p !== pane);
        });
      });
    });

    this.els.sectorSelect.addEventListener('change', (e) => {
      this.audio.unlock(); this.tracks.unlock();
      this.startSector = Number(e.target.value) || 0;
      this.sectorIndex = this.startSector;
      const s = SECTORS[this.startSector % SECTORS.length];
      this.engine.theme.fogColor = [...s.fogColor];
      this.engine.theme.keyColor = [...s.keyColor];
      this.engine.theme.rimColor = [...s.rimColor];
      this.engine.theme.starColor = [...s.starColor];
      this.audio.setTrack(this.startSector);
      this._syncModeInfo();
      this.audio.playLockOn();
    });

    document.getElementById('btn-launch').addEventListener('click', () => {
      if (this.gameMode === 'coop') this._openCoopLobby();
      else this.startGame();
    });
    document.getElementById('btn-retry').addEventListener('click', () => this.startGame());
    document.getElementById('btn-hangar').addEventListener('click', () => this.returnToHangar());
    document.getElementById('btn-abort').addEventListener('click', () => this.returnToHangar());
    document.getElementById('btn-resume').addEventListener('click', () => this.togglePause(false));
    document.getElementById('btn-pause').addEventListener('click', () => this.togglePause(true));
    document.getElementById('btn-intro').addEventListener('click', () => this._openIntro());
    document.getElementById('btn-intro-start').addEventListener('click', () => this._closeIntro(false));
    document.getElementById('btn-intro-play').addEventListener('click', () => this._closeIntro(true));
    document.getElementById('btn-hangar-help').addEventListener('click', () => this._openHelp());
    document.getElementById('btn-pause-help').addEventListener('click', () => this._openHelp());
    document.getElementById('btn-briefing-help').addEventListener('click', () => this._openHelp());
    document.getElementById('btn-briefing-go').addEventListener('click', () => this._beginMission());
    document.getElementById('btn-help-close').addEventListener('click', () => this._closeHelp());
    document.getElementById('btn-help-hangar').addEventListener('click', () => { this._closeHelp(true); this.returnToHangar(); });
    this.els.btnOptions.addEventListener('click', () => this._openHelp());
    this.els.btnMute.addEventListener('click', () => this.toggleMute());
    this.els.btnMusic.addEventListener('click', () => this.toggleMusic());
    this.els.btnCam.addEventListener('click', () => this.toggleCamera());
    this.els.optMusic.addEventListener('click', () => this.toggleMusic());
    this.els.optSfx.addEventListener('click', () => this.toggleMute());
    this.els.optCam.addEventListener('click', () => this.toggleCamera());
    this.els.optAutoFire.addEventListener('click', () => {
      this.profile.settings.autoFire = !this.profile.settings.autoFire;
      this._saveProfile(); this._syncOptionLabels();
    });
    this.els.optGfx.addEventListener('click', () => {
      const order = ['high', 'balanced', 'low', 'auto'];
      const cur = order.indexOf(this.profile.settings.gfx);
      this.profile.settings.gfx = order[(cur + 1) % order.length];
      this.autoQuality.reset();
      this.engine.setQuality(this.profile.settings.gfx); this._resizeHud();
      this._saveProfile(); this._syncOptionLabels();
    });
    this.els.optHaptics.addEventListener('click', () => {
      this.profile.settings.haptics = !this.profile.settings.haptics;
      this._saveProfile(); this._syncOptionLabels();
    });
    this.els.optSens.value = String(this.profile.settings.sens || 1.0);
    this.els.optSens.addEventListener('input', (e) => {
      this.profile.settings.sens = Number(e.target.value) || 1.0;
      this.els.optSensVal.textContent = `${this.profile.settings.sens.toFixed(1)}x`;
      this._saveProfile();
    });
    document.getElementById('btn-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });

    // Touch controls with true multi-touch identifier tracking & visual thumbstick knob (iPad + mobile)
    if (this.isTouchDevice) this.els.touchControls.classList.remove('hidden');
    const pad = document.getElementById('touch-pad');
    const knob = document.getElementById('touch-knob');
    const updatePadFromTouch = (t) => {
      const sens = this.profile.settings.sens || 1.0;
      this.touchState.dx = Math.max(-1, Math.min(1, ((t.clientX - this.touchState.startX) / 48) * sens));
      this.touchState.dy = Math.max(-1, Math.min(1, (-(t.clientY - this.touchState.startY) / 48) * sens));
      if (knob) {
        knob.style.transform = `translate(calc(-50% + ${this.touchState.dx * 34}px), calc(-50% + ${-this.touchState.dy * 34}px))`;
      }
      this.mouse.x = window.innerWidth * 0.5 + this.touchState.dx * window.innerWidth * 0.3;
      this.mouse.y = window.innerHeight * 0.5 - this.touchState.dy * window.innerHeight * 0.3;
    };
    const findTouch = (list, id) => {
      for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i];
      return null;
    };
    const unlockAllAudio = () => {
      this.audio.unlock();
      this.tracks.unlock();
      this._hideAudioPill();
    };
    pad.addEventListener('touchstart', (e) => {
      e.preventDefault(); unlockAllAudio();
      if (this.touchState.padTouchId !== null) return;
      const t = e.changedTouches[0];
      this.touchState.padTouchId = t.identifier;
      this.touchState.active = true;
      this.touchState.startX = t.clientX;
      this.touchState.startY = t.clientY;
    }, { passive: false });
    pad.addEventListener('touchmove', (e) => {
      if (this.touchState.padTouchId === null) return;
      const t = findTouch(e.changedTouches, this.touchState.padTouchId) || findTouch(e.touches, this.touchState.padTouchId);
      if (!t) return;
      e.preventDefault();
      updatePadFromTouch(t);
    }, { passive: false });
    const endPad = (e) => {
      if (this.touchState.padTouchId !== null && e?.changedTouches) {
        const match = findTouch(e.changedTouches, this.touchState.padTouchId);
        if (!match) return;
      }
      this.touchState.padTouchId = null;
      this.touchState.active = false; this.touchState.dx = 0; this.touchState.dy = 0;
      if (knob) knob.style.transform = 'translate(-50%, -50%)';
    };
    pad.addEventListener('touchend', endPad); pad.addEventListener('touchcancel', endPad);

    const bindHold = (id, key, idSetKey) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('touchstart', (e) => {
        e.preventDefault(); unlockAllAudio();
        for (let i = 0; i < e.changedTouches.length; i++) this.touchState[idSetKey].add(e.changedTouches[i].identifier);
        this.touchState[key] = this.touchState[idSetKey].size > 0;
      }, { passive: false });
      const release = (e) => {
        if (e?.changedTouches) {
          for (let i = 0; i < e.changedTouches.length; i++) this.touchState[idSetKey].delete(e.changedTouches[i].identifier);
        } else {
          this.touchState[idSetKey].clear();
        }
        this.touchState[key] = this.touchState[idSetKey].size > 0;
      };
      el.addEventListener('touchend', release);
      el.addEventListener('touchcancel', release);
      el.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return;
        el.setPointerCapture?.(e.pointerId);
        unlockAllAudio(); this.touchState[key] = true;
      });
      el.addEventListener('pointerup', () => { if (this.touchState[idSetKey].size === 0) this.touchState[key] = false; });
      el.addEventListener('pointercancel', () => { if (this.touchState[idSetKey].size === 0) this.touchState[key] = false; });
      el.addEventListener('lostpointercapture', () => { if (this.touchState[idSetKey].size === 0) this.touchState[key] = false; });
    };
    bindHold('touch-fire', 'firing', 'fireIds');
    bindHold('touch-boost', 'boosting', 'boostIds');

    const bindTap = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      let lastTouch = -Infinity;
      el.addEventListener('touchstart', (e) => { e.preventDefault(); lastTouch = performance.now(); unlockAllAudio(); fn(); }, { passive: false });
      el.addEventListener('click', (e) => { if (e.detail && (e.sourceCapabilities?.firesTouchEvents || performance.now() - lastTouch < 450)) return; unlockAllAudio(); fn(); });
    };
    bindTap('touch-emp', () => this._fireEMP());
    bindTap('touch-missile', () => this._fireMissiles());
    bindTap('touch-roll', () => this._triggerBarrelRoll());
    bindTap('touch-hyper', () => this._fireHyperBeam());
    bindTap('touch-chrono', () => this._fireChronoField());
    bindTap('touch-weapon', () => this._cycleWeapon());
    bindTap('touch-link', () => this._fireTeamLink());
    bindTap('touch-dome', () => this._fireTeamDome());
    bindTap('touch-pulse', () => this._fireTeamPulse());
    bindTap('touch-ping', () => this._sendTeamPing());

    // iPadOS Safari gesture unlock & interruption recovery (preserves all approved music & SFX)
    window.addEventListener('touchend', () => { this.audio.unlock(); this.tracks.resumeIfNeeded(); }, { passive: true });
    window.addEventListener('pointerup', () => { this.audio.unlock(); this.tracks.resumeIfNeeded(); }, { passive: true });
    window.addEventListener('pageshow', () => { this._recoverAudio(); });
    // Ensure touch controls remain visible if a player taps after using a Bluetooth keyboard/gamepad
    window.addEventListener('touchstart', () => {
      if (!this.isTouchDevice) {
        this.isTouchDevice = true;
        this.els.touchControls.classList.remove('hidden');
        if (this.els.touchCoopActions && this.gameMode === 'coop') this.els.touchCoopActions.classList.remove('hidden');
      }
    }, { passive: true });

    // v12 UX Controls
    this.els.audioPill = document.getElementById('audio-pill');
    this.els.hyperBadge = document.getElementById('hyper-badge');
    this.els.tutorialBar = document.getElementById('tutorial-bar');
    this.els.tutorialText = document.getElementById('tutorial-text');
    this.els.sectorBest = document.getElementById('sector-best');
    this.els.btnQuickLaunch = document.getElementById('btn-quick-launch');
    this.els.confirmScreen = document.getElementById('confirm-screen');
    this.els.confirmTitle = document.getElementById('confirm-title');
    this.els.confirmDesc = document.getElementById('confirm-desc');

    this.els.audioPill.addEventListener('click', () => {
      this.audio.unlock(); this.tracks.unlock();
      this._hideAudioPill();
      this.audio.playLockOn();
    });
    this.els.hyperBadge.addEventListener('click', () => this._fireHyperBeam());
    document.getElementById('btn-tutorial-skip').addEventListener('click', () => this._finishTutorial());
    this.els.btnQuickLaunch.addEventListener('click', () => this._quickLaunch());
    document.getElementById('btn-confirm-yes').addEventListener('click', () => {
      this.els.confirmScreen.classList.add('hidden');
      const cb = this._confirmCb; this._confirmCb = null;
      if (cb) cb();
    });
    document.getElementById('btn-confirm-no').addEventListener('click', () => {
      this.els.confirmScreen.classList.add('hidden');
      this._confirmCb = null;
    });

    // Auto-pause when switching apps, backgrounding tab, or getting a phone call
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._clearInputs();
        if (this.state === 'playing') this.togglePause(true);
        this.tracks.el.pause();
      } else this._recoverAudio();
    });

    const btnPilotSwitch = document.getElementById('btn-pilot-switch');
    if (btnPilotSwitch) btnPilotSwitch.addEventListener('click', () => this._openPilotModal());
    const btnPilotClose = document.getElementById('btn-pilot-close');
    if (btnPilotClose) btnPilotClose.addEventListener('click', () => this._closePilotModal());
    const pilotInput = document.getElementById('pilot-new-input');
    const btnPilotCreate = document.getElementById('btn-pilot-create');
    if (btnPilotCreate && pilotInput) {
      btnPilotCreate.addEventListener('click', () => this._createPilot(pilotInput.value));
      pilotInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this._createPilot(pilotInput.value); }
      });
    }
    const btnCloudReg = document.getElementById('btn-cloud-register');
    if (btnCloudReg) btnCloudReg.addEventListener('click', () => this._cloudAuth('register'));
    const btnCloudLog = document.getElementById('btn-cloud-login');
    if (btnCloudLog) btnCloudLog.addEventListener('click', () => this._cloudAuth('login'));
    const btnCloudSync = document.getElementById('btn-cloud-sync');
    if (btnCloudSync) btnCloudSync.addEventListener('click', () => this._cloudSyncNow());
    const btnCloudOut = document.getElementById('btn-cloud-logout');
    if (btnCloudOut) btnCloudOut.addEventListener('click', () => this._cloudLogout());

    const btnCoopLobby = document.getElementById('btn-coop-lobby');
    if (btnCoopLobby) btnCoopLobby.addEventListener('click', () => this._openCoopLobby());
    const btnCoopClose = document.getElementById('btn-coop-close');
    if (btnCoopClose) btnCoopClose.addEventListener('click', () => this._closeCoopLobby());
    const btnCoopHost = document.getElementById('btn-coop-host');
    if (btnCoopHost) btnCoopHost.addEventListener('click', () => {
      const code = this.coop.hostRoom(this.selectedRaidId);
      const inp = document.getElementById('coop-code-input');
      if (inp) inp.value = code;
      if (this.els.coopP2pMsg) this.els.coopP2pMsg.textContent = `Room ${code} live! Open another tab or share code to team up.`;
      this.audio.playLockOn();
    });
    const btnCoopJoin = document.getElementById('btn-coop-join');
    if (btnCoopJoin) btnCoopJoin.addEventListener('click', () => {
      const code = (document.getElementById('coop-code-input')?.value || '').trim();
      if (this.coop.joinRoom(code, this.selectedRaidId)) {
        if (this.els.coopP2pMsg) this.els.coopP2pMsg.textContent = `Connecting to room ${code.toUpperCase()}...`;
        this.audio.playLockOn();
      }
    });
    const btnCoopLeave = document.getElementById('btn-coop-leave');
    if (btnCoopLeave) btnCoopLeave.addEventListener('click', () => {
      this.coop.leaveRoom();
      if (this.els.coopP2pMsg) this.els.coopP2pMsg.textContent = 'Left squad room.';
    });
    const btnCoopLaunch = document.getElementById('btn-coop-launch');
    if (btnCoopLaunch) btnCoopLaunch.addEventListener('click', () => this._launchCoopRaid(false));
    const btnCoopAi = document.getElementById('btn-coop-ai');
    if (btnCoopAi) btnCoopAi.addEventListener('click', () => this._launchCoopRaid(true));

    const p2pBox = document.getElementById('p2p-code-box');
    const btnOffer = document.getElementById('btn-p2p-offer');
    if (btnOffer && p2pBox) btnOffer.addEventListener('click', async () => {
      try {
        this.els.coopP2pMsg.textContent = 'Generating encrypted WebRTC Squad Code...';
        const code = await this.coop.createP2POffer(this.selectedRaidId);
        p2pBox.value = code;
        try { await navigator.clipboard.writeText(code); } catch (_) {}
        this.els.coopP2pMsg.textContent = 'Host Code ready (& copied)! Send it to your friend, then paste their Answer Code & press 3.';
      } catch (err) { this.els.coopP2pMsg.textContent = `P2P Error: ${err.message}`; }
    });
    const btnAccept = document.getElementById('btn-p2p-accept');
    if (btnAccept && p2pBox) btnAccept.addEventListener('click', async () => {
      try {
        this.els.coopP2pMsg.textContent = 'Joining Host Squad Code...';
        const ans = await this.coop.acceptP2POffer(p2pBox.value);
        p2pBox.value = ans;
        try { await navigator.clipboard.writeText(ans); } catch (_) {}
        this.els.coopP2pMsg.textContent = 'Answer Code generated (& copied)! Send it back to the Host to connect live!';
      } catch (err) { this.els.coopP2pMsg.textContent = `P2P Error: ${err.message}`; }
    });
    const btnAnswer = document.getElementById('btn-p2p-answer');
    if (btnAnswer && p2pBox) btnAnswer.addEventListener('click', async () => {
      try {
        await this.coop.applyP2PAnswer(p2pBox.value);
        this.els.coopP2pMsg.textContent = 'Live Direct P2P link established!';
      } catch (err) { this.els.coopP2pMsg.textContent = `P2P Error: ${err.message}`; }
    });

    const btnTL = document.getElementById('btn-team-link');
    if (btnTL) btnTL.addEventListener('click', () => this._fireTeamLink());
    const btnTD = document.getElementById('btn-team-dome');
    if (btnTD) btnTD.addEventListener('click', () => this._fireTeamDome());
    const btnTP = document.getElementById('btn-team-pulse');
    if (btnTP) btnTP.addEventListener('click', () => this._fireTeamPulse());
    const btnPing = document.getElementById('btn-team-ping');
    if (btnPing) btnPing.addEventListener('click', () => this._sendTeamPing());

    this._syncQuickLaunch();
    this._syncSectorBest();
  }

  _renderModules() {
    this._syncRankHeader();
    this.els.modulesPane.innerHTML = MODULES.map((m) => {
      const st = this.profile.modules[m.key] || { owned: false, active: false };
      const canBuy = !st.owned && this.profile.credits >= m.cost;
      const actionHtml = st.owned
        ? `<button class="equip-btn ${st.active ? '' : 'off'}" data-toggle="${m.key}">${st.active ? 'EQUIPPED' : 'OFF'}</button>`
        : `<button class="upgrade-btn" data-buy="${m.key}" ${canBuy ? '' : 'disabled'}>BUY ${m.cost} CR</button>`;
      return `
        <div class="upgrade-row">
          <div class="upgrade-info">
            <span class="upgrade-name">${m.name}</span>
            <span class="upgrade-desc">${m.desc}</span>
          </div>
          <div class="module-actions">${actionHtml}</div>
        </div>
      `;
    }).join('');

    this.els.modulesPane.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.buy;
        const def = MODULES.find((x) => x.key === key);
        if (!def || this.profile.credits < def.cost) return;
        const doBuy = () => {
          this.audio.unlock(); this.tracks.unlock();
          this.profile.credits -= def.cost;
          this.profile.modules[key] = { owned: true, active: true };
          this._saveProfile();
          this.audio.playUpgrade();
          this._renderModules();
          this._showToast(def.name, 'MODULE EQUIPPED');
        };
        if (def.cost >= 750) {
          this._confirmPurchase(`BUY ${def.name}?`, `Spend ${def.cost} CR to unlock and equip this tactical tool?`, doBuy);
        } else {
          doBuy();
        }
      });
    });

    this.els.modulesPane.querySelectorAll('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggle;
        this.profile.modules[key].active = !this.profile.modules[key].active;
        this._saveProfile();
        this.audio.playLockOn();
        this._renderModules();
      });
    });
  }

  _populateSectorSelect() {
    this.els.sectorSelect.innerHTML = SECTORS.map((s, idx) => `<option value="${idx}">${s.name}</option>`).join('');
  }

  _renderLiveries() {
    this.els.liveryBar.innerHTML = LIVERIES.map((l) => {
      const owned = this.profile.ownedLiveries.includes(l.id);
      const active = this.profile.livery === l.id;
      return `<button class="livery-btn ${active ? 'active' : ''}" data-liv="${l.id}"><span class="livery-dot" style="background:${l.dot}"></span>${owned ? l.name : `${l.name} (${l.cost})`}</button>`;
    }).join('');
    this.els.liveryBar.querySelectorAll('.livery-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const liv = LIVERIES.find((x) => x.id === btn.dataset.liv);
        if (!liv) return;
        this.audio.unlock();
        if (this.profile.ownedLiveries.includes(liv.id)) { this.profile.livery = liv.id; this.audio.playLockOn(); }
        else if (this.profile.credits >= liv.cost) {
          this.profile.credits -= liv.cost; this.profile.ownedLiveries.push(liv.id); this.profile.livery = liv.id; this.audio.playUpgrade();
        }
        this._saveProfile(); this._syncRankHeader(); this._renderLiveries();
      });
    });
  }

  _renderUpgrades() {
    this._syncRankHeader();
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
          <button class="upgrade-btn" data-upg="${u.key}" ${canBuy ? '' : 'disabled'}>${maxed ? 'MAXED' : `${cost} CR`}</button>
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
          this.audio.unlock(); this.profile.credits -= cost; this.profile.upgrades[key] = lv + 1;
          this._saveProfile(); this.audio.playUpgrade(); this._renderUpgrades();
        }
      });
    });
  }

  _renderCrew() {
    this.els.crewPane.innerHTML = Object.values(CHARACTERS).map((c) => `
      <div class="crew-card">
        <div class="crew-avatar">${c.svg}</div>
        <div class="crew-meta"><span class="crew-name">${c.fullName}</span><span class="crew-role">${c.role}</span><p class="crew-bio">${c.bio}</p></div>
      </div>
    `).join('');
  }

  _renderBossDossiers() {
    if (!this.els.bossesPane) return;
    const defeated = this.profile.defeatedBosses || [];
    this.els.bossesPane.innerHTML = Object.values(BOSS_DOSSIERS).map((b) => {
      const done = defeated.includes(b.id);
      return `
        <div class="crew-card boss-dossier-card ${done ? 'defeated' : ''}">
          <div class="crew-avatar">${b.svg}</div>
          <div class="crew-meta">
            <div class="boss-dossier-head">
              <span class="crew-name">${b.codename}</span>
              <span class="boss-threat-pill">${done ? 'DEFEATED ✓' : b.threat}</span>
            </div>
            <span class="crew-role">${b.faction} · ${b.origin}</span>
            <p class="crew-bio">${b.backstory}</p>
            <p class="boss-quote">${b.quote}</p>
            <p class="boss-weak">WEAKNESS: ${b.weakness}</p>
          </div>
        </div>
      `;
    }).join('');
  }

  _renderRaidList() {
    const el = document.getElementById('raid-list');
    if (!el) return;
    el.innerHTML = COOP_MISSIONS.map((r) => `
      <button class="raid-card ${r.id === this.selectedRaidId ? 'active' : ''}" data-raid="${r.id}" type="button">
        <div class="raid-name">${r.name}</div>
        <div class="raid-sub">${r.bossA.name} + ${r.bossB.name} · ${r.subtitle}</div>
        <div class="raid-reward">OBJ: ${r.challenge.label} · REWARD +${r.reward.toLocaleString()} CR</div>
      </button>
    `).join('');
    el.querySelectorAll('[data-raid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedRaidId = btn.dataset.raid;
        this.audio.playLockOn();
        this._renderRaidList();
      });
    });
  }

  _renderCoopRooms(rooms = []) {
    if (!this.els.coopRooms) return;
    const sig = rooms.map((r) => `${r.code}:${r.host_callsign || ''}:${r.raid_id || r.raidId || ''}:${r.source || ''}`).join('|');
    if (this._lastRoomsSig === sig) return;
    this._lastRoomsSig = sig;
    if (!rooms.length) {
      this.els.coopRooms.innerHTML = '<div class="coop-empty">No open rooms right now. Click HOST ROOM (open a 2nd tab to test live!) or use Direct P2P Squad Codes below.</div>';
      return;
    }
    this.els.coopRooms.innerHTML = rooms.map((r) => {
      const tag = r.source === 'net' ? 'NET' : 'TAB';
      const raid = COOP_MISSIONS.find((m) => m.id === (r.raid_id || r.raidId)) || COOP_MISSIONS[0];
      const name = String(r.host_callsign || 'PILOT').replace(/[<>&"]/g, '');
      return `
        <div class="coop-room-row">
          <span><strong>${r.code}</strong> · ${name} · ${raid.name} [${tag}]</span>
          <button class="upgrade-btn" data-join-code="${r.code}" data-join-raid="${raid.id}" type="button">JOIN</button>
        </div>
      `;
    }).join('');
    this.els.coopRooms.querySelectorAll('[data-join-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedRaidId = btn.dataset.joinRaid || this.selectedRaidId;
        this.coop.joinRoom(btn.dataset.joinCode, this.selectedRaidId);
        if (this.els.coopP2pMsg) this.els.coopP2pMsg.textContent = `Joining ${btn.dataset.joinCode}...`;
        this.audio.playLockOn();
      });
    });
  }

  _syncCoopStatusUI(text) {
    if (this.els.coopStatusBadge) this.els.coopStatusBadge.textContent = text;
    if (this.els.btnCoopLeave) this.els.btnCoopLeave.classList.toggle('hidden', !this.coop.roomCode && this.coop.transport === 'none');
    if (this.els.squadConnTag) {
      this.els.squadConnTag.textContent =
        this.coop.transport === 'webrtc' ? 'LIVE P2P' :
        this.coop.transport === 'net' ? 'LIVE NET' :
        this.coop.transport === 'tab' ? 'LIVE TAB' : 'AI SYNC';
    }
    if (this.els.squadName) this.els.squadName.textContent = this.coop.peer?.callsign || 'LT. WRAITH';
  }

  _openCoopLobby() {
    this.audio.unlock(); this.tracks.unlock();
    this.coop.setCallsign(this._getActivePilot()?.callsign || 'VANGUARD');
    this._renderRaidList();
    this._syncCoopStatusUI(this.coop.getStatusText());
    if (this.els.coopScreen) this.els.coopScreen.classList.remove('hidden');
    this.coop.refreshRooms();
  }

  _closeCoopLobby() {
    if (this.els.coopScreen) this.els.coopScreen.classList.add('hidden');
  }

  _launchCoopRaid(forceAi = false) {
    if (forceAi || !this.coop.connected) this.coop.enableAiSync();
    this.gameMode = 'coop';
    document.querySelectorAll('.mode-pill').forEach((p) => {
      const on = p.dataset.mode === 'coop';
      p.classList.toggle('active', on);
      p.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    this._closeCoopLobby();
    this._syncModeInfo();
    this.startGame();
    if (this.coop.roomCode && this.coop.transport !== 'ai') {
      this.coop.sendEvent({ type: 'start_raid', raidId: this.selectedRaidId });
    }
  }

  _handleRemoteBossState(bossState) {
    if (this.state !== 'playing' || this.gameMode !== 'coop' || this.coop?.role === 'host') return;
    const bosses = [];
    if (this.bossEntity) bosses.push(this.bossEntity);
    if (this.bossEntity2) bosses.push(this.bossEntity2);
    if (!bosses.length) return;
    const res = reconcileBossState(bosses, bossState, this.appliedBossSeq);
    if (res.applied) {
      this.appliedBossSeq = res.seq;
      if (this.bossEntity && this.bossEntity.dead) {
        const idx = this.enemies.indexOf(this.bossEntity);
        if (idx >= 0) this._destroyEnemy(idx);
      }
      if (this.bossEntity2 && this.bossEntity2.dead) {
        const idx = this.enemies.indexOf(this.bossEntity2);
        if (idx >= 0) this._destroyEnemy(idx);
      }
    }
  }

  _reviveLocalPlayer(source = 'SQUAD PULSE') {
    if (this.downedTime <= 0) return;
    this.downedTime = 0;
    this.player.hull = Math.max(this.player.hull, Math.round(this.player.maxHull * 0.5));
    this.player.shield = this.player.maxShield;
    this.player.invuln = 2.0;
    if (this.els.downedBanner) this.els.downedBanner.classList.add('hidden');
    this._spawnPopup(this.player.x, this.player.y + 2.5, this.player.z, `REVIVED (${source})!`, '#34d399');
    this.audio.playTeamPulse();
    this._haptic([40, 30, 60]);
  }

  _handleCoopEvent(ev) {
    if (!ev) return;
    if (ev.type === 'peer_joined') {
      this._showToast('SQUAD LINKED!', `${ev.callsign || 'PARTNER'} JOINED`);
      this.audio.playTeamShield();
      this._syncCoopStatusUI(this.coop.getStatusText());
    } else if (ev.type === 'peer_left') {
      this._showComms('wraith', `Wingmate disconnected (${ev.reason || 'left'}). Switching standby — launch AI or reconnect.`, 5.0);
      this._syncCoopStatusUI(this.coop.getStatusText());
    } else if (ev.type === 'start_raid' && this.state === 'hangar') {
      this.selectedRaidId = ev.raidId || this.selectedRaidId;
      this._launchCoopRaid(false);
    } else if (ev.type === 'boss_dmg' && this.state === 'playing') {
      const target = ev.slot === 'B' ? this.bossEntity2 : this.bossEntity;
      if (target && target.hp > 0) {
        this.lastPeerBossHitAt = this.time;
        target.hp = Math.max(0, target.hp - (Number(ev.dmg) || 0));
        this._spawnExplosion(target.x, target.y, target.z + 2, [0.35, 1.0, 0.72], 4, 0.55);
        if (target.hp <= 0) {
          const idx = this.enemies.indexOf(target);
          if (idx >= 0) this._destroyEnemy(idx);
        }
      }
    } else if (ev.type === 'team_link' && this.state === 'playing') {
      this.linkBeamTime = 1.25;
      this.player.hyper = Math.min(100, this.player.hyper + 15);
      this._spawnPopup(this.player.x, this.player.y + 2, this.player.z, 'SQUAD LINK!', '#22d3ee');
      this.audio.playLinkBeam();
    } else if (ev.type === 'team_dome' && this.state === 'playing') {
      this.teamDomeTime = 3.2;
      this.player.shield = Math.min(this.player.maxShield, this.player.shield + this.player.maxShield * 0.5);
      this._spawnPopup(this.player.x, this.player.y + 2, this.player.z, 'AEGIS DOME!', '#38bdf8');
      this.audio.playTeamShield();
    } else if ((ev.type === 'team_pulse' || ev.type === 'revive') && this.state === 'playing') {
      this.teamOverdriveTime = 5.0;
      if (this.downedTime > 0) {
        this._reviveLocalPlayer(ev.callsign || 'SQUAD');
      } else {
        this.player.hull = Math.min(this.player.maxHull, this.player.hull + this.player.maxHull * 0.35);
        this._spawnPopup(this.player.x, this.player.y + 2, this.player.z, 'SQUAD PULSE!', '#34d399');
        this.audio.playTeamPulse();
      }
    } else if (ev.type === 'ping') {
      this._showComms('wraith', `[${ev.callsign || 'PARTNER'}]: ${ev.msg || 'FOCUS TARGET!'}`, 4.0);
      this.audio.playCommsBeep();
    }
  }

  _fireTeamLink() {
    if (this.gameMode !== 'coop' || this.linkCd > 0) return;
    this.linkCd = 14.0;
    this.linkBeamTime = 1.35;
    this.sectorLinks += 1;
    this.player.hyper = Math.min(100, this.player.hyper + 15);
    this.audio.playLinkBeam();
    this._haptic([40, 20, 60]);
    this._awardMedal('tether_master');
    this._spawnPopup(this.player.x, this.player.y + 2.2, this.player.z, 'SQUAD LINK BEAM!', '#22d3ee');
    // Slice every enemy and boss between the squad tether line!
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dmg = e.isBoss ? 190 : 999;
      e.hp -= dmg;
      this._spawnExplosion(e.x, e.y, e.z, [0.22, 0.92, 1.0], 10, 1.0);
      if (e.isBoss) this.coop.sendEvent({ type: 'boss_dmg', slot: e.bossSlot || 'A', dmg });
      if (e.hp <= 0) this._destroyEnemy(i);
    }
    this.coop.sendEvent({ type: 'team_link' });
    this._updateChallengeChip();
  }

  _fireTeamDome() {
    if (this.gameMode !== 'coop' || this.domeCd > 0) return;
    this.domeCd = 16.0;
    this.teamDomeTime = 3.2;
    this.player.shield = Math.min(this.player.maxShield, this.player.shield + this.player.maxShield * 0.5);
    this.enemyBullets = [];
    this.audio.playTeamShield();
    this._haptic(30);
    this._spawnPopup(this.player.x, this.player.y + 2.2, this.player.z, 'AEGIS DOME!', '#38bdf8');
    this.coop.sendEvent({ type: 'team_dome' });
  }

  _fireTeamPulse() {
    if (this.gameMode !== 'coop' || this.pulseCd > 0) return;
    this.pulseCd = 18.0;
    this.teamOverdriveTime = 5.0;
    this.player.hull = Math.min(this.player.maxHull, this.player.hull + this.player.maxHull * 0.35);
    this.audio.playTeamPulse();
    this._haptic([25, 25, 45]);
    this._spawnPopup(this.player.x, this.player.y + 2.2, this.player.z, 'OVERDRIVE + REVIVE!', '#34d399');
    this.coop.sendEvent({ type: 'team_pulse' });
  }

  _sendTeamPing() {
    if (this.gameMode !== 'coop') return;
    const msg = this.bossEntity && this.bossEntity2 ? 'FOCUS TWIN BOSSES — LINK READY!' : 'FORM UP ON MY WING!';
    this._showComms('wraith', `[${this._getActivePilot()?.callsign || 'YOU'}]: ${msg}`, 3.5);
    this.audio.playCommsBeep();
    this.coop.sendEvent({ type: 'ping', msg });
  }

  _renderMedals() {
    this.els.rewardsPane.innerHTML = MEDALS.map((m) => {
      const unlocked = this.profile.medals.includes(m.id);
      return `
        <div class="medal-row ${unlocked ? 'unlocked' : ''}">
          <div class="upgrade-info"><span class="upgrade-name">${unlocked ? '★ ' : '☆ '}${m.name}</span><span class="upgrade-desc">${m.desc}</span></div>
          <span class="chip ${unlocked ? 'accent-emerald' : ''}">${unlocked ? 'EARNED' : `+${m.reward} CR`}</span>
        </div>
      `;
    }).join('');
  }

  _awardMedal(id) {
    if (this.profile.medals.includes(id)) return;
    const m = MEDALS.find((x) => x.id === id);
    if (!m) return;
    this.profile.medals.push(id);
    this.profile.credits += m.reward;
    this.runCredits += m.reward;
    this._saveProfile();
    this._syncEclipseCard();
    this._showToast(m.name, `+${m.reward} CR · MEDAL UNLOCKED`);
    this.audio.playReward();
    this._haptic([40, 30, 60]);
  }

  _showToast(title, sub) {
    this.els.rewardTitle.textContent = title;
    this.els.rewardSub.textContent = sub;
    this.els.rewardToast.classList.remove('hidden');
    this.toastTimer = 4.0;
  }

  _showComms(charKey, text, dur = 6.2) {
    const c = CHARACTERS[charKey] || CHARACTERS.vera;
    this.els.commsAvatar.innerHTML = c.svg;
    this.els.commsSender.textContent = c.name;
    this.els.commsRole.textContent = c.role;
    this.els.commsText.textContent = text;
    this.els.commsBox.className = `comms-box ${c.kind}`;
    this.commsTimer = dur;
    this.audio.playVoiceBlip(c.kind);
  }

  _selectWeapon(id) {
    if (!WEAPONS[id]) return;
    this.activeWeapon = id;
    if (this.els.weapon) this.els.weapon.textContent = WEAPONS[id].label;
    if (this.els.weaponSummary) this.els.weaponSummary.textContent = `WPN: ${WEAPONS[id].name}`;
    this.audio.playLockOn();
  }

  _cycleWeapon() {
    const keys = Object.keys(WEAPONS);
    this._selectWeapon(keys[(keys.indexOf(this.activeWeapon) + 1) % keys.length]);
  }

  _toggleModuleInFlight(key) {
    const m = this.profile.modules[key];
    if (!m || !m.owned) {
      this._showToast('MODULE LOCKED', 'Buy in Hangar → AUTO TOOLS');
      this.audio.playShieldHit();
      return;
    }
    m.active = !m.active;
    this._saveProfile();
    this.audio.playLockOn();
    const label = key === 'autoAim' ? 'AUTO-AIM' : 'AUTO-MISSILE';
    this._showToast(label, m.active ? 'ENABLED' : 'DISABLED');
  }

  _clearInputs() {
    for (const key of Object.keys(this.keys)) this.keys[key] = false;
    this.mouse.down = false;
    Object.assign(this.touchState, { active: false, padTouchId: null, dx: 0, dy: 0, firing: false, boosting: false });
    this.touchState.fireIds.clear(); this.touchState.boostIds.clear();
    const knob = document.querySelector('.touch-knob');
    if (knob) knob.style.transform = 'translate(-50%, -50%)';
  }

  _recoverAudio() {
    if (this.audio.ctx && this.audio.ctx.state !== 'closed') this.audio.unlock();
    this.tracks.resumeIfNeeded();
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (document.getElementById('intel-console')?.open) return;
      if (e.target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.target.isContentEditable)) {
        if (e.code === 'Escape') this._closePilotModal();
        return;
      }
      this.audio.unlock();
      this.tracks.unlock();
      this._hideAudioPill();
      this.keys[e.code] = true;
      if (this.state === 'playing' && ['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'F1') {
        e.preventDefault();
        if (!this.els.helpScreen.classList.contains('hidden')) this._closeHelp();
        else this._openHelp();
        return;
      }
      if (this.state === 'briefing' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); this._beginMission(); return; }
      if (e.code === 'Space' && this.state === 'playing') e.preventDefault();
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!this.els.helpScreen.classList.contains('hidden')) { this._closeHelp(); return; }
        if (this.state === 'playing' || this.state === 'paused') this.togglePause();
      }
      if (e.code === 'KeyM') this.toggleMute();
      if (e.code === 'KeyN') this.toggleMusic();
      if (e.code === 'KeyC' && this.state === 'playing') this.toggleCamera();
      if (this.state === 'playing') {
        if (e.code === 'KeyQ' || e.code === 'KeyF') this._triggerBarrelRoll();
        if (e.code === 'KeyE') this._fireMissiles();
        if (e.code === 'KeyX' || e.code === 'KeyG') this._fireEMP();
        if (e.code === 'KeyB' || e.code === 'KeyR') this._fireHyperBeam();
        if (e.code === 'KeyT') this._fireChronoField();
        if (e.code === 'KeyU') this._fireTeamLink();
        if (e.code === 'KeyI') this._fireTeamDome();
        if (e.code === 'KeyO') this._fireTeamPulse();
        if (e.code === 'KeyY') this._sendTeamPing();
        if (e.code === 'KeyZ') this._toggleModuleInFlight('autoAim');
        if (e.code === 'KeyV') this._toggleModuleInFlight('autoMissile');
        if (e.code === 'Digit1') this._selectWeapon('twin');
        if (e.code === 'Digit2') this._selectWeapon('spread');
        if (e.code === 'Digit3') this._selectWeapon('rail');
        if (e.code === 'Digit4') this._selectWeapon('nova');
        if (e.code === 'Digit5') this._selectWeapon('arc');
        if (e.code === 'Digit6') this._selectWeapon('vortex');
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('mousemove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
    window.addEventListener('mousedown', (e) => {
      this.audio.unlock();
      this.tracks.unlock();
      this._hideAudioPill();
      if (this.state !== 'playing' || e.sourceCapabilities?.firesTouchEvents || e.target.closest('button, input, select, textarea, dialog')) return;
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) this._fireMissiles();
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
    window.addEventListener('contextmenu', (e) => { if (this.state === 'playing') e.preventDefault(); });
    window.addEventListener('resize', () => { this._clearInputs(); this._resizeHud(); });
    window.addEventListener('blur', () => this._clearInputs());
    window.addEventListener('pagehide', () => { this._clearInputs(); this.tracks.el.pause(); });
    window.addEventListener('gamepaddisconnected', () => this._clearInputs());
    this.glCanvas.addEventListener('webglcontextlost', () => {
      this._clearInputs();
      if (this.state === 'playing') this.togglePause(true);
      this.els.pwaStatus.textContent = 'GRAPHICS RECOVERING';
      document.getElementById('btn-resume').disabled = true;
      const recovery = document.getElementById('graphics-recovery');
      recovery.textContent = 'Graphics interrupted. Waiting for recovery…'; recovery.classList.remove('hidden');
    });
    this.glCanvas.addEventListener('webglcontextrestored', () => {
      if (!this.engine.contextLost) {
        this._resizeHud();
        document.getElementById('btn-resume').disabled = false;
        document.getElementById('graphics-recovery').classList.add('hidden');
        this.els.pwaStatus.textContent = 'GRAPHICS RESTORED';
      }
    });
    this._resizeHud();
  }

  _resizeHud() {
    const {width, height, scale: dpr} = renderSize(window.innerWidth, window.innerHeight, window.devicePixelRatio, this.engine.gfxQuality);
    this.hudCanvas.width = width;
    this.hudCanvas.height = height;
    this.hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _registerPWA() {
    const status = this.els.pwaStatus, install = this.els.btnInstall;
    let dp = null;
    const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios && !standalone()) install.classList.remove('hidden');
    if ('serviceWorker' in navigator && window.isSecureContext) {
      const ready = async () => {
        try {
          const cache = await caches.open('aether-drift-device-v2');
          if (navigator.serviceWorker.controller && await cache.match('./index.html')) status.textContent = 'PWA OFFLINE READY';
        } catch { status.textContent = 'OFFLINE STORAGE UNAVAILABLE'; }
      };
      navigator.serviceWorker.addEventListener('controllerchange', ready);
      navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(ready)
        .catch(() => { status.textContent = 'OFFLINE SETUP UNAVAILABLE'; });
      setTimeout(() => { if (status.textContent === 'CHECKING OFFLINE…') status.textContent = 'OFFLINE SETUP PENDING'; }, 15000);
    } else status.textContent = 'OFFLINE NOT SUPPORTED';
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); dp = e; if (!standalone()) install.classList.remove('hidden'); });
    window.addEventListener('appinstalled', () => { install.classList.add('hidden'); });
    install.addEventListener('click', async () => {
      if (!dp) { status.textContent = 'Safari: Share → Add to Home Screen'; return; }
      try { await dp.prompt(); const res = await dp.userChoice; if (res.outcome === 'accepted') install.classList.add('hidden'); }
      finally { dp = null; }
    });
  }

  _syncOptionLabels() {
    const b = this.audio.musicMuted ? 'OFF' : 'ON';
    const s = this.audio.muted ? 'OFF' : 'ON';
    const c = this.cameraMode === 'chase' ? 'CHASE' : 'COCKPIT';
    this.els.btnMusic.textContent = `BGM: ${b}`;
    this.els.btnMute.textContent = `SFX: ${s}`;
    this.els.btnCam.textContent = `CAM: ${c}`;
    if (this.els.optMusic) this.els.optMusic.textContent = `MUSIC (BGM): ${b}`;
    if (this.els.optSfx) this.els.optSfx.textContent = `SOUND FX (SFX): ${s}`;
    if (this.els.optCam) this.els.optCam.textContent = `CAMERA: ${c}`;
    if (this.els.optAutoFire) this.els.optAutoFire.textContent = `AUTO-FIRE: ${this.profile.settings.autoFire ? 'ON' : 'OFF'}`;
    if (this.els.optGfx) this.els.optGfx.textContent = `GRAPHICS: ${this.profile.settings.gfx.toUpperCase()}`;
    if (this.els.optHaptics) this.els.optHaptics.textContent = `HAPTICS: ${this.profile.settings.haptics ? 'ON' : 'OFF'}`;
    if (this.els.optSensVal) this.els.optSensVal.textContent = `${(this.profile.settings.sens || 1.0).toFixed(1)}x`;
  }

  _syncModeInfo() {
    if (!this.els.modeInfo) return;
    const d = DIFFICULTIES[this.difficulty] || DIFFICULTIES.pilot;
    const sec = SECTORS[this.startSector % SECTORS.length];
    const secNum = String(this.startSector + 1).padStart(2, '0');
    const raid = COOP_MISSIONS.find((r) => r.id === this.selectedRaidId) || COOP_MISSIONS[0];
    const modeDesc = {
      campaign: `CAMPAIGN — Starting at ${sec.name} (fight to Sector 12).`,
      coop:     `CO-OP SQUAD (${raid.name}) — Double Boss Raid + Team Skills [U/I/O/Y]!`,
      daily:    `DAILY CHALLENGE (${this.dailyMod.name}) — ${this.dailyMod.desc}`,
      endless:  `ENDLESS ARCADE — Starting at ${sec.name}, infinite looping sectors.`,
      bossrush: 'BOSS RUSH — Back-to-back flagship boss fights across all 12 sectors.'
    };
    const launchText = {
      campaign: `LAUNCH SECTOR ${secNum}`,
      coop:     'OPEN SQUAD LOBBY',
      daily:    'LAUNCH DAILY CHALLENGE',
      endless:  `LAUNCH ENDLESS (${secNum})`,
      bossrush: 'LAUNCH BOSS RUSH'
    };
    this.els.modeInfo.innerHTML = `<span>${modeDesc[this.gameMode] || modeDesc.campaign}</span><span class="mi-diff">${d.label}: ${d.enemyHp}x HP · ${d.enemySpd}x SPD · ${d.rewardMult}x REWARDS</span>`;
    if (this.els.btnLaunch) this.els.btnLaunch.textContent = launchText[this.gameMode] || 'LAUNCH SORTIE';
    const btnLobby = document.getElementById('btn-coop-lobby');
    if (btnLobby) btnLobby.classList.toggle('hidden', this.gameMode === 'coop');
    if (this.els.sectorSelect) {
      this.els.sectorSelect.value = String(this.startSector);
      this.els.sectorSelect.disabled = this.gameMode === 'daily' || this.gameMode === 'bossrush';
    }
    this._syncSectorBest();
  }

  _hideAudioPill() {
    if (this.els.audioPill) this.els.audioPill.classList.add('hidden');
  }

  _confirmPurchase(title, desc, cb) {
    this._confirmCb = cb;
    this.els.confirmTitle.textContent = title;
    this.els.confirmDesc.textContent = desc;
    this.els.confirmScreen.classList.remove('hidden');
  }

  _spawnPopup(wx, wy, wz, text, color = '#ff8c1a') {
    const pr = this.engine.projectToScreen([wx, wy, wz]);
    const x = pr.visible ? pr.x : window.innerWidth * 0.5;
    const y = pr.visible ? pr.y : window.innerHeight * 0.45;
    this.popups.push({ x, y, text, color, life: 1.0 });
  }

  _syncQuickLaunch() {
    if (!this.els.btnQuickLaunch) return;
    const lr = this.profile.lastRun;
    if (!lr) { this.els.btnQuickLaunch.classList.add('hidden'); return; }
    const secNum = String((lr.sector || 0) + 1).padStart(2, '0');
    this.els.btnQuickLaunch.classList.remove('hidden');
    this.els.btnQuickLaunch.textContent = `QUICK LAUNCH (S${secNum})`;
  }

  _quickLaunch() {
    const lr = this.profile.lastRun;
    if (!lr) { this.startGame(); return; }
    if (lr.ship && SHIP_SPECS[lr.ship]) this.selectedShip = lr.ship;
    if (lr.livery) this.profile.livery = lr.livery;
    if (lr.mode) this.gameMode = lr.mode;
    if (lr.diff) this.difficulty = lr.diff;
    this.startSector = lr.sector || 0;
    this.activeWeapon = SHIP_SPECS[this.selectedShip].defaultWpn;
    this._syncModeInfo();
    this.startGame();
  }

  _syncSectorBest() {
    if (!this.els.sectorBest) return;
    const stats = this.profile.sectorStats || {};
    const st = stats[this.startSector];
    if (!st) {
      this.els.sectorBest.textContent = '☆☆☆ · —';
      return;
    }
    const stars = '★'.repeat(st.stars) + '☆'.repeat(3 - st.stars);
    this.els.sectorBest.textContent = `${stars} · ${Math.round(st.bestTime)}s`;
  }

  _startTutorial() {
    if (this.profile.tutorialDone || this.sectorIndex !== 0 || this.gameMode === 'bossrush') {
      this.tutorialStep = -1;
      if (this.els.tutorialBar) this.els.tutorialBar.classList.add('hidden');
      return;
    }
    this.tutorialStep = 0;
    this.tutorialTimer = 0;
    this._updateTutorialUI();
  }

  _updateTutorialUI() {
    const msgs = [
      'STEP 1/4: MOVE — Use WASD / Arrows or drag left pad',
      'STEP 2/4: SHOOT — Hold LMB / Space or tap FIRE',
      'STEP 3/4: EMP BLAST — Press X / G or tap EMP',
      'STEP 4/4: WARP RING — Fly into the glowing cyan ring!'
    ];
    if (this.tutorialStep < 0 || this.tutorialStep >= msgs.length) {
      this._finishTutorial();
      return;
    }
    this.els.tutorialText.textContent = msgs[this.tutorialStep];
    this.els.tutorialBar.classList.remove('hidden');
  }

  _advanceTutorial(stepIndex) {
    if (this.tutorialStep !== stepIndex) return;
    this.tutorialStep += 1;
    this.tutorialTimer = 0;
    this._updateTutorialUI();
  }

  _finishTutorial() {
    this.tutorialStep = -1;
    this.profile.tutorialDone = true;
    this._saveProfile();
    if (this.els.tutorialBar) this.els.tutorialBar.classList.add('hidden');
  }

  _openIntro() {
    this.els.introScreen.classList.remove('hidden');
    this.tracks.stop();
  }
  _closeIntro(launchNow = false) {
    this.audio.unlock(); this.tracks.unlock();
    this.profile.seenIntro = true; this._saveProfile();
    this.els.introScreen.classList.add('hidden');
    if (launchNow) { this.startSector = 0; this.startGame(); }
    else { this.tracks.playScene('landing'); }
  }
  _openHelp() {
    this.audio.unlock(); this.tracks.unlock();
    this._prevStateBeforeHelp = this.state;
    if (this.state === 'playing') { this.state = 'paused'; this.shell.classList.remove('playing'); this.audio.updateEngine(false, 0); }
    this.els.btnHelpHangar.classList.toggle('hidden', this._prevStateBeforeHelp === 'hangar');
    this._syncOptionLabels(); this.els.helpScreen.classList.remove('hidden');
    this.tracks.stop();
  }
  _closeHelp(skipResume = false) {
    this.els.helpScreen.classList.add('hidden');
    if (!skipResume && this._prevStateBeforeHelp === 'playing' && this.els.pause.classList.contains('hidden')) {
      this.state = 'playing'; this.shell.classList.add('playing');
      this.tracks.stop();
    } else if (this._prevStateBeforeHelp === 'hangar') {
      this.tracks.playScene('landing');
    } else if (this._prevStateBeforeHelp === 'briefing') {
      this.tracks.stop();
    } else if (this._prevStateBeforeHelp === 'paused') {
      this.tracks.playScene('pause');
    }
  }

  _showMissionBriefing(idx) {
    const isCoop = this.gameMode === 'coop';
    const raid = COOP_MISSIONS.find((r) => r.id === this.selectedRaidId) || COOP_MISSIONS[0];
    const s = SECTORS[idx % SECTORS.length];
    const c = CHARACTERS[(isCoop ? raid.char : s.char)] || CHARACTERS.vera;
    this.state = 'briefing'; this.shell.classList.remove('playing');
    this.audio.updateEngine(false, 0);
    this.tracks.stop();
    this.els.briefingAvatar.innerHTML = c.svg;
    this.els.briefingKicker.textContent = isCoop
      ? `CO-OP DOUBLE BOSS RAID // ${raid.name}`
      : this.gameMode === 'daily'
        ? `DAILY CHALLENGE: ${this.dailyMod.name} // ${s.name}`
        : `SECTOR ${s.name} // MISSION BRIEFING`;
    this.els.briefingTitle.textContent = isCoop ? raid.subtitle : (s.name.split('//')[1]?.trim() || s.name);
    this.els.briefingStory.textContent = isCoop
      ? `"${raid.story}" — ${c.fullName}`
      : this.gameMode === 'daily' ? this.dailyMod.desc : `"${s.text}" — ${c.fullName}`;
    this.els.briefingObj.textContent = (isCoop ? raid.objective : s.objective).replace(/^OBJ:\s*/, '');
    const ch = isCoop ? raid.challenge : s.challenge;
    this.els.briefingChallenge.textContent = `${ch.label} (+${ch.reward} CR)`;
    this.els.briefingBoss.textContent = isCoop ? `${raid.bossA.name}  +  ${raid.bossB.name}` : s.bossName;
    if (this.els.briefingBossLore) {
      const dosId = isCoop ? raid.bossA.dossierId : SECTOR_BOSS_DOSSIER_IDS[idx % SECTOR_BOSS_DOSSIER_IDS.length];
      const dos = BOSS_DOSSIERS[dosId];
      if (dos) {
        const raw = dos.backstory;
        const cut = raw.length > 165 ? raw.slice(0, raw.lastIndexOf(' ', 165)).replace(/[.,;:\s]+$/, '') + '…' : raw;
        this.els.briefingBossLore.textContent = `${cut} · WEAKNESS: ${dos.weakness}`;
      } else {
        this.els.briefingBossLore.textContent = '';
      }
    }

    if (!isCoop && s.choices && s.choices.length) {
      this.sectorChoice = s.choices[0].id;
      this.els.briefingChoice.classList.remove('hidden');
      this.els.briefingChoice.innerHTML = s.choices.map((chItem, i) => `
        <button class="choice-btn ${i === 0 ? 'active' : ''}" data-choice="${chItem.id}">
          <strong>${chItem.label}</strong>${chItem.desc}
        </button>
      `).join('');
      this.els.briefingChoice.querySelectorAll('.choice-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.sectorChoice = btn.dataset.choice;
          this.els.briefingChoice.querySelectorAll('.choice-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.audio.playLockOn();
        });
      });
    } else {
      this.sectorChoice = null;
      this.els.briefingChoice.classList.add('hidden');
    }
    this.els.missionScreen.classList.remove('hidden');
    this.intelUI.briefing();
  }

  _beginMission() {
    this.audio.unlock(); this.tracks.unlock();
    this.els.missionScreen.classList.add('hidden');
    this.state = 'playing'; this.shell.classList.add('playing');
    this.tracks.stop();
    if (this.sectorChoice === 'fortify') {
      this.player.shield = this.player.maxShield; this.player.hull = this.player.maxHull; this.runCredits += 150;
    } else if (this.sectorChoice === 'ambush') {
      this.player.hyper = 100;
    } else if (this.sectorChoice === 'convoy') {
      this.runCredits += 400;
    }
    if (this.gameMode === 'coop') {
      this._awardMedal('squad_pact');
      this._spawnDoubleBoss();
    } else if (this.gameMode === 'bossrush' && !this.bossActive) {
      this._spawnBoss();
    }
    this._startTutorial();
  }

  toggleMute() { this.audio.unlock(); this.tracks.unlock(); this.audio.setMuted(!this.audio.muted); this._syncOptionLabels(); }
  toggleMusic() { this.audio.unlock(); this.tracks.unlock(); this.audio.setMusicMuted(!this.audio.musicMuted); this.tracks.setMuted(this.audio.musicMuted); this._syncOptionLabels(); }
  toggleCamera() { this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase'; this._syncOptionLabels(); }

  startGame() {
    this.audio.unlock(); this.tracks.unlock();
    this.shell.classList.remove('playing');
    this.els.hangar.classList.add('hidden'); this.els.pause.classList.add('hidden');
    this.els.debrief.classList.add('hidden'); this.els.introScreen.classList.add('hidden');
    this.els.helpScreen.classList.add('hidden'); this.els.flightHud.classList.remove('hidden');
    this.els.bossBanner.classList.add('hidden');
    if (this.els.bossBanner2) this.els.bossBanner2.classList.add('hidden');
    if (this.els.squadHud) this.els.squadHud.classList.toggle('hidden', this.gameMode !== 'coop');
    if (this.els.touchCoopActions) this.els.touchCoopActions.classList.toggle('hidden', !(this.isTouchDevice && this.gameMode === 'coop'));
    if (this.els.downedBanner) this.els.downedBanner.classList.add('hidden');

    if (this.gameMode === 'daily' && this.dailyMod.wpn) this.activeWeapon = this.dailyMod.wpn;

    this.player = this._createPlayer();
    this.enemies = []; this.bullets = []; this.enemyBullets = []; this.missiles = [];
    this.gates = []; this.hazards = []; this.pickups = []; this.shards = []; this.shockwaves = [];
    this.score = 0; this.runCredits = 0; this.runXp = 0; this.kills = 0;
    this.runRings = 0; this.runAsteroids = 0; this.runEmps = 0; this.runChallengesDone = 0;
    this.combo = 1.0; this.maxCombo = 1.0; this.comboTimer = 0;
    this.bossActive = false; this.bossEntity = null; this.bossEntity2 = null;
    this.hyperTime = 0; this.rapidTime = 0;
    this.teamDomeTime = 0; this.teamOverdriveTime = 0; this.linkBeamTime = 0;
    this.linkCd = 0; this.domeCd = 0; this.pulseCd = 0;
    this.downedTime = 0; this.aiReviveUsed = false;
    this.bossSyncTimer = 0; this.appliedBossSeq = 0;
    this.spawnTimer = 1.0; this.gateTimer = 3.2; this.hazardTimer = 3.8;
    this.lockedTarget = null;
    this.els.weapon.textContent = WEAPONS[this.activeWeapon].label;

    const initialSector = (this.gameMode === 'daily' || this.gameMode === 'bossrush' || this.gameMode === 'coop') ? 0 : this.startSector;
    this.intel.begin({ mode: this.gameMode, ship: this.selectedShip, transport: this.coop.transport, sector: initialSector });
    if (this.gameMode !== 'coop') {
      this.profile.lastRun = {
        ship: this.selectedShip,
        livery: this.profile.livery,
        mode: this.gameMode,
        diff: this.difficulty,
        sector: initialSector
      };
      this._saveProfile();
    }
    this.sectorElapsed = 0;
    this._syncCoopStatusUI(this.coop.getStatusText());
    this._enterSector(initialSector, false, true);
  }

  _enterSector(idx, playWarp = true, showBriefing = true) {
    this.sectorIndex = idx; this.sectorProgress = 0;
    this.intel.sector(idx);
    this.sectorKills = 0; this.sectorRings = 0; this.sectorAsteroids = 0; this.sectorEmps = 0;
    this.sectorChronos = 0; this.sectorDeflects = 0; this.sectorCrits = 0; this.sectorLinks = 0; this.sectorSyncs = 0;
    this.challengeDone = false;
    const isCoop = this.gameMode === 'coop';
    const raid = COOP_MISSIONS.find((r) => r.id === this.selectedRaidId) || COOP_MISSIONS[0];
    const s = isCoop ? raid : SECTORS[idx % SECTORS.length];
    this.engine.theme.fogColor = [...s.fogColor]; this.engine.theme.keyColor = [...s.keyColor];
    this.engine.theme.rimColor = [...s.rimColor]; this.engine.theme.starColor = [...s.starColor];
    this.audio.setTrack(idx);
    this.els.sector.textContent = s.name;
    this.els.objective.textContent = this.gameMode === 'bossrush' ? 'OBJ: BOSS RUSH GAUNTLET' : s.objective;
    this._updateChallengeChip();
    this._showComms(s.char, isCoop ? raid.story : s.text, 6.4);
    if (playWarp) { this.warpFlash = 1.0; this.audio.playWarp(); }
    if (showBriefing) this._showMissionBriefing(idx);
    else this.tracks.stop();
  }

  _updateChallengeChip() {
    const isCoop = this.gameMode === 'coop';
    const raid = COOP_MISSIONS.find((r) => r.id === this.selectedRaidId) || COOP_MISSIONS[0];
    const ch = isCoop ? raid.challenge : SECTORS[this.sectorIndex % SECTORS.length].challenge;
    const cur =
      ch.kind === 'kills' ? this.sectorKills :
      ch.kind === 'rings' ? this.sectorRings :
      ch.kind === 'asteroids' ? this.sectorAsteroids :
      ch.kind === 'emp' ? this.sectorEmps :
      ch.kind === 'chrono' ? this.sectorChronos :
      ch.kind === 'deflect' ? this.sectorDeflects :
      ch.kind === 'crit' ? this.sectorCrits :
      ch.kind === 'combo' ? Math.floor(this.maxCombo) :
      ch.kind === 'link' ? this.sectorLinks :
      ch.kind === 'sync' ? this.sectorSyncs : 0;
    if (!this.challengeDone && cur >= ch.goal) {
      this.challengeDone = true; this.runChallengesDone += 1;
      const bonus = Math.round(ch.reward * DIFFICULTIES[this.difficulty].rewardMult);
      this.runCredits += bonus; this.runXp += 160;
      this._showToast('CHALLENGE COMPLETE', `+${bonus} CR · +160 XP`);
      this.audio.playReward();
    }
    this.els.challenge.textContent = this.challengeDone ? `✓ ${ch.label} (+${ch.reward} CR)` : `CHALLENGE: ${ch.label} (${Math.min(cur, ch.goal)}/${ch.goal})`;
    this.els.challenge.className = this.challengeDone ? 'challenge-chip done' : 'challenge-chip';
  }

  returnToHangar() {
    this.intel.abandon(); this.intelUI.close();
    this.state = 'hangar'; this.shell.classList.remove('playing');
    this.els.flightHud.classList.add('hidden'); this.els.pause.classList.add('hidden');
    this.els.debrief.classList.add('hidden'); this.els.missionScreen.classList.add('hidden');
    if (this.els.bossBanner2) this.els.bossBanner2.classList.add('hidden');
    if (this.els.squadHud) this.els.squadHud.classList.add('hidden');
    if (this.els.touchCoopActions) this.els.touchCoopActions.classList.add('hidden');
    if (this.els.downedBanner) this.els.downedBanner.classList.add('hidden');
    this.downedTime = 0;
    this.els.hangar.classList.remove('hidden'); this.audio.updateEngine(false, 0);
    this.tracks.playScene('landing');
    this._syncQuickLaunch();
    this._syncSectorBest();
    this._renderModules(); this._renderUpgrades(); this._renderLiveries(); this._renderBossDossiers(); this._renderMedals(); this._renderLeaderboard(); this._syncEclipseCard();
  }

  togglePause(force) {
    const p = force !== undefined ? force : this.state === 'playing';
    if (!p && this.engine.contextLost) return;
    this._clearInputs();
    if (p && this.state === 'playing') { this.state = 'paused'; this.shell.classList.remove('playing'); this.els.pause.classList.remove('hidden'); this.audio.updateEngine(false, 0); this.tracks.playScene('pause'); }
    else if (!p && this.state === 'paused') { this.state = 'playing'; this.shell.classList.add('playing'); this.els.pause.classList.add('hidden'); this.tracks.stop(); }
  }

  _endGame(victory = false) {
    if (this.state === 'debrief') return;
    this.state = 'debrief'; this.shell.classList.remove('playing');
    this.els.flightHud.classList.add('hidden'); this.els.debrief.classList.remove('hidden');
    if (this.els.bossBanner2) this.els.bossBanner2.classList.add('hidden');
    if (this.els.squadHud) this.els.squadHud.classList.add('hidden');
    this.audio.updateEngine(false, 0);
    this.tracks.playScene('debrief');
    if (!victory) this.audio.playExplosion(1.6); else this.audio.playReward();

    const dailyMult = this.gameMode === 'daily' ? this.dailyMod.mult : 1.0;
    const magBase = this.profile.modules.magnetMod?.owned && this.profile.modules.magnetMod?.active ? 1.25 : 1.0;
    const salvageMult = 1 + (this.profile.upgrades.salvage || 0) * 0.15;
    const magMult = magBase * salvageMult;
    const mult = DIFFICULTIES[this.difficulty].rewardMult * dailyMult * magMult;
    const finalScore = Math.floor(this.score * DIFFICULTIES[this.difficulty].rewardMult);
    const earnedCr = Math.floor(this.runCredits * magMult + (victory ? 1200 * mult : 0));
    const earnedXp = Math.floor(this.runXp + this.kills * 18 + (victory ? 800 : 80));
    this.profile.credits += earnedCr; this.profile.xp += earnedXp;
    const enhancedSortie = this.intel.run?.enhanced === true;
    if (!enhancedSortie) {
      this.profile.scores.push({ score: finalScore, ship: SHIP_SPECS[this.selectedShip].name, diff: this.difficulty });
      this.profile.scores.sort((a, b) => b.score - a.score);
      this.profile.scores = this.profile.scores.slice(0, 5);
    }
    const intelReport = this.intel.finish({ victory, score: finalScore, rings: this.runRings });
    this.intelUI.debrief(intelReport);
    this._saveProfile();
    if (this.els.downedBanner) this.els.downedBanner.classList.add('hidden');
    this.downedTime = 0;
    if (!enhancedSortie && finalScore > 0 && typeof fetch === 'function') {
      const sess = this._loadCloudSession();
      const headers = { 'Content-Type': 'application/json' };
      if (sess?.token) headers.Authorization = `Bearer ${sess.token}`;
      fetch('/api/leaderboard', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          callsign: this._getActivePilot()?.callsign || 'VANGUARD',
          ship: SHIP_SPECS[this.selectedShip].name,
          diff: this.difficulty,
          mode: this.gameMode,
          sector: this.sectorIndex + 1,
          score: finalScore
        })
      }).catch(() => {});
    }

    const grade = victory || finalScore >= 18000 ? 'S' : finalScore >= 9000 ? 'A' : finalScore >= 3500 ? 'B' : 'C';
    this.els.debriefGrade.textContent = grade;
    const isCoopWin = victory && this.gameMode === 'coop';
    this.els.debriefKicker.textContent = isCoopWin
      ? 'DOUBLE BOSS RAID // VICTORY'
      : victory ? 'OPERATION: HELIOS BREACH // VICTORY' : 'HULL CRITICAL // TELEMETRY LOGGED';
    this.els.debriefTitle.textContent = isCoopWin
      ? 'TWIN BOSSES ELIMINATED'
      : victory ? 'HELIOS RING SECURED' : 'SORTIE TERMINATED';
    this.els.debriefStory.textContent = isCoopWin
      ? 'Commander Vera: "Phenomenal squadron synergy! Twin Breaker reward and boss dossiers logged!"'
      : victory
        ? 'Commander Vera: "Incredible flying! Check AUTO TOOLS, Upgrades & your new Medals!"'
        : 'Dr. Soren: "Emergency warp saved your ship! Spend your Salvage Credits on Auto-Aim, Missiles & Shields!"';
    this.els.debriefScore.textContent = finalScore.toLocaleString();
    this.els.debriefCredits.textContent = `+${earnedCr.toLocaleString()} CR`;
    this.els.debriefXp.textContent = `+${earnedXp.toLocaleString()} XP`;
    this.els.debriefKills.textContent = String(this.kills);
  }

  _renderLeaderboard() {
    const list = this.profile.scores || [];
    this.els.leaderboard.innerHTML = list.length
      ? list.map((it, i) => `<li><span>#${i + 1} ${it.ship}</span><strong>${it.score.toLocaleString()}</strong></li>`).join('')
      : '<li><span>NO SORTIES LOGGED</span><strong>—</strong></li>';
    if (typeof fetch === 'function') {
      fetch('/api/leaderboard').then((r) => r.ok ? r.json() : null).then((data) => {
        if (data && data.mode === 'neon' && Array.isArray(data.scores) && data.scores.length) {
          this.els.leaderboard.innerHTML = data.scores.slice(0, 5)
            .map((it, i) => `<li><span>#${i + 1} ${String(it.callsign || '').replace(/[<>&]/g, '')} · ${String(it.ship || '').replace(/[<>&]/g, '')}</span><strong>${Number(it.score || 0).toLocaleString()}</strong></li>`)
            .join('');
        }
      }).catch(() => {});
    }
  }

  _triggerBarrelRoll() {
    if (this.player.rollCd > 0) return;
    this.player.rollCd = Math.max(0.85, 2.6 - (this.profile.upgrades.roll || 0) * 0.35);
    this.player.barrelRollTime = 0.48; this.player.invuln = 0.58;
    this.audio.playBarrelRoll(); this._haptic(20);
  }

  _fireEMP() {
    if (this.player.empCd > 0) return;
    this.player.empCd = Math.max(5.0, 12.0 - (this.profile.upgrades.emp || 0) * 1.5);
    this.empFlash = 1.0; this.screenShake = 0.85;
    this.audio.playEMP(); this._haptic([35, 25, 45]);
    const cleared = this.enemyBullets.length;
    this.enemyBullets = [];
    if (cleared > 0) { this.score += cleared * 120 * this.combo; this.runCredits += cleared * 8; }
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hp -= e.isBoss ? 115 : 95;
      e.fireCd = Math.max(e.fireCd, 2.8);
      this._spawnExplosion(e.x, e.y, e.z, [0.22, 0.92, 1.0], 8, 0.7);
      if (e.hp <= 0) this._destroyEnemy(i);
    }
    this.sectorEmps += 1; this.runEmps += 1;
    this._updateChallengeChip(); this._awardMedal('emp_specialist');
  }

  _fireHyperBeam() {
    if (this.player.hyper < 100) return;
    this.player.hyper = 0; this.hyperTime = 1.0; this.screenShake = 0.9;
    this.audio.playHyperBeam(); this._haptic([60, 20, 80]);
    this._awardMedal('hyper_user');
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (Math.abs(e.x - this.player.x) < 12) {
        e.hp -= e.isBoss ? 220 : 999;
        this._spawnExplosion(e.x, e.y, e.z, [0.35, 1.0, 0.85], 12, 1.1);
        if (e.hp <= 0) this._destroyEnemy(i);
      }
    }
  }

  _fireChronoField() {
    if (this.player.chronoCd > 0) return;
    const lv = this.profile.upgrades.chrono || 0;
    this.player.chronoCd = Math.max(7.0, 16.0 - lv * 2.0);
    this.chronoTime = 4.0 + lv * 0.6;
    this._spawnPopup(this.player.x, this.player.y + 2.0, this.player.z, 'CHRONO FIELD!', '#38bdf8');
    this.sectorChronos += 1;
    this._updateChallengeChip();
    this.audio.playEMP(); this._haptic(25);
    this._awardMedal('chrono_master');
  }

  _firePrimary() {
    const wpn = WEAPONS[this.activeWeapon];
    if (this.player.fireCd > 0) return;
    const odActive = this.profile.modules.overdriveCore?.owned && this.profile.modules.overdriveCore?.active && this.combo >= 2.5;
    const teamOd = this.teamOverdriveTime > 0 ? 0.65 : 1.0;
    this.player.fireCd = (this.rapidTime > 0 ? wpn.rate * 0.52 : wpn.rate) * (odActive ? 0.77 : 1.0) * teamOd;
    const choiceMult = this.sectorChoice === 'overclock' ? 1.3 : 1.0;
    const dailyMult = this.gameMode === 'daily' && this.dailyMod.dmgMult ? this.dailyMod.dmgMult : 1.0;
    const dmgMult = (1 + (this.profile.upgrades.weapon || 0) * 0.15) * choiceMult * dailyMult;

    // Auto-Aim Gimbal Module!
    let targetX, targetY, targetZ = -105;
    const autoAimActive = this.profile.modules.autoAim?.owned && this.profile.modules.autoAim?.active;
    if (autoAimActive && this.enemies.length) {
      let nearest = null, bestScore = 1e9;
      for (const e of this.enemies) {
        if (e.z > -4 || e.z < -260) continue;
        const sc = Math.hypot(e.x - this.player.x, e.y - this.player.y) + (-e.z) * 0.12;
        if (sc < bestScore) { bestScore = sc; nearest = e; }
      }
      if (nearest) {
        targetX = nearest.x; targetY = nearest.y; targetZ = nearest.z;
        const pr = this.engine.projectToScreen([nearest.x, nearest.y, nearest.z]);
        if (pr.visible) { this.mouse.x += (pr.x - this.mouse.x) * 0.35; this.mouse.y += (pr.y - this.mouse.y) * 0.35; }
      }
    }
    if (targetX === undefined) {
      const nx = (this.mouse.x / window.innerWidth) * 2 - 1;
      const ny = -(this.mouse.y / window.innerHeight) * 2 + 1;
      targetX = nx * 42; targetY = ny * 26;
    }

    const spawnBolt = (ox, oy, spreadX = 0) => {
      this.intel.shot(wpn.id);
      const dx = targetX + spreadX - (this.player.x + ox), dy = targetY - (this.player.y + oy), dz = targetZ - this.player.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      this.bullets.push({
        x: this.player.x + ox, y: this.player.y + oy, z: this.player.z - 1.6,
        vx: (dx / len) * wpn.spd, vy: (dy / len) * wpn.spd, vz: (dz / len) * wpn.spd,
        dmg: wpn.dmg * dmgMult, pierce: wpn.pierce, color: wpn.color, life: 1.5, wpnId: wpn.id, intelPrimary: true, intelHit: false
      });
    };

    if (wpn.id === 'twin') { spawnBolt(-1.7, -0.1); spawnBolt(1.7, -0.1); this.audio.playLaser(1 + Math.random() * 0.08); }
    else if (wpn.id === 'spread') { spawnBolt(-1.2, 0, -5); spawnBolt(0, 0.2, 0); spawnBolt(1.2, 0, 5); this.audio.playLaser(0.76); }
    else if (wpn.id === 'nova') { spawnBolt(-1.0, 0, -1.8); spawnBolt(1.0, 0, 1.8); this.audio.playNova(); }
    else if (wpn.id === 'arc') { spawnBolt(-1.5, 0.1, -0.6); spawnBolt(1.5, 0.1, 0.6); this.audio.playLaser(1.38); }
    else if (wpn.id === 'vortex') { spawnBolt(0, 0, 0); this.audio.playNova(); }
    else { spawnBolt(0, 0, 0); this.audio.playRailgun(); }
  }

  _fireMissiles() {
    if (this.player.missileCd > 0) return;
    const spec = SHIP_SPECS[this.selectedShip];
    const count = spec.missiles + (this.profile.upgrades.missileCap || 0);
    this.player.missileCd = Math.max(1.5, 4.2 - (this.profile.upgrades.missile || 0) * 0.5);
    this.audio.playMissile();
    const targets = this.enemies.filter((e) => e.z < -8 && e.z > -270);
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.missiles.push({
        x: this.player.x + side * (1.2 + (i % 3) * 0.45), y: this.player.y - 0.35, z: this.player.z - 1.0,
        vx: side * 14, vy: 6 - (i % 3) * 2, vz: -75,
        target: this.lockedTarget || targets[i % Math.max(1, targets.length)] || null, life: 4.0
      });
    }
  }

  _spawnPickup(x, y, z) {
    if (Math.random() > 0.38) return;
    const kinds = ['repair', 'shield', 'rapid', 'salvage'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    this.pickups.push({ kind, x, y, z, life: 9.0 });
  }

  _spawnExplosion(x, y, z, color, count = 14, scale = 1.0) {
    const mult = this.engine.gfxQuality === 'low' ? 0.55 : 1.0;
    const n = Math.max(3, Math.round(count * mult));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.5) * Math.PI;
      const spd = (12 + Math.random() * 28) * scale;
      this.shards.push({
        x, y, z, vx: Math.cos(a) * Math.cos(b) * spd, vy: Math.sin(b) * spd, vz: Math.sin(a) * Math.cos(b) * spd + 18,
        rx: Math.random() * 6, ry: Math.random() * 6, scale: (0.35 + Math.random() * 0.65) * scale, color, life: 0.45 + Math.random() * 0.5
      });
    }
    const pr = this.engine.projectToScreen([x, y, z]);
    if (pr.visible && scale >= 0.85) this.shockwaves.push({ x: pr.x, y: pr.y, r: 8, maxR: 55 * scale, life: 1.0 });
  }

  _spawnEnemy() {
    const d = DIFFICULTIES[this.difficulty];
    const diff = (1 + this.sectorIndex * 0.22) * d.enemyHp;
    if (Math.random() < 0.7) {
      this.enemies.push({
        id: this.nextId++, type: 'vanguard', isBoss: false,
        x: (Math.random() - 0.5) * 38, y: (Math.random() - 0.5) * 20, z: -290,
        baseX: (Math.random() - 0.5) * 32, phase: Math.random() * 6.28,
        hp: Math.round(32 * diff), maxHp: Math.round(32 * diff), radius: 2.6, fireCd: 1 + Math.random() * 1.4, speed: (44 + this.sectorIndex * 5) * d.enemySpd
      });
    } else {
      this.enemies.push({
        id: this.nextId++, type: 'turret', isBoss: false,
        x: (Math.random() - 0.5) * 34, y: (Math.random() - 0.5) * 18, z: -310,
        phase: Math.random() * 6.28, hp: Math.round(70 * diff), maxHp: Math.round(70 * diff),
        radius: 3.1, fireCd: 0.8 + Math.random(), speed: (28 + this.sectorIndex * 4) * d.enemySpd
      });
    }
    const index = this.enemies.length - 1;
    this.enemies[index] = this.intel.adaptEnemy(this.enemies[index], this.gameMode, this.coop.transport);
  }

  _spawnHazard() {
    const s = SECTORS[this.sectorIndex % SECTORS.length];
    if (!s.hazards.length) return;
    const kind = s.hazards[Math.floor(Math.random() * s.hazards.length)];
    if (kind === 'asteroid') this.hazards.push({ kind: 'asteroid', x: (Math.random() - 0.5) * 38, y: (Math.random() - 0.5) * 20, z: -310, rx: Math.random() * 6, ry: Math.random() * 6, hp: 38, radius: 3.2 });
    else this.hazards.push({ kind: 'laser', x: 0, y: (Math.random() - 0.5) * 16, z: -320, phase: Math.random() * 6.28 });
  }

  _spawnBoss() {
    const s = SECTORS[this.sectorIndex % SECTORS.length];
    const d = DIFFICULTIES[this.difficulty];
    const loopMult = 1 + Math.floor(this.sectorIndex / SECTORS.length) * 0.45;
    this.bossActive = true;
    const hp = Math.round(s.bossHp * loopMult * d.enemyHp);
    const radiusMap = { turret: 4.5, carrier: 6.2, cruiser: 7.4, leviathan: 7.8, nexus: 7.2, sovereign: 9.2 };
    const dossierId = SECTOR_BOSS_DOSSIER_IDS[this.sectorIndex % SECTOR_BOSS_DOSSIER_IDS.length];
    this.bossEntity = { id: this.nextId++, type: s.bossType, isBoss: true, bossSlot: 'A', dossierId, x: 0, y: 2, z: -260, targetZ: -86, phase: 0, hp, maxHp: hp, radius: radiusMap[s.bossType] || 7.0, fireCd: 1.1, spawnMinionCd: 5.0 };
    this.enemies.push(this.bossEntity);
    this.els.bossTitle.textContent = s.bossName;
    this.els.bossBanner.classList.remove('hidden');
    if (this.els.bossBanner2) this.els.bossBanner2.classList.add('hidden');
    this._showComms(s.bossChar, s.bossLine, 6.2);
    this.audio.playBossAlert();
    if (this.audio.playBossSting) this.audio.playBossSting();
    this.tracks.stop();
  }

  _spawnDoubleBoss() {
    const raid = COOP_MISSIONS.find((r) => r.id === this.selectedRaidId) || COOP_MISSIONS[0];
    const d = DIFFICULTIES[this.difficulty];
    const radiusMap = { turret: 4.8, carrier: 6.4, cruiser: 7.5, leviathan: 7.8, nexus: 7.2, sovereign: 9.2 };
    this.bossActive = true;
    const hpA = Math.round(raid.bossA.hp * d.enemyHp);
    const hpB = Math.round(raid.bossB.hp * d.enemyHp);
    this.bossEntity = {
      id: this.nextId++, type: raid.bossA.type, isBoss: true, bossSlot: 'A', lane: -12,
      dossierId: raid.bossA.dossierId, x: -12, y: 2, z: -240, targetZ: -88, phase: 0,
      hp: hpA, maxHp: hpA, radius: radiusMap[raid.bossA.type] || 7.0, fireCd: 1.2, spawnMinionCd: 6.5
    };
    this.bossEntity2 = {
      id: this.nextId++, type: raid.bossB.type, isBoss: true, bossSlot: 'B', lane: 12,
      dossierId: raid.bossB.dossierId, x: 12, y: 2, z: -255, targetZ: -88, phase: Math.PI,
      hp: hpB, maxHp: hpB, radius: radiusMap[raid.bossB.type] || 7.0, fireCd: 1.5, spawnMinionCd: 7.5
    };
    this.enemies.push(this.bossEntity, this.bossEntity2);
    this.els.bossTitle.textContent = `ALPHA // ${raid.bossA.name}`;
    this.els.bossBanner.classList.remove('hidden');
    if (this.els.bossTitle2 && this.els.bossBanner2) {
      this.els.bossTitle2.textContent = `OMEGA // ${raid.bossB.name}`;
      this.els.bossBanner2.classList.remove('hidden');
    }
    this._showComms(raid.char, `DOUBLE BOSS ALERT: ${raid.bossA.name} & ${raid.bossB.name}! Use Squad Link [U] & Aegis Dome [I]!`, 6.5);
    this.audio.playBossAlert();
    if (this.audio.playBossSting) this.audio.playBossSting();
    this.tracks.stop();
  }

  _pollGamepad() { return readGamepad(navigator); }

  _update(dt) {
    this.time += dt;
    if (this.hitStop > 0) { this.hitStop -= dt; return; }
    if (this.commsTimer > 0) { this.commsTimer -= dt; if (this.commsTimer <= 0) this.els.commsBox.classList.add('hidden'); }
    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) this.els.rewardToast.classList.add('hidden'); }
    this.warpFlash = Math.max(0, this.warpFlash - dt * 1.4);
    this.empFlash = Math.max(0, this.empFlash - dt * 2.2);
    this.hyperTime = Math.max(0, this.hyperTime - dt);
    this.rapidTime = Math.max(0, this.rapidTime - dt);

    if (this.state !== 'playing') {
      const drift = this.state === 'hangar' ? 28 : 0;
      this.starZ = (this.starZ + drift * dt) % 420;
      for (const r of this.ribs) { r.z += drift * dt; if (r.z > 25) r.z -= 14 * 28; }
      const helpOpen = this.els.helpScreen && !this.els.helpScreen.classList.contains('hidden');
      const introOpen = this.els.introScreen && !this.els.introScreen.classList.contains('hidden');
      const coopOpen = this.els.coopScreen && !this.els.coopScreen.classList.contains('hidden');
      if (this.coop && (coopOpen || this.coop.roomCode)) {
        this.coop.tick(dt, { callsign: this._getActivePilot()?.callsign || 'VANGUARD', x: 0, y: 0, z: 0, hullPct: 100, shieldPct: 100 }, coopOpen);
      }
      if (helpOpen || introOpen || this.state === 'briefing') {
        this.audio.tickHangarMusic(dt, true);
      }
      return;
    }

    if (this.teamDomeTime > 0) this.teamDomeTime = Math.max(0, this.teamDomeTime - dt);
    if (this.teamOverdriveTime > 0) this.teamOverdriveTime = Math.max(0, this.teamOverdriveTime - dt);
    if (this.linkBeamTime > 0) this.linkBeamTime = Math.max(0, this.linkBeamTime - dt);
    this.linkCd = Math.max(0, this.linkCd - dt);
    this.domeCd = Math.max(0, this.domeCd - dt);
    this.pulseCd = Math.max(0, this.pulseCd - dt);

    const p = this.player;
    const spec = SHIP_SPECS[this.selectedShip];
    const gp = this.frameGamepad;
    if (gp) {
      const sens = this.profile.settings.sens || 1.0;
      if (Math.abs(gp.rx) > 0 || Math.abs(gp.ry) > 0) {
        this.mouse.x = Math.max(0, Math.min(window.innerWidth, this.mouse.x + gp.rx * 680 * sens * dt));
        this.mouse.y = Math.max(0, Math.min(window.innerHeight, this.mouse.y + gp.ry * 520 * sens * dt));
      }
      if (gp.missile) this._fireMissiles();
      if (gp.roll) this._triggerBarrelRoll();
      if (gp.emp) this._fireEMP();
    }

    // Shield regen & Nanite Hull auto-repair
    if (p.shieldDelay > 0) p.shieldDelay -= dt;
    else {
      const regenMult = 1 + (this.profile.upgrades.shieldBoost || 0) * 0.2;
      p.shield = Math.min(p.maxShield, p.shield + (8 + (this.profile.upgrades.shield || 0) * 3) * regenMult * dt);
    }
    if (this.profile.upgrades.nanites > 0 && p.hull < p.maxHull) {
      p.hull = Math.min(p.maxHull, p.hull + this.profile.upgrades.nanites * 1.4 * dt);
    }

    // Auto-Homing Missile Pod Module!
    const autoMsl = this.profile.modules.autoMissile?.owned && this.profile.modules.autoMissile?.active;
    if (autoMsl && p.missileCd <= 0 && this.enemies.some((e) => e.z < -12 && e.z > -250)) {
      this._fireMissiles();
    }

    // Wingman AI Escort!
    this.aegisTimer = Math.max(0, this.aegisTimer - dt);
    if (this.profile.modules.wingman?.owned && this.profile.modules.wingman?.active) {
      this.wingmanTimer -= dt;
      if (this.wingmanTimer <= 0 && this.enemies.length) {
        this.wingmanTimer = 0.55;
        const t = this.intel.target(this.enemies, p, this.enemies[0], this.gameMode, this.coop.transport, this.lockedTarget);
        const wx = p.x + 4.8, wy = p.y + 0.8, wz = p.z + 1.2;
        const dx = t.x - wx, dy = t.y - wy, dz = t.z - wz, l = Math.hypot(dx, dy, dz) || 1;
        this.bullets.push({ x: wx, y: wy, z: wz - 1.5, vx: (dx / l) * 230, vy: (dy / l) * 230, vz: (dz / l) * 230, dmg: 14, pierce: false, color: [0.22, 0.95, 0.6], life: 1.4 });
      }
    }

    // Interceptor Drone Swarm Module!
    if (this.profile.modules.droneSwarm?.owned && this.profile.modules.droneSwarm?.active) {
      this.droneTimer -= dt;
      if (this.droneTimer <= 0 && this.enemies.length) {
        this.droneTimer = 3.5;
        const target = this.enemies[0];
        this.missiles.push({ x: p.x - 2.4, y: p.y + 1.2, z: p.z, vx: -12, vy: 8, vz: -125, dmg: 34, target, life: 3.5 });
        this.missiles.push({ x: p.x + 2.4, y: p.y + 1.2, z: p.z, vx: 12, vy: 8, vz: -125, dmg: 34, target, life: 3.5 });
      }
    }

    if (this.chronoTime > 0) this.chronoTime = Math.max(0, this.chronoTime - dt);

    const wantsBoost = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchState.boosting || gp?.boost);
    const boostRecharge = 14 * (1 + (this.profile.upgrades.boost || 0) * 0.2);
    if (wantsBoost && p.boost > 2) { p.boosting = true; p.boost = Math.max(0, p.boost - 30 * dt); }
    else { p.boosting = false; p.boost = Math.min(100, p.boost + boostRecharge * dt); }

    const forwardSpeed = (p.boosting ? 118 : 66) + this.sectorIndex * 6 + this.warpFlash * 110;
    this.starZ = (this.starZ + forwardSpeed * 1.65 * dt) % 420;
    this.audio.updateEngine(true, p.boosting ? 1.0 : 0.2);
    const musicMode = this.gameMode === 'coop' ? (this.bossActive ? 'doubleboss' : 'raid') : 'normal';
    this.audio.tickMusic(dt, true, this.bossActive, musicMode);

    if (this.gameMode === 'coop' && this.coop) {
      if (this.downedTime > 0) {
        this.downedTime = Math.max(0, this.downedTime - dt);
        if (this.els.downedTimer) {
          this.els.downedTimer.textContent = `${this.downedTime.toFixed(1)}s · ${this.coop.transport === 'ai' ? 'LT. WRAITH INBOUND...' : 'AWAITING SQUAD PULSE [O]'}`;
        }
        if (this.coop.transport === 'ai' && !this.aiReviveUsed && this.downedTime <= 6.5) {
          this.aiReviveUsed = true;
          this._reviveLocalPlayer('LT. WRAITH');
        } else if (this.downedTime <= 0) {
          this._endGame(false);
          return;
        }
      }
      if (this.coop.transport === 'ai') {
        this.aiMate.x = Math.sin(this.time * 0.9) * 14 + 4;
        this.aiMate.y = Math.cos(this.time * 1.1) * 4 + 1;
        this.aiMate.roll = -Math.cos(this.time * 0.9) * 0.35;
        if (this.intel.active(this.gameMode, this.coop.transport)) {
          const defensive = p.hull / p.maxHull < 0.45;
          this.aiMate.x = Math.max(-22, Math.min(22, p.x + (defensive ? 3.5 : 7)));
          this.aiMate.y = Math.max(-12, Math.min(12, p.y + (defensive ? 1 : 2)));
          this.intel.run.modified = true;
        }
        this.aiMate.fireCd -= dt;
        if (this.aiMate.fireCd <= 0 && this.enemies.length) {
          this.aiMate.fireCd = 0.7;
          const t = this.intel.target(this.enemies, p, this.bossEntity2 || this.bossEntity || this.enemies[0], this.gameMode, this.coop.transport, this.lockedTarget);
          const dx = t.x - this.aiMate.x, dy = t.y - this.aiMate.y, dz = t.z - this.aiMate.z, l = Math.hypot(dx, dy, dz) || 1;
          this.bullets.push({ x: this.aiMate.x, y: this.aiMate.y, z: this.aiMate.z - 1.5, vx: (dx / l) * 235, vy: (dy / l) * 235, vz: (dz / l) * 235, dmg: 18, pierce: false, color: [0.35, 1.0, 0.75], life: 1.4, fromPeer: true });
          if (t.isBoss) this.lastPeerBossHitAt = this.time;
        }
        this.coop.peer = { callsign: 'LT. WRAITH [AI]', ship: 'phantom', x: this.aiMate.x, y: this.aiMate.y, z: 0, roll: this.aiMate.roll, hullPct: 92, shieldPct: 88 };
      }
      if (this.coop.role === 'host' && this.bossActive) {
        this.bossSyncTimer -= dt;
        if (this.bossSyncTimer <= 0) {
          this.bossSyncTimer = 0.45;
          this.coop.setBossState({
            hpA: this.bossEntity?.hp ?? 0,
            maxHpA: this.bossEntity?.maxHp ?? 1,
            hpB: this.bossEntity2?.hp ?? 0,
            maxHpB: this.bossEntity2?.maxHp ?? 1
          });
        }
      }
      this.coop.tick(dt, {
        callsign: this._getActivePilot()?.callsign || 'VANGUARD',
        ship: this.selectedShip,
        x: p.x, y: p.y, z: p.z, roll: p.roll,
        hullPct: Math.round((p.hull / p.maxHull) * 100),
        shieldPct: Math.round((p.shield / p.maxShield) * 100),
        downed: this.downedTime > 0
      }, false);
    }

    let ix = this.touchState.dx + (gp?.lx || 0);
    let iy = this.touchState.dy + (gp?.ly || 0);
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) iy += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) iy -= 1;
    const mag = Math.hypot(ix, iy); if (mag > 1) { ix /= mag; iy /= mag; }

    p.vx += (ix * spec.speed - p.vx) * Math.min(1, dt * 10);
    p.vy += (iy * spec.speed * 0.78 - p.vy) * Math.min(1, dt * 10);
    p.x = Math.max(-23, Math.min(23, p.x + p.vx * dt));
    p.y = Math.max(-12.5, Math.min(12.5, p.y + p.vy * dt));

    if (p.barrelRollTime > 0) { p.barrelRollTime = Math.max(0, p.barrelRollTime - dt); p.roll = (1 - p.barrelRollTime / 0.48) * Math.PI * 2; }
    else p.roll += (-p.vx * 0.022 - p.roll) * Math.min(1, dt * 10);
    p.pitch += (p.vy * 0.015 - p.pitch) * Math.min(1, dt * 10);
    p.yaw += (-p.vx * 0.008 - p.yaw) * Math.min(1, dt * 10);

    p.fireCd = Math.max(0, p.fireCd - dt); p.missileCd = Math.max(0, p.missileCd - dt);
    p.empCd = Math.max(0, p.empCd - dt); p.chronoCd = Math.max(0, p.chronoCd - dt); p.rollCd = Math.max(0, p.rollCd - dt); p.invuln = Math.max(0, p.invuln - dt);

    this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    this.screenShake = Math.max(0, this.screenShake - dt * 4);
    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.combo = 1.0; }

    if (this.mouse.down || this.keys['Space'] || this.touchState.firing || gp?.fire || this.profile.settings.autoFire) this._firePrimary();

    this.score += forwardSpeed * dt * 0.4 * this.combo;
    this.sectorProgress += dt;
    this.sectorElapsed += dt;
    const dynamicEncounter = this.intel.step(dt, p, this.gameMode, this.coop.transport, this.bossActive);
    if (dynamicEncounter === 'supply') {
      this.pickups.push({ kind: p.hull < p.maxHull * .75 ? 'repair' : 'shield', x: p.x, y: p.y, z: -80, life: 9 });
      this._showToast('DYNAMIC ENCOUNTER', 'WRAITH: RESUPPLY RELAY DETECTED');
    } else if (dynamicEncounter && this.enemies.length < 20) {
      this._spawnEnemy();
      if (dynamicEncounter === 'flank' && this.enemies.length < 20) this._spawnEnemy();
      this._showToast('DYNAMIC ENCOUNTER', dynamicEncounter === 'flank' ? 'HOSTILE FLANKING PATROL' : 'ROGUE PATROL INBOUND');
    }

    // Interactive 10-second Sector 01 tutorial progression
    if (this.tutorialStep >= 0) {
      this.tutorialTimer += dt;
      if (this.tutorialStep === 0 && (Math.abs(ix) > 0.2 || Math.abs(iy) > 0.2 || this.tutorialTimer > 3.5)) this._advanceTutorial(0);
      else if (this.tutorialStep === 1 && (this.mouse.down || this.keys['Space'] || this.touchState.firing || this.tutorialTimer > 3.5)) this._advanceTutorial(1);
      else if (this.tutorialStep === 2 && (this.sectorEmps > 0 || this.tutorialTimer > 4.0)) this._advanceTutorial(2);
      else if (this.tutorialStep === 3 && (this.sectorRings > 0 || this.tutorialTimer > 5.0)) this._advanceTutorial(3);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pp = this.popups[i];
      pp.y -= 36 * dt;
      pp.life -= dt * 1.15;
      if (pp.life <= 0) this.popups.splice(i, 1);
    }
    const curSec = SECTORS[this.sectorIndex % SECTORS.length];
    const bossDelay = this.gameMode === 'daily' && this.dailyMod.bossFast ? curSec.duration * 0.55 : curSec.duration;
    if (!this.bossActive && this.sectorProgress >= bossDelay) this._spawnBoss();

    for (const r of this.ribs) { r.z += forwardSpeed * dt; r.rot += dt * 0.14; if (r.z > 25) r.z -= 14 * 28; }

    if (this.gameMode !== 'bossrush') {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) { this._spawnEnemy(); this.spawnTimer = this.bossActive ? 3.0 : Math.max(0.5, 1.38 - this.sectorIndex * 0.11); }
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) { this._spawnHazard(); this.hazardTimer = 2.8; }
    }
    this.gateTimer -= dt;
    if (this.gateTimer <= 0) { this.gates.push({ x: (Math.random() - 0.5) * 26, y: (Math.random() - 0.5) * 13, z: -320, passed: false }); this.gateTimer = 6.2; }

    // Update Pickups (with Magnetic Salvage Drone pull!)
    const pullRange = this.profile.modules.magnetMod?.owned && this.profile.modules.magnetMod?.active ? 28 : 9;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i]; pk.z += forwardSpeed * 0.65 * dt; pk.life -= dt;
      const d = Math.hypot(pk.x - p.x, pk.y - p.y, pk.z - p.z);
      if (d < pullRange) { pk.x += ((p.x - pk.x) / (d || 1)) * 34 * dt; pk.y += ((p.y - pk.y) / (d || 1)) * 34 * dt; }
      if (d < 3.4) {
        if (pk.kind === 'repair') p.hull = Math.min(p.maxHull, p.hull + 28);
        else if (pk.kind === 'shield') p.shield = p.maxShield;
        else if (pk.kind === 'rapid') this.rapidTime = 6.0;
        else this.runCredits += 85;
        this.audio.playPickup();
        this._spawnPopup(pk.x, pk.y, pk.z, pk.kind === 'salvage' ? '+85 CR' : pk.kind.toUpperCase() + '!', '#34d399');
        this._showToast(`PICKUP: ${pk.kind.toUpperCase()}`, pk.kind === 'salvage' ? '+85 CR' : 'SYSTEM BOOSTED');
        this.pickups.splice(i, 1); continue;
      }
      if (pk.life <= 0 || pk.z > 24) this.pickups.splice(i, 1);
    }

    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i]; g.z += forwardSpeed * dt;
      if (!g.passed && Math.abs(g.z - p.z) < 4.5 && Math.hypot(g.x - p.x, g.y - p.y) < 9.5) {
        g.passed = true; p.boost = Math.min(100, p.boost + 42); p.hull = Math.min(p.maxHull, p.hull + 14);
        this.combo = Math.min(12.0, this.combo + 0.5); this.maxCombo = Math.max(this.maxCombo, this.combo);
        const odMult = this.profile.modules.overdriveCore?.owned && this.profile.modules.overdriveCore?.active ? 2.0 : 1.0;
        this.comboTimer = 8.0 * odMult; this.score += 500 * this.combo; this.runCredits += 35;
        this.runRings += 1; this.sectorRings += 1;
        this._spawnPopup(g.x, g.y, g.z, '+500  +35CR', '#22d3ee');
        this.audio.playRingPass(this.combo); this._updateChallengeChip();
        if (this.runRings >= 3) this._awardMedal('ring_master');
        if (this.combo >= 4.0) this._awardMedal('combo_king');
      }
      if (g.z > 28) this.gates.splice(i, 1);
    }

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i]; h.z += forwardSpeed * dt;
      if (h.kind === 'asteroid') {
        h.rx += dt * 1.1; h.ry += dt * 0.8;
        if (Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z) < h.radius + 1.8) {
          this._damagePlayer(22); this._spawnExplosion(h.x, h.y, h.z, [0.7, 0.72, 0.78], 12, 0.9);
          this.hazards.splice(i, 1); continue;
        }
      } else {
        h.y += Math.sin(this.time * 2.2 + h.phase) * 5.0 * dt;
        if (Math.abs(h.z - p.z) < 2.2 && Math.abs(h.y - p.y) < 1.8) this._damagePlayer(18);
      }
      if (h.z > 24) this.hazards.splice(i, 1);
    }

    const hyperGain = 1 + (this.profile.upgrades.overcharge || 0) * 0.25;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.life -= dt;
      let remove = b.life <= 0 || b.z < -340;
      for (let j = this.enemies.length - 1; j >= 0 && !remove; j--) {
        const e = this.enemies[j];
        const hitPad = b.wpnId === 'vortex' ? 2.6 : 1.5;
        if (Math.hypot(b.x - e.x, b.y - e.y, b.z - e.z) < e.radius + hitPad) {
          const baseCrit = (this.profile.upgrades.crit || 0) * 0.12;
          const critChance = this.teamOverdriveTime > 0 ? Math.max(0.4, baseCrit * 2) : baseCrit;
          const isCrit = critChance > 0 && Math.random() < critChance;
          let dealt = isCrit ? b.dmg * 2 : b.dmg;
          if (isCrit) {
            this.sectorCrits += 1;
            this._spawnPopup(e.x, e.y, e.z, 'CRIT!', '#fde047');
            this._updateChallengeChip();
          }
          if (e.isBoss && !b.fromPeer) {
            this.lastLocalBossHitAt = this.time;
            if (this.gameMode === 'coop' && this.time - this.lastPeerBossHitAt < 2.5) {
              dealt *= 1.35;
              this.sectorSyncs += 1;
              this._spawnPopup(e.x, e.y + 1.8, e.z, 'SYNC +35%!', '#34d399');
              this._updateChallengeChip();
            }
            if (this.gameMode === 'coop' && this.coop) {
              this.coop.sendEvent({ type: 'boss_dmg', slot: e.bossSlot || 'A', dmg: Math.round(dealt) });
            }
          }
          if (b.intelPrimary) { this.intel.hit(b.wpnId, Math.min(dealt, Math.max(0, e.hp)), !b.intelHit); b.intelHit = true; }
          e.hp -= dealt;
          if (b.wpnId === 'arc') {
            for (let k = this.enemies.length - 1; k >= 0; k--) {
              const o = this.enemies[k];
              if (o === e) continue;
              if (Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) < 18) {
                const sd = dealt * 0.5;
                o.hp -= sd;
                if (o.isBoss && this.gameMode === 'coop' && this.coop) this.coop.sendEvent({ type: 'boss_dmg', slot: o.bossSlot || 'A', dmg: Math.round(sd) });
                this._spawnPopup(o.x, o.y, o.z, 'ARC!', '#60d5ff');
                this._spawnExplosion(o.x, o.y, o.z, [0.38, 0.82, 1.0], 5, 0.55);
                if (o.hp <= 0) { if (k < j) j--; this._destroyEnemy(k); }
                break;
              }
            }
          } else if (b.wpnId === 'vortex') {
            this._spawnPopup(e.x, e.y, e.z, 'VORTEX!', '#d946ef');
            for (let k = this.enemies.length - 1; k >= 0; k--) {
              const o = this.enemies[k];
              if (o === e) continue;
              if (Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) < 12) {
                const sd = dealt * 0.45;
                o.hp -= sd;
                if (o.isBoss && this.gameMode === 'coop' && this.coop) this.coop.sendEvent({ type: 'boss_dmg', slot: o.bossSlot || 'A', dmg: Math.round(sd) });
                this._spawnExplosion(o.x, o.y, o.z, [0.78, 0.36, 1.0], 5, 0.6);
                if (o.hp <= 0) { if (k < j) j--; this._destroyEnemy(k); }
              }
            }
          }
          this.hitFlash = 1.0; p.hyper = Math.min(100, p.hyper + 2.8 * hyperGain);
          this._spawnExplosion(b.x, b.y, b.z, b.wpnId === 'vortex' ? [0.78, 0.36, 1.0] : [1.0, 0.72, 0.24], 4, 0.45);
          if (!b.pierce) remove = true;
          if (e.hp <= 0 && this.enemies.includes(e)) this._destroyEnemy(this.enemies.indexOf(e));
        }
      }
      for (let k = this.hazards.length - 1; k >= 0 && !remove; k--) {
        const h = this.hazards[k];
        if (h.kind === 'asteroid' && Math.hypot(b.x - h.x, b.y - h.y, b.z - h.z) < h.radius + 1.2) {
          h.hp -= b.dmg; this.hitFlash = 1.0; if (!b.pierce) remove = true;
          if (h.hp <= 0) {
            this.runCredits += 25; this.score += 180 * this.combo; this.runAsteroids += 1; this.sectorAsteroids += 1;
            this._spawnPopup(h.x, h.y, h.z, '+25 CR', '#ffae2b');
            this._spawnExplosion(h.x, h.y, h.z, [0.75, 0.7, 0.6], 10, 0.85); this._spawnPickup(h.x, h.y, h.z);
            this.audio.playExplosion(0.6); this.hazards.splice(k, 1); this._updateChallengeChip();
          }
        }
      }
      if (remove) this.bullets.splice(i, 1);
    }

    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i]; m.life -= dt;
      if (m.target && m.target.hp > 0) {
        const dx = m.target.x - m.x, dy = m.target.y - m.y, dz = m.target.z - m.z, l = Math.hypot(dx, dy, dz) || 1;
        m.vx += ((dx / l) * 155 - m.vx) * Math.min(1, dt * 8);
        m.vy += ((dy / l) * 155 - m.vy) * Math.min(1, dt * 8);
        m.vz += ((dz / l) * 155 - m.vz) * Math.min(1, dt * 8);
      }
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      let remove = m.life <= 0;
      for (let j = this.enemies.length - 1; j >= 0 && !remove; j--) {
        const e = this.enemies[j];
        if (Math.hypot(m.x - e.x, m.y - e.y, m.z - e.z) < e.radius + 2.5) {
          const mdmg = 68 * (1 + (this.profile.upgrades.weapon || 0) * 0.1);
          e.hp -= mdmg;
          if (e.isBoss && this.gameMode === 'coop' && this.coop) this.coop.sendEvent({ type: 'boss_dmg', slot: e.bossSlot || 'A', dmg: Math.round(mdmg) });
          p.hyper = Math.min(100, p.hyper + 6 * hyperGain);
          this.hitFlash = 1.0; this._spawnExplosion(m.x, m.y, m.z, [1.0, 0.48, 0.14], 12, 0.9);
          this.audio.playExplosion(0.75); remove = true;
          if (e.hp <= 0) this._destroyEnemy(j);
        }
      }
      if (remove) this.missiles.splice(i, 1);
    }

    const eDt = this.chronoTime > 0 ? dt * 0.35 : dt;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]; e.phase += eDt * 2.2;
      if (e.isBoss) {
        if (e.z < e.targetZ) e.z += 44 * eDt;
        const amp = e.lane !== undefined ? 8 : (e.type === 'leviathan' ? 20 : 15);
        const cx = e.lane !== undefined ? e.lane : 0;
        e.x = cx + Math.sin(e.phase * 0.45) * amp; e.y = 2 + Math.cos(e.phase * 0.65) * 5.2;
        if (e.hp < e.maxHp * 0.5 && Math.random() < 0.08) this._spawnExplosion(e.x + (Math.random() - 0.5) * 6, e.y + (Math.random() - 0.5) * 3, e.z + 2, [1, 0.5, 0.1], 2, 0.5);
        if (e.type === 'carrier' || e.type === 'sovereign' || e.type === 'nexus') {
          e.spawnMinionCd -= eDt;
          if (e.spawnMinionCd <= 0) {
            e.spawnMinionCd = e.type === 'sovereign' ? 4.2 : 5.5;
            this.enemies.push({ id: this.nextId++, type: 'vanguard', isBoss: false, x: e.x + (Math.random() - 0.5) * 8, y: e.y - 2, z: e.z + 4, baseX: e.x, phase: Math.random() * 6, hp: 28, maxHp: 28, radius: 2.5, fireCd: 1.4, speed: 46 });
          }
        }
      } else if (e.type === 'vanguard') { e.z += (e.speed + forwardSpeed * 0.4) * eDt; e.x = e.baseX + Math.sin(e.phase) * 9.5 * (e.intelEvasion || 1); e.y += Math.cos(e.phase * 0.7) * 4.2 * eDt; }
      else e.z += (e.speed + forwardSpeed * 0.35) * eDt;

      e.fireCd -= eDt;
      if (e.fireCd <= 0 && e.z < -22 && e.z > -220) {
        const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z, l = Math.hypot(dx, dy, dz) || 1, spd = e.isBoss ? 106 : 88;
        const spread = (e.type === 'sovereign' || e.type === 'leviathan' || e.type === 'nexus') ? [-5.5, -2.5, 0, 2.5, 5.5] : e.isBoss ? [-3.5, 0, 3.5] : [0];
        for (const off of spread) this.enemyBullets.push({ x: e.x + off, y: e.y, z: e.z + 2.5, vx: (dx / l) * spd, vy: (dy / l) * spd, vz: (dz / l) * spd, life: 3.5 });
        e.fireCd = (e.type === 'sovereign' || e.type === 'nexus') ? 0.95 : e.isBoss ? 1.2 : 1.75 / (e.intelEvasion || 1);
      }
      if (Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z) < e.radius + 1.8) {
        this._damagePlayer(24);
        if (!e.isBoss) { this._spawnExplosion(e.x, e.y, e.z, [1, 0.3, 0.15], 16, 1); this.enemies.splice(i, 1); continue; }
      }
      if (e.z > 24 && !e.isBoss) this.enemies.splice(i, 1);
    }

    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i]; eb.x += eb.vx * eDt; eb.y += eb.vy * eDt; eb.z += eb.vz * eDt; eb.life -= eDt;
      if (Math.hypot(eb.x - p.x, eb.y - p.y, eb.z - p.z) < 2.2) {
        const aegisReady = this.profile.modules.aegisBarrier?.owned && this.profile.modules.aegisBarrier?.active && this.aegisTimer <= 0;
        if (p.invuln > 0) {
          this.score += 150 * this.combo; this.runCredits += 15;
          this.sectorDeflects += 1; this._updateChallengeChip();
          this._spawnPopup(eb.x, eb.y, eb.z, 'DEFLECT!', '#22d3ee');
          this._spawnExplosion(eb.x, eb.y, eb.z, [0.22, 0.92, 1], 6, 0.5);
        } else if (aegisReady) {
          this.aegisTimer = 8.0;
          this.sectorDeflects += 1; this._updateChallengeChip();
          this.score += 200 * this.combo; this.runCredits += 20;
          this._spawnPopup(eb.x, eb.y, eb.z, 'AEGIS! +20CR', '#38bdf8');
          this._spawnExplosion(eb.x, eb.y, eb.z, [0.22, 0.92, 1], 9, 0.7);
        }
        else this._damagePlayer(14);
        this.enemyBullets.splice(i, 1); continue;
      }
      if (eb.life <= 0 || eb.z > 22) this.enemyBullets.splice(i, 1);
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.rx += dt * 7; s.ry += dt * 5; s.life -= dt;
      if (s.life <= 0) this.shards.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i]; sw.life -= dt * 2.6; sw.r = sw.maxR * (1 - sw.life);
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    this._syncHudDOM();
  }

  _destroyEnemy(index) {
    const e = this.enemies[index]; this.enemies.splice(index, 1);
    this.intel.kill(e.isBoss);
    this.kills += 1; this.sectorKills += 1; this.profile.totalKills = (this.profile.totalKills || 0) + 1;
    const odMult = this.profile.modules.overdriveCore?.owned && this.profile.modules.overdriveCore?.active ? 2.0 : 1.0;
    this.combo = Math.min(12.0, this.combo + 0.3); this.maxCombo = Math.max(this.maxCombo, this.combo); this.comboTimer = 6.5 * odMult;
    const vamp = this.profile.upgrades.vampire || 0;
    if (vamp > 0) {
      this.player.shield = Math.min(this.player.maxShield, this.player.shield + vamp * 3);
      this.player.hull = Math.min(this.player.maxHull, this.player.hull + vamp * 2);
    }
    this._awardMedal('first_blood');
    if (this.profile.totalKills >= 25) this._awardMedal('ace_pilot');
    if (this.combo >= 4.0) this._awardMedal('combo_king');

    if (e.isBoss) {
      this._awardMedal('boss_slayer'); this.hitStop = 0.08; this._haptic([80, 40, 120]);
      if (e.dossierId) {
        if (!this.profile.defeatedBosses) this.profile.defeatedBosses = [];
        if (!this.profile.defeatedBosses.includes(e.dossierId)) {
          this.profile.defeatedBosses.push(e.dossierId);
          const dInfo = BOSS_DOSSIERS[e.dossierId];
          if (dInfo) this._showToast('DOSSIER UNLOCKED', dInfo.codename);
        }
      }
      if (this.gameMode === 'coop') {
        const isA = e.bossSlot === 'A';
        if (isA) { this.bossEntity = null; this.els.bossBanner.classList.add('hidden'); }
        else { this.bossEntity2 = null; if (this.els.bossBanner2) this.els.bossBanner2.classList.add('hidden'); }
        this._spawnExplosion(e.x, e.y, e.z, [1.0, 0.55, 0.14], 45, 2.3);
        this.audio.playExplosion(1.8); this.screenShake = 1.0;
        const raid = COOP_MISSIONS.find((r) => r.id === this.selectedRaidId) || COOP_MISSIONS[0];
        this.runCredits += 500; this.score += 5000 * this.combo;
        this._spawnPopup(e.x, e.y, e.z, '+500 CR · TWIN DOWN!', '#34d399');
        if (!this.bossEntity && !this.bossEntity2) {
          this.bossActive = false;
          this.runCredits += raid.reward;
          this.runXp += 500;
          this._awardMedal('dual_slayer');
          this._saveProfile();
          this._endGame(true);
        } else {
          this._saveProfile();
        }
        return;
      }
      if (this.sectorIndex === 7) this._awardMedal('hero_helios');
      const bossCr = 380 + this.sectorIndex * 90;
      this.score += 4500 * this.combo; this.runCredits += bossCr; this.runXp += 260;
      this._spawnPopup(e.x, e.y, e.z, `+${bossCr} CR · BOSS CLEAR`, '#34d399');
      this._spawnExplosion(e.x, e.y, e.z, [1.0, 0.55, 0.14], 45, 2.3); this.audio.playExplosion(1.8);
      this.screenShake = 1.0; this.bossActive = false; this.bossEntity = null;
      this.els.bossBanner.classList.add('hidden');
      this.player.hull = Math.min(this.player.maxHull, this.player.hull + 45);
      this.player.shield = this.player.maxShield;

      // Record best time & mastery stars (1-3) for this sector
      const elapsed = Math.max(1, this.sectorElapsed || 45);
      const hullFrac = this.player.hull / this.player.maxHull;
      const stars = (hullFrac >= 0.7 && this.challengeDone) ? 3 : (hullFrac >= 0.45 || this.challengeDone) ? 2 : 1;
      if (!this.profile.sectorStats) this.profile.sectorStats = {};
      const prev = this.profile.sectorStats[this.sectorIndex];
      this.profile.sectorStats[this.sectorIndex] = {
        stars: prev ? Math.max(prev.stars, stars) : stars,
        bestTime: prev ? Math.min(prev.bestTime, elapsed) : elapsed
      };
      this.intel.clearSector(this.sectorIndex, elapsed, stars);
      this.profile.lastRun = {
        ship: this.selectedShip,
        livery: this.profile.livery,
        mode: this.gameMode,
        diff: this.difficulty,
        sector: Math.min(SECTORS.length - 1, this.sectorIndex + 1)
      };
      this._saveProfile();
      this.sectorElapsed = 0;

      if (this.sectorIndex >= SECTORS.length - 1 && this.gameMode !== 'endless') { this._awardMedal('omega_victor'); this._endGame(true); return; }
      this._enterSector(this.sectorIndex + 1, true, this.gameMode !== 'bossrush');
      if (this.gameMode === 'bossrush') this._spawnBoss();
    } else {
      const pts = Math.round((e.type === 'turret' ? 420 : 250) * this.combo);
      const cr = e.type === 'turret' ? 40 : 20;
      this.score += pts; this.runCredits += cr;
      this._spawnPopup(e.x, e.y, e.z, `+${pts}  +${cr}CR`, '#ff8c1a');
      this._spawnExplosion(e.x, e.y, e.z, [1.0, 0.42, 0.16], 16, 1.0);
      this._spawnPickup(e.x, e.y, e.z);
      this.audio.playExplosion(1.0); this._haptic(20); this._updateChallengeChip();
    }
  }

  _damagePlayer(amount) {
    const p = this.player;
    if (this.downedTime > 0) return;
    if (p.invuln > 0 || this.teamDomeTime > 0) {
      if (this.teamDomeTime > 0) this._spawnPopup(p.x, p.y + 1.5, p.z, 'DOME BLOCK!', '#38bdf8');
      return;
    }
    this.intel.damage(Math.min(amount, p.shield + p.hull));
    const delayMult = Math.max(0.32, 1 - (this.profile.upgrades.shieldBoost || 0) * 0.15);
    p.invuln = 0.45; p.shieldDelay = Math.max(1.0, 3.2 * delayMult);
    this.damageFlash = 1.0; this.screenShake = 0.7; this.combo = 1.0;
    const hadShield = p.shield > 0;
    if (p.shield > 0) {
      const absorbed = Math.min(p.shield, amount);
      p.shield -= absorbed; amount -= absorbed;
    }
    if (hadShield && p.shield <= 0 && this.profile.modules.novaShield?.owned && this.profile.modules.novaShield?.active) {
      this._spawnPopup(p.x, p.y + 1.8, p.z, 'SHIELD NOVA!', '#38bdf8');
      this.empFlash = 0.65;
      this.shockwaves.push({ x: p.x, y: p.y, z: p.z, r: 2, life: 0.55 });
      for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
        const eb = this.enemyBullets[i];
        if (Math.hypot(eb.x - p.x, eb.y - p.y, eb.z - p.z) < 28) this.enemyBullets.splice(i, 1);
      }
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z) < 32) {
          e.hp -= 45;
          if (e.hp <= 0) this._destroyEnemy(i);
        }
      }
    }
    p.hull = Math.max(0, p.hull - amount);
    this.audio.playShieldHit(); this._haptic(45);
    if (p.hull <= 0) {
      const canDown = this.gameMode === 'coop' && this.coop?.connected && (this.coop.transport !== 'ai' || !this.aiReviveUsed);
      if (canDown) {
        p.hull = 1;
        this.downedTime = 10.0;
        if (this.els.downedBanner) this.els.downedBanner.classList.remove('hidden');
        this._spawnPopup(p.x, p.y + 2.5, p.z, 'DOWNED — NEED REVIVE!', '#f87171');
        this.coop.sendEvent({ type: 'ping', msg: 'PILOT DOWNED — POP PULSE [O] TO REVIVE!' });
      } else {
        this._endGame(false);
      }
    }
  }

  _syncHudDOM() {
    const p = this.player;
    this.els.score.textContent = String(Math.floor(this.score)).padStart(6, '0');
    this.els.combo.textContent = `x${this.combo.toFixed(1)}`;
    this.els.credits.textContent = `${Math.floor(this.runCredits)} CR`;
    const sPct = Math.round((p.shield / p.maxShield) * 100);
    this.els.shieldVal.textContent = `${sPct}%`; this.els.shieldFill.style.width = `${sPct}%`;
    const hPct = Math.round((p.hull / p.maxHull) * 100);
    this.els.hullVal.textContent = `${hPct}%`; this.els.hullFill.style.width = `${hPct}%`;
    this.els.hullFill.className = hPct <= 30 ? 'bar-fill crimson' : 'bar-fill cyan';
    const bPct = Math.round(p.boost);
    this.els.boostVal.textContent = `${bPct}%`; this.els.boostFill.style.width = `${bPct}%`;
    this.els.hyper.textContent = p.hyper >= 100 ? 'READY!' : `${Math.floor(p.hyper)}%`;
    if (this.els.hyperBadge) this.els.hyperBadge.classList.toggle('hidden', p.hyper < 100);
    this.els.emp.textContent = p.empCd > 0 ? `${p.empCd.toFixed(1)}S` : 'READY';
    if (this.els.chrono) {
      this.els.chrono.textContent = this.chronoTime > 0 ? 'ACTIVE!' : p.chronoCd > 0 ? `${p.chronoCd.toFixed(1)}S` : 'READY';
    }
    this.els.missiles.textContent = p.missileCd > 0 ? `${p.missileCd.toFixed(1)}S` : 'READY';
    this.els.roll.textContent = p.rollCd > 0 ? `${p.rollCd.toFixed(1)}S` : 'READY';
    const aa = this.profile.modules.autoAim?.owned && this.profile.modules.autoAim?.active;
    const am = this.profile.modules.autoMissile?.owned && this.profile.modules.autoMissile?.active;
    this.els.auto.textContent = aa && am ? 'AIM+MSL' : aa ? 'AIM' : am ? 'MSL' : 'OFF';
    this.els.auto.className = aa || am ? 'value accent-emerald tabular' : 'value tabular';
    if (this.bossActive && this.bossEntity) this.els.bossFill.style.width = `${Math.max(0, (this.bossEntity.hp / this.bossEntity.maxHp) * 100)}%`;
    if (this.bossActive && this.bossEntity2 && this.els.bossFill2) {
      this.els.bossFill2.style.width = `${Math.max(0, (this.bossEntity2.hp / this.bossEntity2.maxHp) * 100)}%`;
    }
    if (this.gameMode === 'coop' && this.els.squadHud) {
      const peer = this.coop?.peer;
      if (this.els.squadName) this.els.squadName.textContent = peer?.callsign || 'LT. WRAITH [AI]';
      if (this.els.squadShieldFill) this.els.squadShieldFill.style.width = `${Math.max(0, Math.min(100, peer?.shieldPct ?? 88))}%`;
      if (this.els.squadHullFill) this.els.squadHullFill.style.width = `${Math.max(0, Math.min(100, peer?.hullPct ?? 92))}%`;
      if (this.els.hudLinkCd) this.els.hudLinkCd.textContent = this.linkCd > 0 ? `${Math.ceil(this.linkCd)}S` : 'READY';
      if (this.els.hudDomeCd) this.els.hudDomeCd.textContent = this.teamDomeTime > 0 ? 'ON!' : this.domeCd > 0 ? `${Math.ceil(this.domeCd)}S` : 'READY';
      if (this.els.hudPulseCd) this.els.hudPulseCd.textContent = this.teamOverdriveTime > 0 ? 'ON!' : this.pulseCd > 0 ? `${Math.ceil(this.pulseCd)}S` : 'READY';
    }
  }

  _getShipTint() {
    return (LIVERIES.find((l) => l.id === this.profile.livery) || LIVERIES[0]).tint;
  }

  _render3D() {
    const eng = this.engine, p = this.player, curSec = SECTORS[this.sectorIndex % SECTORS.length];
    const shipTint = this._getShipTint();

    if (this.state === 'hangar') {
      const a = this.time * 0.45;
      eng.beginFrame([Math.sin(a) * 7.2, 2.3 + Math.sin(this.time * 0.8) * 0.35, Math.cos(a) * 7.2], [0, 0, -0.2], [0, 1, 0], 54);
      eng.drawStars(this.starZ, 0.15); eng.beginLitPass();
      eng.drawMesh('planet', [75, 42, -320], [0.2, this.time * 0.04, 0], [1.6, 1.6, 1.6], curSec.planetTint, 0.12);
      for (const r of this.ribs) eng.drawMesh('tunnelRib', [0, 0, r.z], [0, 0, r.rot], [1, 1, 1], [0.7, 0.78, 0.88], 0.04);
      eng.drawMesh(SHIP_SPECS[this.selectedShip].mesh, [0, Math.sin(this.time * 1.8) * 0.22, 0], [0.06 * Math.sin(this.time), 0, Math.sin(this.time * 1.1) * 0.14], [1.15, 1.15, 1.15], shipTint, 0.14);
      return;
    }

    const motion = this.intel.data.settings.reducedMotion ? 0 : 1;
    const sx = (Math.random() - 0.5) * this.screenShake * 1.4 * motion, sy = (Math.random() - 0.5) * this.screenShake * 1.4 * motion;
    const fov = (p.boosting ? 62 + 14 * motion : 62) + this.warpFlash * 22 * motion;
    if (this.cameraMode === 'cockpit') eng.beginFrame([p.x + sx * 0.4, p.y + 0.55 + sy * 0.4, p.z - 1.2], [p.x * 1.05, p.y * 1.05, -60], [Math.sin(p.roll * 0.25), Math.cos(p.roll * 0.25), 0], fov);
    else eng.beginFrame([p.x * 0.52 + sx, p.y * 0.48 + 2.8 + sy, 12.2], [p.x * 0.85, p.y * 0.85, -36], [Math.sin(p.roll * 0.15), Math.cos(p.roll * 0.15), 0], fov);

    eng.drawStars(this.starZ, ((p.boosting ? 1.0 : 0.0) + this.warpFlash * 1.5) * motion);
    eng.beginLitPass();
    if (this.engine.gfxQuality !== 'low') eng.drawMesh('planet', [85, 45, -390], [0.25, this.time * 0.03, 0], [2.2, 2.2, 2.2], curSec.planetTint, 0.15);
    for (const r of this.ribs) eng.drawMesh('tunnelRib', [0, 0, r.z], [0, 0, r.rot], [1, 1, 1], [0.75, 0.82, 0.92], 0.05);
    for (const g of this.gates) eng.drawMesh('gateRing', [g.x, g.y, g.z], [0, 0, this.time * 0.9], [1, 1, 1], g.passed ? [1, 0.65, 0.15] : [0.22, 0.92, 1], 0.42);
    for (const h of this.hazards) {
      if (h.kind === 'asteroid') eng.drawMesh('asteroid', [h.x, h.y, h.z], [h.rx, h.ry, 0], [1, 1, 1], [1, 1, 1], 0.06);
      else eng.drawMesh('laserGate', [h.x, h.y, h.z], [0, 0, 0], [1, 1, 1], [1, 1, 1], 0.85);
    }
    for (const pk of this.pickups) {
      const col = pk.kind === 'repair' ? [0.22, 1.0, 0.45] : pk.kind === 'shield' ? [0.22, 0.85, 1.0] : pk.kind === 'rapid' ? [1.0, 0.65, 0.12] : [1.0, 0.9, 0.25];
      eng.drawMesh('shard', [pk.x, pk.y, pk.z], [this.time * 3, this.time * 4, 0], [1.6, 1.6, 1.6], col, 0.9);
    }

    if (this.cameraMode === 'chase') {
      const pt = p.invuln > 0 && Math.floor(this.time * 18) % 2 === 0 ? [0.4, 0.95, 1] : shipTint;
      eng.drawMesh(SHIP_SPECS[this.selectedShip].mesh, [p.x, p.y, p.z], [p.pitch, p.yaw, p.roll], [1, 1, 1], pt, p.boosting ? 0.28 : 0.12);
    }
    // Render Wingman AI Escort!
    if (this.profile.modules.wingman?.owned && this.profile.modules.wingman?.active) {
      eng.drawMesh('phantom', [p.x + 4.8, p.y + 0.8 + Math.sin(this.time * 3) * 0.4, p.z + 1.2], [0, 0, p.roll * 0.6], [0.68, 0.68, 0.68], [0.35, 1.0, 0.72], 0.25);
    }
    // Render Live Co-Op Teammate in 3D!
    if (this.gameMode === 'coop' && this.coop?.peer) {
      const mp = this.coop.peer;
      const mShip = SHIP_SPECS[mp.ship]?.mesh || 'phantom';
      eng.drawMesh(mShip, [mp.x ?? 6, mp.y ?? 1, mp.z ?? 0], [0, 0, mp.roll || 0], [0.95, 0.95, 0.95], [0.35, 1.0, 0.82], 0.34);
    }

    for (const e of this.enemies) {
      const rot = e.type === 'turret' ? [0, this.time * 1.4 + e.phase, 0] : e.isBoss ? [0, Math.sin(e.phase * 0.5) * 0.14, Math.sin(e.phase * 0.4) * 0.08] : [0, 0, Math.cos(e.phase) * 0.45];
      eng.drawMesh(e.type, [e.x, e.y, e.z], rot, e.isBoss ? [1.2, 1.2, 1.2] : [1, 1, 1], [1, 1, 1], 0.16);
    }
    for (const b of this.bullets) eng.drawMesh('bolt', [b.x, b.y, b.z], [0, 0, 0], [1, 1, b.pierce ? 2.4 : 1], b.color, 0.95);
    for (const m of this.missiles) eng.drawMesh('missile', [m.x, m.y, m.z], [0, 0, this.time * 12], [1, 1, 1], [1, 0.85, 0.5], 0.55);
    for (const eb of this.enemyBullets) eng.drawMesh('bolt', [eb.x, eb.y, eb.z], [0, 0, 0], [1.6, 1.6, 0.9], [1, 0.24, 0.18], 1.0);
    for (const s of this.shards) { const sc = s.scale * Math.max(0.1, s.life * 1.5); eng.drawMesh('shard', [s.x, s.y, s.z], [s.rx, s.ry, 0], [sc, sc, sc], s.color, 0.75); }
  }

  _renderHUD2D() {
    const ctx = this.hudCtx, w = window.innerWidth, h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    if (this.state !== 'playing') return;

    const reduced = this.intel.data.settings.reducedMotion;
    // Boost speed lines
    if (this.player.boosting && !reduced) {
      ctx.strokeStyle = 'rgba(255, 180, 60, 0.22)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + this.time * 3;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + Math.cos(a) * w * 0.34, h * 0.5 + Math.sin(a) * h * 0.34);
        ctx.lineTo(w * 0.5 + Math.cos(a) * w * 0.55, h * 0.5 + Math.sin(a) * h * 0.55);
        ctx.stroke();
      }
    }

    // Hyper-Beam visual flash
    if (this.hyperTime > 0 && !reduced) {
      ctx.fillStyle = `rgba(52, 211, 153, ${this.hyperTime * 0.32})`;
      ctx.fillRect(w * 0.36, 0, w * 0.28, h);
      ctx.fillStyle = `rgba(255, 255, 255, ${this.hyperTime * 0.45})`;
      ctx.fillRect(w * 0.44, 0, w * 0.12, h);
    }

    // Shockwave rings
    for (const sw of reduced ? [] : this.shockwaves) {
      ctx.strokeStyle = `rgba(255, 165, 50, ${sw.life * 0.7})`; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2); ctx.stroke();
    }

    if (this.empFlash > 0.02 && !reduced) {
      ctx.strokeStyle = `rgba(34, 211, 238, ${this.empFlash * 0.85})`; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, (1 - this.empFlash) * Math.max(w, h) * 0.65, 0, Math.PI * 2); ctx.stroke();
    }
    if (this.warpFlash > 0.02 && !reduced) { ctx.fillStyle = `rgba(34, 211, 238, ${this.warpFlash * 0.22})`; ctx.fillRect(0, 0, w, h); }
    if (this.damageFlash > 0.01 && !reduced) {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.65);
      grad.addColorStop(0, 'rgba(255,59,48,0)'); grad.addColorStop(1, `rgba(255,59,48,${this.damageFlash * 0.42})`);
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    }

    let bestTarget = null, bestDist = 140;
    for (const e of this.enemies) {
      const proj = this.engine.projectToScreen([e.x, e.y, e.z]);
      if (!proj.visible || e.z > -6) continue;
      const dist = Math.hypot(proj.x - this.mouse.x, proj.y - this.mouse.y);
      if (dist < bestDist) { bestDist = dist; bestTarget = { entity: e, proj }; }
      const sz = e.isBoss ? 40 : 18;
      ctx.strokeStyle = 'rgba(238,242,246,0.42)'; ctx.lineWidth = 1.25; this._drawBrackets(ctx, proj.x, proj.y, sz);
      const bw = sz * 1.8, ratio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(7,10,15,0.65)'; ctx.fillRect(proj.x - bw * 0.5, proj.y - sz - 8, bw, 3);
      ctx.fillStyle = e.isBoss ? '#ff3b30' : '#ff8c1a'; ctx.fillRect(proj.x - bw * 0.5, proj.y - sz - 8, bw * ratio, 3);
    }

    this.lockedTarget = bestTarget ? bestTarget.entity : null;
    if (this.lockedTarget && this.lockedTarget.id !== this.lastLockedId) { this.lastLockedId = this.lockedTarget.id; this.audio.playLockOn(); }
    else if (!this.lockedTarget) this.lastLockedId = null;
    if (bestTarget) {
      const { proj, entity } = bestTarget;
      ctx.strokeStyle = '#ff8c1a'; ctx.lineWidth = 1.8; this._drawBrackets(ctx, proj.x, proj.y, entity.isBoss ? 48 : 24);
      ctx.fillStyle = '#ff8c1a'; ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`LOCK ${Math.round(-entity.z)}M`, proj.x + 26, proj.y - 10);
    }

    const mx = this.mouse.x, my = this.mouse.y;
    ctx.strokeStyle = this.hitFlash > 0.1 ? '#ff8c1a' : '#22d3ee'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mx, my, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx - 22, my); ctx.lineTo(mx - 10, my); ctx.moveTo(mx + 10, my); ctx.lineTo(mx + 22, my);
    ctx.moveTo(mx, my - 22); ctx.lineTo(mx, my - 10); ctx.moveTo(mx, my + 10); ctx.lineTo(mx, my + 22);
    ctx.stroke();
    ctx.fillStyle = '#eef2f6'; ctx.beginPath(); ctx.arc(mx, my, 2, 0, Math.PI * 2); ctx.fill();

    // Co-Op Live Teammate Tag, Squad Link Beam & Aegis Dome!
    if (this.gameMode === 'coop' && this.coop?.peer) {
      const pA = this.engine.projectToScreen([this.player.x, this.player.y, this.player.z]);
      const pB = this.engine.projectToScreen([this.coop.peer.x ?? 6, this.coop.peer.y ?? 1, this.coop.peer.z ?? 0]);
      if (pB.visible) {
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#34d399';
        ctx.fillText(this.coop.peer.callsign || 'SQUAD', pB.x, pB.y - 26);
        ctx.textAlign = 'start';
      }
      if (this.linkBeamTime > 0 && pA.visible && pB.visible) {
        ctx.save();
        ctx.strokeStyle = `rgba(34, 211, 238, ${Math.min(1, this.linkBeamTime)})`;
        ctx.lineWidth = 10 + Math.sin(this.time * 40) * 4;
        ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
        ctx.restore();
      }
      if (this.teamDomeTime > 0 && pA.visible) {
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.55 + Math.sin(this.time * 12) * 0.2})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(pA.x, pA.y, 44, 0, Math.PI * 2); ctx.stroke();
        if (pB.visible) { ctx.beginPath(); ctx.arc(pB.x, pB.y, 40, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
      }
    }

    // Subtle floating arrow pointing toward the next unpassed Warp Ring
    const nextGate = this.gates.find((g) => !g.passed && g.z < -8);
    if (nextGate) {
      const gp = this.engine.projectToScreen([nextGate.x, nextGate.y, nextGate.z]);
      const gx = Math.max(46, Math.min(w - 46, gp.visible ? gp.x : w * 0.5 + nextGate.x * 8));
      const gy = Math.max(82, Math.min(h - 90, gp.visible ? gp.y : h * 0.5 - nextGate.y * 8));
      const pulse = 0.55 + 0.35 * Math.sin(this.time * 6);
      ctx.strokeStyle = `rgba(34, 211, 238, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx - 8, gy - 14); ctx.lineTo(gx, gy - 4); ctx.lineTo(gx + 8, gy - 14);
      ctx.stroke();
      ctx.fillStyle = `rgba(34, 211, 238, ${pulse})`;
      ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('RING', gx, gy - 18);
      ctx.textAlign = 'start';
    }

    // Floating score / credit / deflect pop-up numbers
    ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    for (const pp of this.popups) {
      ctx.globalAlpha = Math.max(0, Math.min(1, pp.life));
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'start';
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
    const rawDt = (now - this.lastTime) / 1000; this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.frameGamepad = this._pollGamepad();
    const start = !!this.frameGamepad?.start;
    if (start && !this.gamepadStartPressed && ['playing','paused'].includes(this.state) && !document.hidden) this.togglePause();
    this.gamepadStartPressed = start;
    if (this.engine.contextLost || document.hidden) { requestAnimationFrame(t => this._loop(t)); return; }
    if (this.profile.settings.gfx === 'auto' && this.state === 'playing') {
      const next = this.autoQuality.sample(rawDt, this.engine.gfxQuality);
      if (next !== this.engine.gfxQuality) { this.engine.setQuality(next); this._resizeHud(); }
    }
    this.fpsAccum += rawDt; this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) { this.fps = Math.round(this.fpsFrames / this.fpsAccum); if (this.els.fps) this.els.fps.textContent = `${this.fps} FPS`; this.fpsAccum = 0; this.fpsFrames = 0; }
    this._update(dt); this._render3D(); this._renderHUD2D();
    requestAnimationFrame((t) => this._loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => new AetherDriftGame());
