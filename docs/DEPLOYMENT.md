# Deployment Guide

This guide walks through deploying the prototype manually across **GitHub**, **Supabase**, **Render** (free web service), and **Firebase Hosting**.

---

## Step 1: GitHub (Repository Root)

Run from the repository root (`ai-tryon-plugin/`):

```bash
git init
git add .
git status   # Verify .env is NOT listed (excluded by .gitignore)
git commit -m "Initial AI Virtual Try-On prototype"
git branch -M main
git remote add origin https://github.com/<YOUR_USER>/<YOUR_REPO>.git
git push -u origin main
```

### Rotating a Leaked Key
- **Photoroom**: Revoke the key in the Photoroom Developer Dashboard, generate a new `sandbox_...` key, and update `PHOTOROOM_API_KEY` in Render.
- **Store Key**: Use Admin (`/admin` → Stores → **Rotate Store Key**).
- **Supabase Service Role / Session Secret**: Rotate in Supabase Settings → API, update `SUPABASE_SERVICE_ROLE_KEY` / `SESSION_SECRET` in Render, and redeploy.

---

## Step 2: Supabase (Database & Private Storage)

1. Create a new project in [Supabase](https://supabase.com).
2. In **Project Settings → Database**, copy:
   - **Connection pooling (Transaction, port 6543)** → `DATABASE_URL` (append `?pgbouncer=true`)
   - **Direct connection (port 5432)** → `DIRECT_URL`
3. In **Project Settings → API**, copy `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
4. In **Storage**, create a **private** bucket named `tryon-images` (ensure **Public** is unchecked).
5. Put these values in your local `.env` temporarily to run migrations and seed from the repository root:

```bash
# Directory: ai-tryon-plugin/
npx prisma migrate deploy --schema=prisma/schema.prisma
npm run prisma:seed
```

Copy the **Store Key** printed once by `prisma:seed` for your frontend configuration.

---

## Step 3: Render (Backend API)

1. Push your repo to GitHub, then in [Render](https://render.com) click **New → Blueprint** (uses `render.yaml`) or **New → Web Service**.
2. Set every secret environment variable in Render's **Environment** tab:
   - `FRONTEND_URL`: `https://<YOUR-FIREBASE-APP>.web.app` (update after Step 4 if needed)
   - `API_BASE_URL`: `https://<YOUR-RENDER-SERVICE>.onrender.com`
   - `DATABASE_URL`, `DIRECT_URL`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET=tryon-images`
   - `PHOTOROOM_API_KEY` (`sandbox_...`), `PHOTOROOM_API_URL=https://image-api.photoroom.com/v2/edit`, `PHOTOROOM_MODE=sandbox`
   - `SESSION_SECRET` (random 64-char hex)
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` (generate with `node -e "console.log(require('bcryptjs').hashSync('YourPassword', 10))"`)
3. Deploy and verify `GET https://<YOUR-RENDER-SERVICE>.onrender.com/api/health` returns `{"status":"ok","mode":"sandbox"}`.

---

## Step 4: Firebase Hosting (Frontend & `widget.js`)

Run from `apps/frontend/` (for build) and repository root (for Firebase CLI):

```bash
# Directory: ai-tryon-plugin/apps/frontend
# Set VITE_API_BASE_URL and VITE_STORE_KEY in apps/frontend/.env.production
npm run build

# Directory: ai-tryon-plugin/
npm install -g firebase-tools
firebase login
firebase init hosting   # Choose existing project, set public directory to apps/frontend/dist, SPA rewrite = Yes
firebase deploy --only hosting
```

After deploying:
1. Update `FRONTEND_URL` in Render to your Firebase URL (`https://<PROJECT_ID>.web.app`).
2. Ensure the demo store's `website_domain` in Supabase (`Store` table) matches your Firebase domain.

---

## Step 5: Verification Checklist & Troubleshooting

- [ ] `GET /api/health` returns 200 `{ status: "ok", mode: "sandbox" }`
- [ ] Storefront loads products from Supabase DB with signed image URLs
- [ ] `https://<PROJECT_ID>.web.app/widget.js` loads with `Access-Control-Allow-Origin: *`
- [ ] Uploading a person photo + consent + Generate produces a watermarked try-on image
- [ ] `/admin` login works and displays daily/monthly sandbox usage

### Free-Tier & Sandbox Limits
- **Render Free Tier**: Spins down after 15 minutes of inactivity (30–60s cold start). Restarts clear in-memory state; jobs are DB-backed and stale `PROCESSING` jobs are marked `FAILED` on startup.
- **Supabase Free Tier**: Projects pause after 7 days of inactivity.
- **Photoroom Sandbox**: Output images are watermarked and capped at **100 calls/day** and **1,000 calls/month**. Production deployment requires a **paid Photoroom plan** that includes Virtual Try-On, plus a formal privacy and consent review.
