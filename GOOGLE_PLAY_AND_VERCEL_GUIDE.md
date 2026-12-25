# AETHER DRIFT // ZERO-G v2.0 — Vercel & Google Play Store Publishing Guide

## Step 1: Deploy to Vercel (Free HTTPS URL)
Option A — **Vercel Dashboard (1-Click from GitHub)**:
1. Push this folder to a GitHub repository (or drag-and-drop via Vercel CLI).
2. On [vercel.com/new](https://vercel.com/new), import the repository with Framework Preset: **Other** (static site, no build step needed).
3. Vercel automatically uses `vercel.json` and gives you a live HTTPS URL such as `https://aether-drift-zero-g.vercel.app`.

Option B — **Vercel CLI**:
```bash
npm i -g vercel
vercel --prod
```

## Step 2: Generate the Google Play `.aab` (Trusted Web Activity)
1. Replace `REPLACE-WITH-YOUR-VERCEL-DOMAIN.vercel.app` in `twa-manifest.json` with your live Vercel domain.
2. Run Bubblewrap to build and sign your Android App Bundle (`.aab`):
   ```bash
   npx @bubblewrap/cli update
   npx @bubblewrap/cli build
   ```
   This outputs `app-release-bundle.aab` and `android.keystore` (keep `android.keystore` safe!).

## Step 3: Verify Fullscreen TWA (`assetlinks.json`)
1. Upload `app-release-bundle.aab` to your **Google Play Console** (Internal or Closed Testing track).
2. In Play Console, go to **Setup → App signing** and copy the **SHA-256 certificate fingerprint**.
3. Paste that SHA-256 fingerprint into `.well-known/assetlinks.json` and redeploy to Vercel.
4. Once live at `https://<your-vercel-domain>/.well-known/assetlinks.json`, Chrome removes the browser address bar so the game launches in true fullscreen.

## Step 4: Google Play Console Compliance Answers
- **Privacy Policy URL**: `https://<your-vercel-domain>/privacy.html`
- **Data Safety**: Select **"No, this app does not collect or share any user data"** (all progress is stored locally on-device in `localStorage`).
- **Ads**: Select **"No, my app does not contain ads"**.
- **Content Rating (IARC)**: Fantasy/sci-fi spacecraft combat with no blood/gore → typically rates **Everyone (E) / PEGI 7**.
- **Target Devices**: Works on Android phones, tablets, Chromebooks, and PC (adaptive Touch + Gamepad + Keyboard/Mouse).
