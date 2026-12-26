# Backend & Neon Free Tier Setup (Aether Drift: Zero-G)

Your game now includes:
1. **GitHub Actions CI (`.github/workflows/ci.yml`)** — Automatically syntax-checks all client/API JavaScript, validates `manifest.webmanifest`, `vercel.json`, `twa-manifest.json`, `assetlinks.json`, and verifies every Service Worker asset on every push to `main`.
2. **Vercel Edge Hardening (`vercel.json`)** — Enforces `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Permissions-Policy`, immutable caching for `/audio/*` and `/icons/*`, and `no-store` for `/api/*`.
3. **Zero-Dependency Vercel Serverless + Neon PostgreSQL API (`/api/`)**:
   - `GET /api/health` — Checks live Neon database connectivity (`local-fallback` when unconfigured, `neon-connected` once linked).
   - `GET/POST /api/leaderboard` — Global Top Sorties leaderboard stored in Neon PostgreSQL (auto-creates table on first call).
   - `GET/POST /api/profile` — Optional cloud save backup keyed by pilot callsign.
   - `GET/POST /api/coop` — Live Co-Op Squad room directory, presence heartbeats, and shared Double Boss Raid state relay (`coop_rooms` table).

## Connect Your Free Neon Account in 2 Minutes

1. Sign up / log in at **https://neon.tech** (Free Tier: 0.5 GB storage, autoscaling, zero cost) and create a project (e.g. `aether-drift`).
2. Copy your **Connection String** (`postgresql://user:pass@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require`).
   - *Alternative:* In your **Vercel Dashboard → Project → Integrations → Browse Marketplace**, install the official **Neon** integration — it sets `DATABASE_URL` automatically!
3. In **Vercel Dashboard → Project → Settings → Environment Variables**, add:
   - Name: `DATABASE_URL`
   - Value: *(your Neon connection string)*
   - Environments: Production, Preview, Development
4. Trigger a redeploy in Vercel (or push any commit).
5. Visit `https://aetherdriftzero.vercel.app/api/health` — it will return:
   ```json
   { "ok": true, "service": "aether-drift-zero-g", "db": "neon-connected" }
   ```
   The `leaderboard` and `pilot_profiles` tables are created automatically on the first request.
