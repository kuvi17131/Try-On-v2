# Cleanup & Inventory Report

Generated prior to production handover cleanup on branch `chore/production-handover`.

## Tooling Run
- **Circular dependency scan (`madge --circular --extensions ts,tsx apps/backend/src apps/frontend/src`)**: 74 files processed, **0 circular dependencies** found.
- **Unused export scan (`ts-prune`)**: Run on `apps/backend/tsconfig.json` and `apps/frontend/tsconfig.json` (see Unused Exports below). Note: `knip` failed to run on Windows due to Application Control policy blocking `@oxc-parser` native `.node` binding; `ts-prune` + `depcheck` + `Select-String` were used instead.
- **Dependency scan (`depcheck`)**: Run on `apps/backend` and `apps/frontend`.
- **Leftover & Env scan (`Select-String`)**: Scanned `apps/*/src/**` for `console.log`, `TODO`, `FIXME`, `supabase`, `firebase`, `render.yaml`, `ext/`, `extension`.

## Inventory & Decisions

### 1. Hosting & Cloud-Vendor Files
| Item | Location | Decision | Reason |
| --- | --- | --- | --- |
| `firebase.json` | root | **REMOVE** | Cloud-vendor hosting config; backend/frontend will be self-hosted (Docker). |
| `render.yaml` | root | **REMOVE** | Render PaaS config; replaced by multi-stage `Dockerfile` + `docker-compose.yml`. |
| `docs/DEPLOYMENT.md` | `docs/` | **REMOVE** | References Render/Firebase/Supabase; replaced by `docs/HANDOVER.md` & `docs/GO_LIVE_CHECKLIST.md`. |
| `docs/SUPABASE.md` | `docs/` | **REMOVE** | Supabase-specific setup guide; Postgres is standard Prisma + Docker. |
| `SupabaseStorageService` | `apps/backend/src/services/storage.service.ts` | **REMOVE** | Supabase Storage driver removed; keep `StorageProvider` interface + `LocalStorageService`. |
| `@supabase/supabase-js` | `apps/backend/package.json` | **REMOVE** | Unused once `SupabaseStorageService` is removed. |

### 2. Chrome Extension Leftovers
| Item | Location | Decision | Reason |
| --- | --- | --- | --- |
| `apps/extension`, `/api/v1/ext/*`, `Install`, `ExternalProduct`, `EXT_*`/`CHROME_*` | N/A | **VERIFIED ABSENT** | Not present in this repository. |

### 3. Demo-Only Code, Assets & Scripts
| Item | Location | Decision | Reason |
| --- | --- | --- | --- |
| Demo storefront pages (`HomePage.tsx`, `ProductsPage.tsx`, `ProductDetailPage.tsx`, `Navbar.tsx`, `CartDrawer.tsx`, `ProductCard.tsx`, `ProductDetails.tsx`, `useCart.ts`) | `apps/frontend/src/` | **REMOVE** | Demo-only storefront UI; Admin dashboard (`/admin`) and `widget.js` are kept, plus minimal `examples/host-page.html`. |
| Placeholder garment JPEGs | `apps/backend/seed-assets/*.jpg` | **REMOVE** | Placeholder demo assets; real garments come from Magento / sync API. |
| `prisma/seed.ts` (Supabase + placeholder products) & `prisma/seed.local.ts` | `prisma/` | **REPLACE** | Replace with minimal `prisma/seed.ts` that seeds only the initial store (no placeholder products). |

### 4. Unused Exports, Logs & Env Vars
| Item | Location | Decision | Reason |
| --- | --- | --- | --- |
| `fetchHealth`, `fetchTryOnHistory`, `setStoreKey` | `apps/frontend/src/services/api.ts` | **REMOVE** | Unused exports flagged by `ts-prune`. |
| `TryOnSessionProduct` | `apps/frontend/src/types/store.ts` | **REMOVE** | Unused type flagged by `ts-prune`. |
| `console.log` in `logger.ts` | `apps/backend/src/utils/logger.ts` | **REPLACE** | Replaced with `pino` structured JSON logger with redaction in Step 3. |
| `STORAGE_DRIVER`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`, `DIRECT_URL` | `.env.example`, `env.ts`, `schema.prisma` | **REMOVE** | Supabase-only env vars; local storage driver + standard `DATABASE_URL` used instead. |
| `tailwindcss`, `postcss`, `autoprefixer` | `apps/frontend/package.json` | **KEEP** | Used by Vite/PostCSS (`index.css`); `depcheck` false positive. |
