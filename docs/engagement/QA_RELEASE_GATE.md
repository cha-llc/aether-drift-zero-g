# Independent QA and release gate

## Required checks before merge
- Rebase onto latest Antigravity main; inspect changed-file list for overlap and verify existing audio/icon blob SHAs unchanged.
- Existing Antigravity unit and E2E suites pass with real dependencies.
- New Intel unit/integration suite passes; actual headless browser smoke passes and screenshots are reviewed.
- Standard Campaign, Daily, Endless, Boss Rush and human Co-Op have no adaptive changes; enhanced solo/AI sorties never send ranked scores.
- Pilot switch/delete, offline reopen, migration from prior local progress, multiple completed and abandoned sorties, repeated operation completion and corrupt storage all pass.
- Confirm controls in landscape + portrait, tab/standalone, iPad Mini/Air/Pro, left-handed and large targets; test with multiple simultaneous touches. Emulator screenshots are not device approval.
- Thirty-minute device endurance: frame timing, thermal behavior, audio recovery, no growing memory/telemetry or unbounded combat events.
- Security: no cross-pilot Intel leakage; no arbitrary HTML injection via exported/loaded telemetry; no automatic beta-report transmission; no secrets in CI artifacts.
- Build public dist includes command site but excludes internal docs, tests, migrations and database code.
- Confirm production health, authorized cloud APIs and two-device multiplayer only after separate production deployment is approved.

## QA evidence
Local tooling can run the pure module and integration tests without a database. Browser suite requires a working Chromium executable; GitHub CI installs official Playwright Chromium. Capture outputs are workflow artifacts, not fabricated screenshots. The local environment lacked Chromium's underlying executable and the Neon dependency was not cached, so full local browser/backend certification is pending CI.
