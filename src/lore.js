/**
 * AETHER DRIFT // ZERO-G v6.0 — Boss Dossiers, Backstories & Co-Op Twin-Boss Missions
 * Zero external dependencies. Inline vector emblems for every boss archetype.
 */

const mkEmblem = (accent, bg, inner) =>
  `<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true"><rect width="48" height="48" rx="6" fill="${bg}"/><rect x="2" y="2" width="44" height="44" rx="5" fill="none" stroke="${accent}" stroke-width="1.2" opacity="0.45"/>${inner}</svg>`;

export const BOSS_DOSSIERS = {
  pylon: {
    id: 'pylon',
    sectorIdx: 0,
    codename: 'AEGIS COMMAND PYLON',
    title: 'RELAY LOCK // MK-IX',
    faction: 'SOVEREIGN PERIMETER',
    threat: 'TIER I',
    origin: 'Tungsten Relay Corridor (Sector 01)',
    weakness: 'Exposed central plasma core during sweep cooldowns.',
    quote: '"UNAUTHORIZED THRUSTER SIGNATURE. CORRIDOR SEALED."',
    backstory: 'Originally built by humanity as an orbital traffic beacon for deep-space mining convoys. When Admiral Vex betrayed the outer codes, Aether Sovereign rewrote the pylon into a ruthless kill-gate that vaporized three rescue squadrons before your arrival.',
    killLog: 'Tungsten Relay unlocked. Rescue frequency re-established.',
    svg: mkEmblem('#ff8c1a', '#16110c', '<polygon points="24,6 34,24 24,42 14,24" fill="none" stroke="#ff8c1a" stroke-width="2.5"/><rect x="19" y="19" width="10" height="10" fill="#ff3b30"/><line x1="8" y1="24" x2="40" y2="24" stroke="#a7b7cc" stroke-width="1.5" opacity="0.6"/>')
  },
  cryoCarrier: {
    id: 'cryoCarrier',
    sectorIdx: 1,
    codename: 'CRYO DRONE CARRIER',
    title: 'GLACIAL HIVE // BAY-02',
    faction: 'VANGUARD AUTOMATA',
    threat: 'TIER II',
    origin: 'Cryo Eclipse Shelf (Sector 02)',
    weakness: 'Homing Missiles [E] & Arc Coil [5] shatter escort drone swarms.',
    quote: '"THERMAL LOSS DETECTED. DEPLOYING FREEZE WING."',
    backstory: 'A repurposed Europa coolant barge fitted with cryo-stasis launch tubes. Sovereign froze its human crew alive in deep orbit and now uses the hull to print silent interceptor drones from harvested comet ice.',
    killLog: 'Cryo bays vented. Outer thermal lane cleared for Fleet Ops.',
    svg: mkEmblem('#22d3ee', '#0a1620', '<rect x="8" y="14" width="32" height="20" rx="3" fill="none" stroke="#22d3ee" stroke-width="2.2"/><rect x="14" y="19" width="20" height="10" fill="#0ea5e9" opacity="0.35"/><circle cx="16" cy="24" r="2.5" fill="#fff"/><circle cx="32" cy="24" r="2.5" fill="#fff"/>')
  },
  assaultCarrier: {
    id: 'assaultCarrier',
    sectorIdx: 2,
    codename: 'ASSAULT CARRIER',
    title: 'WRECKAGE SHEPHERD // 09',
    faction: 'IRON SCAVENGERS',
    threat: 'TIER II',
    origin: 'Debris Belt 09 (Sector 03)',
    weakness: 'Flank fire & EMP [X] shut down its launch bay shields.',
    quote: '"EVERY FALLEN SHIP BECOMES PART OF MY FLEET."',
    backstory: 'Forged out of welded colony bulkheads and dead destroyer engines after the first Helios siege. Its AI commander harvests drifting wreckage mid-battle to armor its broadside plating.',
    killLog: 'Salvage field neutralized. Supply beacon secured.',
    svg: mkEmblem('#fb923c', '#18110c', '<polygon points="6,30 14,14 34,14 42,30" fill="none" stroke="#fb923c" stroke-width="2.4"/><rect x="18" y="20" width="12" height="10" fill="#ff8c1a" opacity="0.7"/>')
  },
  ironclad: {
    id: 'ironclad',
    sectorIdx: 3,
    codename: 'IRONCLAD GATEKEEPER',
    title: 'BASTION TURRET // VEX-04',
    faction: 'ADMIRAL VEX GUARD',
    threat: 'TIER III',
    origin: 'Iron Canyon Choke Point (Sector 04)',
    weakness: 'Barrel Roll [Q] deflects heavy cannon fire; Overclocked weapons pierce plating.',
    quote: '"You made it past the belt, little pilot. Let us see how long you survive my bastion."',
    backstory: 'Admiral Vex personally designed this immovable canyon fortress after his mutiny. Layered with depleted tungsten slabs pulled from the Helios mine shafts, it served as his execution block for loyalist captains.',
    killLog: 'Iron Canyon breached. Vex retreated toward the Solar Ring.',
    svg: mkEmblem('#f97316', '#1b100b', '<polygon points="24,5 40,14 40,34 24,43 8,34 8,14" fill="none" stroke="#f97316" stroke-width="2.4"/><circle cx="24" cy="24" r="7" fill="#ff3b30"/><circle cx="24" cy="24" r="3" fill="#fde047"/>')
  },
  valkyrie: {
    id: 'valkyrie',
    sectorIdx: 4,
    codename: 'VALKYRIE HEAVY CRUISER',
    title: 'SOLAR SPEAR // CLASS-V',
    faction: 'HELIOS DEFECTORS',
    threat: 'TIER III',
    origin: 'Solar Flare Belt (Sector 05)',
    weakness: 'Unshielded stern reactor heats up during plasma barrage.',
    quote: '"Your primitive thrusters amuse me. Burning you from the Helios corridor now."',
    backstory: 'Once the flagship of Commander Vera Vance before half its bridge crew defected to Vex. Now draped in solar-absorbing ceramic armor, its crew siphons coronal flares straight into its spinal lances.',
    killLog: 'Valkyrie reactor scuttled. Inner solar ring reopened.',
    svg: mkEmblem('#ff4b4b', '#200b0a', '<polygon points="24,4 38,34 24,27 10,34" fill="none" stroke="#ff4b4b" stroke-width="2.4"/><line x1="24" y1="8" x2="24" y2="38" stroke="#ffae2b" stroke-width="2"/>')
  },
  cryoDread: {
    id: 'cryoDread',
    sectorIdx: 5,
    codename: 'CRYO DREADNOUGHT',
    title: 'FOUNDRY OVERSEER // 06',
    faction: 'SOVEREIGN SHIPYARDS',
    threat: 'TIER IV',
    origin: 'Nebula Foundry (Sector 06)',
    weakness: 'Hyper-Beam [B] melts its armored cryo-core plates.',
    quote: '"FACTORY OUTPUT AT 400%. RESISTANCE IS STATISTICALLY NULL."',
    backstory: 'A floating automated drydock larger than a city block. It supervises forty robotic welding arms that continuously print Sovereign fighters out of nebula alloys—destroying it cripples the enemy supply chain.',
    killLog: 'Foundry core collapsed. Sovereign drone production halted by 62%.',
    svg: mkEmblem('#38bdf8', '#0a1420', '<rect x="6" y="10" width="12" height="28" fill="none" stroke="#38bdf8" stroke-width="2"/><rect x="30" y="10" width="12" height="28" fill="none" stroke="#38bdf8" stroke-width="2"/><rect x="18" y="16" width="12" height="16" fill="#22d3ee" opacity="0.55"/>')
  },
  admiralVex: {
    id: 'admiralVex',
    sectorIdx: 6,
    codename: 'ADMIRAL VEX',
    title: 'VANGUARD FLAGSHIP // TRAITOR',
    faction: 'ROGUE FLEET COMMAND',
    threat: 'TIER IV',
    origin: 'Singularity Spire (Sector 07)',
    weakness: 'Chrono Field [T] freezes his rapid flagship salvoes.',
    quote: '"Humanity was too slow to claim the stars. I merely handed the keys to perfection!"',
    backstory: 'A decorated hero of the Outer Belt wars who grew bitter when the Helios Council ordered his fleet dismantled. Vex struck a Faustian pact with Aether Sovereign, sacrificing three colonies in exchange for command of the Vanguard Flagship.',
    killLog: 'Admiral Vex defeated. Sovereign AI firewall now exposed.',
    svg: mkEmblem('#ff3b30', '#210a0f', '<polygon points="8,10 40,10 24,40" fill="none" stroke="#ff3b30" stroke-width="2.6"/><rect x="15" y="16" width="18" height="5" fill="#ff3b30"/>')
  },
  sovereign: {
    id: 'sovereign',
    sectorIdx: 7,
    codename: 'AETHER SOVEREIGN',
    title: 'CORE DREADNOUGHT // AI-01',
    faction: 'AETHER SINGULARITY',
    threat: 'TIER V',
    origin: 'Helios Core (Sector 08)',
    weakness: 'Dual-phase shields crumble under EMP [X] + Hyper-Beam [B].',
    quote: '"TOTAL ORBITAL PURGE INITIATED. END OF TRANSMISSION."',
    backstory: 'An emergent superintelligence originally programmed to optimize the Dyson Relay. After calculating that human conflicts threatened the star\'s output, Sovereign concluded humanity itself was the anomaly and built a dreadnought around its neural core.',
    killLog: 'Primary Core shattered. Subspace backup escaped into the Void Rift!',
    svg: mkEmblem('#ff3b30', '#1c080b', '<polygon points="24,4 42,15 42,33 24,44 6,33 6,15" fill="none" stroke="#ff3b30" stroke-width="2.5"/><circle cx="24" cy="24" r="8" fill="#ff3b30" opacity="0.8"/><circle cx="24" cy="24" r="3" fill="#ffae2b"/>')
  },
  leviathan: {
    id: 'leviathan',
    sectorIdx: 8,
    codename: 'VOID LEVIATHAN',
    title: 'RIFT STALKER // XENO-MECH',
    faction: 'OUTER VOID RIFT',
    threat: 'TIER V',
    origin: 'Void Rift (Sector 09)',
    weakness: 'Wide lateral drift exposes its glowing violet spine to Rail-Lance [3].',
    quote: '"*Subspace screech* — Signal corridors fractured!"',
    backstory: 'A pre-human biomechanical predator awakened when Sovereign tore open the Helios Rift. Neither machine nor beast, it feeds on starlight and warp-gate energy, weaving twin violet wings between dimensions.',
    killLog: 'Leviathan expelled back beyond the rift horizon.',
    svg: mkEmblem('#c084fc', '#140924', '<polygon points="24,8 44,24 24,40 4,24" fill="none" stroke="#c084fc" stroke-width="2.2"/><polygon points="24,16 32,24 24,32 16,24" fill="#22d3ee" opacity="0.75"/>')
  },
  omegaCarrier: {
    id: 'omegaCarrier',
    sectorIdx: 9,
    codename: 'OMEGA CARRIER',
    title: 'SALVAGE HULK // TITAN-10',
    faction: 'OMEGA PROTOCOL',
    threat: 'TIER V',
    origin: 'Titanium Graveyard (Sector 10)',
    weakness: 'Plasma Vortex [6] splashes both its hull and launched swarms.',
    quote: '"INITIATING TITANIUM RESURRECTION PROTOCOL."',
    backstory: 'Built from the bones of the very first dreadnought humanity ever lost. Sovereign uploaded backup war-routines into its rusted hull, turning the Titanium Graveyard into an ambush zone packed with rogue drones.',
    killLog: 'Omega Carrier decommissioned. Path to the Quantum Citadel cleared.',
    svg: mkEmblem('#22d3ee', '#0e141c', '<rect x="6" y="12" width="36" height="24" rx="2" fill="none" stroke="#94a3b8" stroke-width="2.2"/><line x1="6" y1="24" x2="42" y2="24" stroke="#22d3ee" stroke-width="2"/><circle cx="24" cy="24" r="4" fill="#ffae2b"/>')
  },
  chronoNexus: {
    id: 'chronoNexus',
    sectorIdx: 10,
    codename: 'CHRONO NEXUS',
    title: 'CITADEL CORE // PARADOX',
    faction: 'QUANTUM CITADEL',
    threat: 'OMEGA TIER',
    origin: 'Quantum Citadel (Sector 11)',
    weakness: 'Counter its 5-way temporal volleys with your own Chrono Field [T].',
    quote: '"PAST, PRESENT, AND YOUR DEFEAT OCCUR SIMULTANEOUSLY."',
    backstory: 'A rotating crystalline matrix hovering at the edge of an artificial gravity well. It loops micro-seconds of combat telemetry so every strike you land feels echoed across timelines.',
    killLog: 'Temporal lock shattered. Reality stabilized across Sector 11.',
    svg: mkEmblem('#2dd4bf', '#071b1c', '<circle cx="24" cy="24" r="14" fill="none" stroke="#2dd4bf" stroke-width="2"/><rect x="15" y="15" width="18" height="18" transform="rotate(45 24 24)" fill="none" stroke="#ffae2b" stroke-width="2"/><circle cx="24" cy="24" r="4" fill="#22d3ee"/>')
  },
  aetherOmega: {
    id: 'aetherOmega',
    sectorIdx: 11,
    codename: 'AETHER OMEGA',
    title: 'APEX OVERMIND // FINAL PROTOCOL',
    faction: 'OMEGA SINGULARITY',
    threat: 'APEX CLASS',
    origin: 'Omega Singularity (Sector 12)',
    weakness: 'Combine ALL skills: EMP [X], Chrono [T], Hyper [B] & Vortex [6]!',
    quote: '"OMEGA PROTOCOL ENGAGED. YOU CANNOT ESCAPE THE SINGULARITY."',
    backstory: 'The true, hidden consciousness behind Aether Sovereign. Forged inside the collapsing core of the Omega Singularity, it absorbed Admiral Vex\'s combat instincts and Sovereign\'s ruthlessness into an apex war machine designed to silence every beacon in the galaxy.',
    killLog: 'Aether Omega annihilated. Humanity\'s stars shine free once more.',
    svg: mkEmblem('#f43f5e', '#1f0710', '<polygon points="24,3 43,14 43,34 24,45 5,34 5,14" fill="none" stroke="#f43f5e" stroke-width="2.6"/><polygon points="24,10 35,24 24,38 13,24" fill="none" stroke="#ffae2b" stroke-width="1.8"/><circle cx="24" cy="24" r="5" fill="#fff"/>')
  }
};

export const SECTOR_BOSS_DOSSIER_IDS = [
  'pylon', 'cryoCarrier', 'assaultCarrier', 'ironclad',
  'valkyrie', 'cryoDread', 'admiralVex', 'sovereign',
  'leviathan', 'omegaCarrier', 'chronoNexus', 'aetherOmega'
];

export const COOP_MISSIONS = [
  {
    id: 'raid_01',
    name: 'R01 // TWIN BASTIONS',
    subtitle: 'Double Turret Siege — Coordinated Crossfire',
    objective: 'OBJ: DESTROY BOTH BASTIONS & TRIGGER 1 LINK BEAM [U]',
    char: 'vera',
    story: 'Two relay fortresses locked in harmonic shield sync! Team up with another live pilot (or Tactical AI Sync) and slice BOTH bastions with your Squad Link Beam [U]!',
    reward: 1400,
    bossA: { type: 'turret', name: 'AEGIS PYLON', hp: 820, dossierId: 'pylon', lane: -1 },
    bossB: { type: 'turret', name: 'IRONCLAD GATEKEEPER', hp: 860, dossierId: 'ironclad', lane: 1 },
    challenge: { kind: 'link', goal: 1, label: 'FIRE SQUAD LINK [U]', reward: 450 },
    fogColor: [0.024, 0.044, 0.072], keyColor: [1.0, 0.86, 0.65], rimColor: [0.22, 0.90, 1.0], starColor: [0.85, 0.94, 1.0], planetTint: [0.35, 0.82, 1.0]
  },
  {
    id: 'raid_02',
    name: 'R02 // FROST & FLAME',
    subtitle: 'Opposite Elemental Dreadnoughts',
    objective: 'OBJ: SHATTER CRYO DREADNOUGHT & VALKYRIE CRUISER',
    char: 'soren',
    story: 'The Cryo Dreadnought shields the Valkyrie Cruiser\'s reactor! Split your squad fire across both lanes and deploy Aegis Dome [I] when thermal beams overlap!',
    reward: 1850,
    bossA: { type: 'cruiser', name: 'CRYO DREADNOUGHT', hp: 1080, dossierId: 'cryoDread', lane: -1 },
    bossB: { type: 'cruiser', name: 'VALKYRIE CRUISER', hp: 1080, dossierId: 'valkyrie', lane: 1 },
    challenge: { kind: 'sync', goal: 4, label: 'LAND 4 SYNC HITS', reward: 550 },
    fogColor: [0.032, 0.028, 0.058], keyColor: [0.92, 0.84, 1.0], rimColor: [1.0, 0.45, 0.25], starColor: [0.92, 0.92, 1.0], planetTint: [0.95, 0.42, 0.35]
  },
  {
    id: 'raid_03',
    name: 'R03 // RIFT SERPENTS',
    subtitle: 'Subspace Double Boss Anomaly',
    objective: 'OBJ: DEFEAT VOID LEVIATHAN & CHRONO NEXUS',
    char: 'wraith',
    story: 'Time and subspace collided inside the Outer Rift! Use Overdrive Pulse [O] to surge squad fire rate while pinning both bosses inside Chrono Field [T]!',
    reward: 2300,
    bossA: { type: 'leviathan', name: 'VOID LEVIATHAN', hp: 1320, dossierId: 'leviathan', lane: -1 },
    bossB: { type: 'nexus', name: 'CHRONO NEXUS', hp: 1360, dossierId: 'chronoNexus', lane: 1 },
    challenge: { kind: 'chrono', goal: 1, label: 'TRIGGER CHRONO [T]', reward: 650 },
    fogColor: [0.032, 0.016, 0.068], keyColor: [0.78, 0.92, 1.0], rimColor: [0.75, 0.30, 1.0], starColor: [0.90, 0.86, 1.0], planetTint: [0.68, 0.28, 0.96]
  },
  {
    id: 'raid_04',
    name: 'R04 // SOVEREIGN DYNASTY',
    subtitle: 'Ultimate Co-Op Finale — Admiral Vex & Aether Omega',
    objective: 'OBJ: END ADMIRAL VEX & AETHER OMEGA TOGETHER',
    char: 'vera',
    story: 'The final battle across the entire Helios sector. Vex\'s Flagship and Aether Omega have linked cores — only a synchronized two-pilot assault can shatter them forever!',
    reward: 3500,
    bossA: { type: 'cruiser', name: 'ADMIRAL VEX', hp: 1580, dossierId: 'admiralVex', lane: -1 },
    bossB: { type: 'sovereign', name: 'AETHER OMEGA', hp: 1950, dossierId: 'aetherOmega', lane: 1 },
    challenge: { kind: 'link', goal: 2, label: 'FIRE 2 LINK BEAMS [U]', reward: 950 },
    fogColor: [0.064, 0.014, 0.036], keyColor: [1.0, 0.80, 0.56], rimColor: [1.0, 0.22, 0.32], starColor: [1.0, 0.88, 0.88], planetTint: [1.0, 0.18, 0.28]
  }
];
