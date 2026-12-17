# AI Virtual Try-On Plugin (`ai-tryon-plugin`)

Embeddable AI virtual try-on plugin and demo e-commerce storefront powered by the **Photoroom Image Editing API v2/edit** (Sandbox Mode), **Supabase PostgreSQL + Private Storage**, **Express + TypeScript**, and **React + Vite + Shadow DOM**.

## Core Invariants

1. **Shopper photo only**: Customers upload only their own photo. No garment upload, garment URL, garment ID, or prompt is ever accepted from the browser.
2. **Strict generate contract**: `POST /api/v1/tryon/generate` accepts `{ productId, uploadId }` only (Zod `.strict()`).
3. **Server-verified garment & audience**: The backend verifies store key, product ownership, `is_active`, `try_on_enabled`, and collection-vs-audience compatibility (`MENSWEAR`/`WOMENSWEAR`/`BOYS`/`GIRLS` vs `Product.audience`) before fetching the official garment image server-side.
4. **Backend-only Photoroom calls**: `PHOTOROOM_API_KEY` never appears in frontend bundles, logs, or Git.
5. **Private storage & signed URLs**: Uploads and try-on results live in a private Supabase Storage bucket and are accessed via short-lived signed URLs.

## Workspace Layout

- `apps/frontend` — React storefront, Admin panel (`/admin`), and Shadow DOM widget build (`widget.js`)
- `apps/backend` — Express API, Prisma repositories, Sharp image validation, Photoroom provider, quota & retention
- `packages/shared-types` — Shared TypeScript DTOs
- `prisma` — PostgreSQL schema (`schema.prisma`) and development seed (`seed.ts`)
- `scripts/smoke-test.ts` — Direct Photoroom Sandbox smoke test
- `examples/host-page.html` — Plain static HTML host page embedding `widget.js`
- `docs/` — Architecture, API, Admin ([docs/ADMIN.md](docs/ADMIN.md)), Photoroom, Widget, Security, Supabase, and Deployment guides

## Quick Start (Local Mode — SQLite & Local Storage)

See [docs/LOCAL.md](docs/LOCAL.md) for full local setup:
```bash
npm install
npm run local:setup
npm run dev
```

## Quick Start (Hosted / Supabase Mode)

1. Copy `.env.example` to `.env` and fill in your Supabase and Photoroom Sandbox credentials.
2. Install dependencies and generate the Prisma client:
   ```bash
   npm install
   npm run prisma:generate
   ```
3. Run database migrations and seed the demo store:
   ```bash
   npm run prisma:migrate
   npm run prisma:seed
   ```
4. Start backend (`:5000`) and frontend (`:5173`):
   ```bash
   npm run dev
   ```
5. Build everything (including `apps/frontend/dist/widget.js`):
   ```bash
   npm run build
   ```
6. Run tests and lint:
   ```bash
   npm test
   npm run lint
   ```
