# Aether Drift Player Intelligence & Engagement — v1 development preview

## Scope and integration
This feature branch is an additive layer built on Antigravity's existing Helios Breach v6 game. No approved ships, artwork, audio tracks, story choices, sector definitions, boss dossiers, engine files, server routes, database or deployment settings are replaced. New gameplay variants are off by default, separate from standard leaderboard records, and excluded from Daily Challenge, Boss Rush and live human Co-Op. Enhanced Campaign/Endless and AI-only Co-Op are deliberately unranked. Existing credits/XP remain governed by the original game economy. Intel points and six career distinctions are independent local rewards; no redemption into existing resources.

- `src/player-intel.mjs`: bounded performance director and deterministic daily/weekly operations; local-only namespaced pilot records.
- `src/intel-ui.js` and `src/intel-ui.css`: opt-in Pilot Intel console, mastery and campaign visualization, interactive target lab, local preferences, lore archive and combat analysis.
- `src/game.js`: small explicit lifecycle, projectile, kill, sector, damage and AI target hooks; no change to existing boss logic.
- `command/`: separate player command website, manual, silent teaser, local beta report export, support and release notes.
- `tests/unit/player-intel.test.mjs` and `tests/unit/intel-integration.test.mjs`: independent regression tests.
- `tests/e2e/intel.e2e.py`: real headless desktop and tablet-emulated UI checks and screenshot capture, integrated into existing CI.
- `sw.js`: precache new modules and existing tracks; restrict cache deletion to Aether Drift and prevent HTML being returned as failed media/script requests.

## How to review
Run `npm ci`, `npm run test:unit`, `npm run build`, then the existing and Intel Playwright suites on a supported Chromium installation. Open the game; enter the hangar, choose Pilot Intel, review Career and Flight Lab. Turn on enhanced gameplay in Operations, then launch Campaign; regular enemies adapt within bounds and one dynamic encounter can happen before the sector boss. AI-only squad raids use closer defensive formation and tactical target selection. Standard sorties use original combat. Confirm daily/bossrush/human co-op remain unmodified.

## Privacy and safety
Intel stores only bounded local game telemetry and settings scoped to the selected local pilot ID; no cloud credentials or personal data are copied, no analytics service is connected and no Supabase service is used. Export is explicit. Deleting a local pilot deletes its Intel record. Intel data does not sync with the existing cloud-profile feature; existing cloud save is not rewritten. Beta report export is local, not a server submission. Use the repository issue tracker if enabled, and don't include private account or session details.

## Release limitations
Local storage can be unavailable or cleared. Primary hit rate counts distinct primary projectiles that hit a hostile; it does not claim full accuracy for missiles, EMP, splash or squad damage. Actual physical iPad Safari, cross-device multiplayer, production APIs and formal store approval are not certified by these additions. Screenshot and expanded trailer capture must be based on actual rendered gameplay. Device emulation is not physical-device testing. Review the exact latest main branch before merge because Antigravity is continuing parallel development.
