# Local Deployment Guide (SQLite + Local Private Storage)

This repository includes a zero-cloud local mode using **SQLite** (`prisma/local.db`) and **local private storage** (`apps/backend/local-storage/`).

## 1. Prerequisites
- Node.js 20+
- A Photoroom Sandbox API key (`sandbox_...`) in `.env` (`PHOTOROOM_API_KEY=...`)

## 2. Setup Local Database & Seed
From the repository root:

```bash
npm run local:setup
```

This generates the SQLite Prisma client (`prisma/schema.local.prisma`), pushes the schema to `prisma/local.db`, creates a demo store (`Atelier Demo Store`), writes `apps/frontend/.env.local` with `VITE_STORE_KEY`, and seeds 4 starter products plus **Example Standard Tops Chart (CM)** (assigned to the `Tops` products).

## 3. Start Servers
```bash
npm run dev
```

- Storefront: `http://localhost:5173`
- Admin Dashboard: `http://localhost:5173/admin` (credentials in `.env`: `ADMIN_EMAIL` / `ADMIN_PASSWORD_HASH`)
- Backend API: `http://localhost:5000`
