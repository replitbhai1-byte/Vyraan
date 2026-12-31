# VYRAAN — Cloudflare Workers Builds & Node.js Backend Deployment Guide

## Architecture Summary
VYRAAN preserves **100% of its original functionality** without disabling or mocking anything:
- **Cloudflare Workers (`worker.ts` + `./dist`)**: Serves the React/Vite storefront SPA from edge static assets and proxies `/api/*`, `/media/*`, `/robots.txt`, and `/sitemap.xml` directly to the Node.js backend (`BACKEND_ORIGIN`).
- **Node.js Backend (`server.ts` via `Dockerfile`)**: Runs Express, PostgreSQL (`pg` + Drizzle), **Sharp** (WebP conversion, resizing, compression, thumbnail generation), **Firebase Admin** (Google RS256 ID token verification via public certs), **Gemini AI Personal Shopper**, and **Direct UPI QR** payments.

> Sharp, `firebase-admin`, direct TCP PostgreSQL (`pg`), and Express `app.listen()` require a Node.js runtime and cannot run natively inside Cloudflare Workers isolates. Using `worker.ts` as an edge proxy keeps every feature real, fast, and secure.

---

## 1. Deploy the Node.js Backend (`server.ts`)
Deploy the repository (using the included `Dockerfile`) to **Cloud Run**, **Railway**, **Render**, or **Fly.io**.

Required Node.js backend environment variables:
- `NODE_ENV=production`
- `PORT=3000`
- `DATABASE_URL` **OR** (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`) — points to your existing PostgreSQL database (no data is reset or dropped)
- `PGSSLMODE=require` (if your PostgreSQL host enforces TLS)
- `FIREBASE_PROJECT_ID` (matches your Firebase project; falls back to `firebase-applet-config.json`)
- `INITIAL_ADMIN_EMAIL=velaroux11@gmail.com`
- `SESSION_SECRET` (generate a strong 32+ byte random string)
- `GEMINI_API_KEY` (for Ask VYRAAN AI)
- `APP_URL` (your public Cloudflare frontend URL, e.g. `https://vyraan.in`)
- Optional: `ALLOWED_ORIGINS` (comma-separated frontend domains), `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `MSG91_AUTH_KEY`, `RESEND_API_KEY`

Verify the backend is healthy by opening:
```
https://<your-backend-host>/api/health
```
It should return JSON `{ "ok": true, "integrations": { ... } }`.

---

## 2. Configure GitHub-Connected Cloudflare Workers Builds
In **Cloudflare Dashboard → Workers & Pages → Create / Settings → Builds**:
- **GitHub Repository:** `replitbhai1-byte/Vyraan`
- **Production Branch:** `main`
- **Root Directory:** `/`
- **Build Command:** `bun run build`
- **Deploy Command:** `npx wrangler deploy`
- **Synced Lockfile:** `bun.lock` and `package-lock.json` pinned to `vite 7.2.7`, `esbuild ^0.25.4`, `@vitejs/plugin-react ^5.2.0`

### Required Cloudflare Worker Variable / Binding
- **Binding (auto-configured in `wrangler.jsonc`):** `ASSETS` → `./dist` (SPA fallback)
- **Variable (set in Worker Settings → Variables and Secrets):**
  - `BACKEND_ORIGIN` = `https://<your-backend-host>` (NO trailing slash, e.g. `https://vyraan-api.up.railway.app`)

> If `BACKEND_ORIGIN` is not set yet, `worker.ts` returns a clear JSON `503` error instead of HTML `index.html`, preventing the blank white screen `.map()` crash.

---

## 3. Firebase Authorized Domains
In **Firebase Console → Authentication → Settings → Authorized Domains**, add your production Cloudflare domain (hostname only, no `https://` or path):
- Your `*.workers.dev` domain (if used)
- Your custom domain (e.g. `vyraan.in`, `www.vyraan.in`)

This fixes `Firebase: Error (auth/unauthorized-domain)` for Google Sign-In on production domains.

---

## 4. Pushing Updates to GitHub (`main`)
```bash
git add .
git commit -m "Repair blank screen, harden API/store, add Cloudflare Worker proxy & Docker backend config"
git push origin main
```
Cloudflare Workers Builds will automatically run `bun run build` and `npx wrangler deploy`.
