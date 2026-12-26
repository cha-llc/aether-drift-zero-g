# Dedicated Independent Neon Backend Setup (Aether Drift: Zero-G v6.0)

> **Isolation requirement:** Aether Drift: Zero-G MUST use its own dedicated Neon PostgreSQL project. Do **not** use Supabase and do **not** share a database, role, or credentials with EmpireOS, CHA Insurance Agency LLC, or its website.

## Architecture

- **Public static output (`dist/`):** Built by `node scripts/build.mjs` (`vercel.json` sets `"outputDirectory": "dist"`). Only client files (`index.html`, `privacy.html`, `manifest.webmanifest`, `sw.js`, `src/`, `icons/`, `audio/`, `.well-known/`) are deployed as static assets. Server files (`api/`, `db/`, `scripts/`, `tests/`) and docs (`*.md`) are never served publicly.
- **Vercel Serverless API (`/api/*`):**
  - `GET /api/health` — Reports `service`, `version`, `isolation: "dedicated-independent"`, and `db` (`unconfigured` | `neon-connected` | `neon-error` | `config-error`). Returns HTTP `503` on database/configuration errors.
  - `GET / POST /api/leaderboard` — Validated global Top 10 leaderboard (strict ship/difficulty/mode allowlists, sector `1–12`, score `1–50,000,000`, rate limits, optional Bearer session verification).
  - `GET / POST /api/profile` — Authenticated cloud pilot saves (`register`, `login`, `logout`, `save`). Passwords/PINs use per-user salted `scrypt`; session tokens are opaque SHA-256-hashed Bearer tokens; saves enforce ownership and optimistic concurrency (`profile_version`).
  - `GET / POST /api/coop` — Live Co-Op Double Boss Raid rooms (`host`, `join`, `signal`, `sync`, `leave`). Issues per-member Bearer tokens (`host`/`guest`), prevents room hijacking/collisions (`401`/`409`), relays WebRTC SDP signaling only to members, persists atomic `boss_state` and monotonic `coop_events.seq`, and cleans up expired rooms (15-min TTL).
- **Security headers (`vercel.json`):** Enforces `Content-Security-Policy`, `HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `no-store` on `/api/*`, and strict CORS allowlist in `api/_neon.js`.

## Activate the Dedicated Neon Database

1. Create a **brand-new** project in [Neon Console](https://console.neon.tech) (e.g., `aether-drift-zero-g`, Free Tier).
2. Open the Neon SQL Editor (or run `psql "$DATABASE_URL_UNPOOLED" -f db/migrations/001_init.sql`) and execute [`db/migrations/001_init.sql`](./db/migrations/001_init.sql).
   - *(The API also runs idempotent table and index creation on first connection. Explicit migration remains the preferred setup.)*
3. Copy the pooled connection string (`postgresql://...neon.tech/neondb?sslmode=require`).
4. In **Vercel Dashboard → Aether Drift Project → Settings → Environment Variables**, add:
   - `DATABASE_URL` = *(your dedicated Neon connection string)* — apply to **Production** and **Preview**.
   - Optional: `ALLOWED_ORIGINS` = comma-separated custom domains (defaults allow the production HTTPS alias, project previews under the existing Vercel account, and local development. Additional HTTPS origins must be explicitly configured).
5. Redeploy in Vercel.
6. Verify live connectivity:
   - `curl -sS https://aetherdriftzero.vercel.app/api/health` should return `"ok": true, "db": "neon-connected"`.
   - `curl -sI https://aetherdriftzero.vercel.app/api/health.js` must not expose JavaScript source (a JSON API response or HTTP 404 is acceptable, depending on route normalization).
   - Never commit `.env` files or real credentials; see `.env.example` for variable names.
