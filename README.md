# AETHER DRIFT // ZERO-G v2.0 — Helios Breach

Futuristic 3D WebGL orbital combat Progressive Web App (PWA) with zero external runtime dependencies. Playable on **PC (Keyboard & Mouse)**, **Gamepad**, and **Android Touch** — ready for **Vercel** HTTPS deployment and **Google Play Store** (Trusted Web Activity / `.aab`).

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/cha-llc/aether-drift-zero-g)

## Features
- **Custom 3D WebGL Engine (`src/engine3d.js`)**: Fresnel rim-lit hard-surface shaders, orbital fog, 1,600-star warp field, planetary backdrop, and procedural 3D meshes.
- **5-Level Story Campaign (*Operation: Helios Breach*)**: Tungsten Corridor, Cryo Eclipse (laser barriers), Debris Belt 09 (destructible asteroids), Solar Flare (Valkyrie Heavy Cruiser), and Singularity Spire (Aether Sovereign dreadnought boss), with live HUD radio comms.
- **3 Game Modes**: Story Campaign, Endless Arcade, and Boss Rush.
- **Hangar Upgrade Bay**: Spend Salvage Credits (`CR`) on 5 persistent upgrades (Weapons, Armor, Boost, Missiles, Phase Roll).
- **Procedural Web Audio Synth (`src/audio.js`)**: Dynamic combat/boss soundtrack and sci-fi SFX with zero external audio files.
- **Camera & Controls**: 3rd-Person Chase / 1st-Person Cockpit (`C`), PC Keyboard + Mouse, Gamepad API, and adaptive Android touch controls.
- **Google Play Store TWA Ready**: Includes `manifest.webmanifest`, `sw.js`, `privacy.html`, `.well-known/assetlinks.json`, `twa-manifest.json`, `vercel.json`, and `GOOGLE_PLAY_AND_VERCEL_GUIDE.md`.

## Quick Deploy to Vercel & Google Play
See [`GOOGLE_PLAY_AND_VERCEL_GUIDE.md`](./GOOGLE_PLAY_AND_VERCEL_GUIDE.md) for the complete 4-step Vercel + Bubblewrap `.aab` + Play Console checklist.
