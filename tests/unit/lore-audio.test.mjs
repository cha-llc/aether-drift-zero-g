import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BOSS_DOSSIERS, COOP_MISSIONS, SECTOR_BOSS_DOSSIER_IDS } from '../../src/lore.js';
import { Meshes } from '../../src/engine3d.js';

const ROOT = process.cwd();

test('preserves all 12 approved Boss Dossiers and 4 Double Boss Co-Op Raids', () => {
  assert.equal(SECTOR_BOSS_DOSSIER_IDS.length, 12);
  const seen = new Set();
  for (const id of SECTOR_BOSS_DOSSIER_IDS) {
    assert.ok(!seen.has(id), `duplicate dossier id ${id}`);
    seen.add(id);
    const d = BOSS_DOSSIERS[id];
    assert.ok(d, `missing dossier ${id}`);
    assert.ok(d.codename && d.backstory && d.quote && d.weakness && d.svg, `incomplete dossier ${id}`);
  }
  assert.equal(COOP_MISSIONS.length, 4);
  for (const raid of COOP_MISSIONS) {
    assert.ok(raid.id && raid.name && raid.bossA && raid.bossB, `incomplete raid ${raid.id}`);
  }
});

test('preserves all 3D ship and boss meshes including leviathan and nexus', () => {
  for (const meshKey of ['kestrel', 'bastion', 'phantom', 'leviathan', 'nexus', 'gateRing', 'asteroid']) {
    assert.equal(typeof Meshes[meshKey], 'function', `missing mesh ${meshKey}`);
    const data = Meshes[meshKey]();
    assert.ok(data.count > 0 && data.positions.length === data.count * 3, `invalid mesh geometry ${meshKey}`);
  }
});

test('preserves approved custom MP3 tracks and procedural OST/team SFX', () => {
  const tracksSrc = fs.readFileSync(path.join(ROOT, 'src/tracks.js'), 'utf8');
  for (const [scene, file] of [
    ['landing', 'kalidescope-p1.mp3'],
    ['pause', 'mindfall-p4.mp3'],
    ['debrief', 'mysong35.mp3']
  ]) {
    assert.ok(tracksSrc.includes(scene) && tracksSrc.includes(file), `TRACK_MAP missing ${scene} -> ${file}`);
    const full = path.join(ROOT, 'audio', file);
    assert.ok(fs.existsSync(full), `missing audio file audio/${file}`);
    assert.ok(fs.statSync(full).size > 10000, `audio file too small audio/${file}`);
  }

  const audioSrc = fs.readFileSync(path.join(ROOT, 'src/audio.js'), 'utf8');
  for (const marker of ['BOSS_TRACK', 'RAID_TRACK', 'DOUBLE_BOSS_TRACK', 'playBossSting(', 'playLinkBeam(', 'playTeamShield(', 'playTeamPulse(']) {
    assert.ok(audioSrc.includes(marker), `audio.js missing ${marker}`);
  }
  assert.ok(audioSrc.includes('Sector 12'), 'audio.js missing Sector 12 track');
});

test('dist build contains only public client assets and excludes server code/docs', () => {
  const distDir = path.join(ROOT, 'dist');
  if (!fs.existsSync(distDir)) return;
  for (const forbidden of ['api', 'db', 'scripts', 'tests', 'node_modules', 'package.json', 'NEON_AND_BACKEND_SETUP.md', 'vercel.json']) {
    assert.equal(fs.existsSync(path.join(distDir, forbidden)), false, `forbidden file leaked into dist/: ${forbidden}`);
  }
  for (const required of ['index.html', 'privacy.html', 'manifest.webmanifest', 'sw.js', 'src/game.js', 'src/coop.js', 'audio/kalidescope-p1.mp3']) {
    assert.equal(fs.existsSync(path.join(distDir, required)), true, `missing required dist/ file: ${required}`);
  }
});
