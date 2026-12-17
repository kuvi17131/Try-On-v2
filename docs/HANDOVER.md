# System Handover Guide

## 1. System Overview
The AI Virtual Try-On Plugin is a standalone service that embeds into an existing e-commerce storefront (such as Magento 2) via a single Shadow DOM script (`widget.js`), backed by an Express + TypeScript API, PostgreSQL (Prisma), private local filesystem storage, and Photoroom's `v2/edit` API.

```
┌───────────────────────────┐        ┌──────────────────────────────────┐
│   Magento 2 Storefront    │        │       Try-On Backend (:5000)     │
│  <script src="widget.js"  │───────▶│  /widget/widget.js               │
│   data-store-key="..."    │  HTTPS │  /api/v1/widget/config?sku=...   │
│   data-sku="SKU-1">       │        │  /api/v1/tryon/*                 │
└───────────────────────────┘        │  /api/v1/integration/*           │
                                     │  /api/v1/admin/*                 │
┌───────────────────────────┐        └───────────┬──────────────────────┘
│  Magento Admin / Cron     │────────────────────┤
│  (Push API or Pull Sync)  │  Server Secret     ▼
└───────────────────────────┘        ┌──────────────────────────────────┐
                                     │ PostgreSQL + Local Private Store │
                                     │ Photoroom v2/edit (backend-only) │
                                     └──────────────────────────────────┘
```

## 2. Module Breakdown
- `apps/backend/src/modules/integration/`: Server-to-server SKU upsert, batch sync (up to 100), activation/deactivation, SSRF-hardened image import.
- `apps/backend/src/catalogue/`: `CatalogueSource` interface + `MagentoRestCatalogueSource` pull adapter + `SyncRun` tracker.
- `apps/backend/src/services/`: `product.service.ts` (SKU/ID resolution, widget config eligibility), `upload.service.ts` (Sharp validation, kids retention, purge), `tryon.service.ts` (audience compatibility, quota lock, async Photoroom job), `sizeRecommendation.service.ts` (in-memory size chart matching).
- `apps/backend/src/providers/`: `TryOnProvider` interface + `PhotoroomProvider` (`sandbox` & `production`).
- `apps/frontend/`: Admin Dashboard (`/admin` — Stores, Catalogue, Size Charts, Integration, Usage, Status) and standalone `widget.js` IIFE bundle.
- `integrations/magento-reference/`: **UNTESTED** Magento 2 module starter (`Vendor_AiTryOn`).

## 3. Data & Photo Flow
1. **Catalogue Sync:** Official garment images are fetched server-side from `INTEGRATION_IMAGE_HOSTS`, validated with Sharp (EXIF applied, max 2048px, min `GARMENT_MIN_SHORT_SIDE`), and stored in `LOCAL_STORAGE_DIR/garments/<storeId>/`.
2. **Eligibility Check:** On product page load, `widget.js` calls `GET /api/v1/widget/config?sku=...`. If ineligible, it renders nothing.
3. **Shopper Upload:** Shopper selects a compatible collection (`MENSWEAR`, `WOMENSWEAR`, `BOYS`, `GIRLS`), confirms consent (and guardian confirmation for kids), and uploads only their own photo (`POST /api/v1/tryon/upload`).
4. **Generation:** `POST /api/v1/tryon/generate` receives strictly `{ productId, uploadId }`, verifies ownership + `isCompatible(section, audience)`, reserves quota, and calls Photoroom server-side.
5. **Result & Retention:** Results are stored privately and served via short-lived HMAC-signed URLs (`/api/v1/storage/signed`). Adult uploads expire after 24h; kids uploads (`BOYS`/`GIRLS`) and their results expire after `KIDS_UPLOAD_RETENTION_HOURS` (default `2`h).

## 4. Known Limitations
- **Audience guardrails are self-declared:** No age or gender inference is run on photos (`docs/SECURITY.md`).
- **Photoroom try-on is designed for garments:** Accessories (`productType=ACCESSORY`) default to `tryOnEnabled=false` and may render less accurately.
- **Magento reference starter is untested** against a live Magento 2 instance.

## 5. Troubleshooting
| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| **CSP blocked script or fetch** | Store CSP missing backend host | Add backend origin to `script-src`, `connect-src`, `img-src` (`csp_whitelist.xml`). Never use `unsafe-inline`. |
| **403 `ORIGIN_NOT_ALLOWED` / CORS error** | Storefront domain not in Allowed Origins | Add exact origin (including `www.` / staging) in **Admin → Integration → Allowed Origins**. |
| **Widget renders nothing** | Product `eligible: false` | Check `GET /api/v1/widget/config?sku=...` `reason` (`PRODUCT_AUDIENCE_NOT_SET`, `TRYON_DISABLED`, `PRODUCT_INACTIVE`, `GARMENT_MISSING`). |
| **429 `QUOTA_EXHAUSTED`** | Sandbox daily/monthly limit reached | Upgrade Photoroom plan or adjust `SANDBOX_DAILY_LIMIT` / `SANDBOX_MONTHLY_LIMIT`. |
| **400 `GARMENT_RESOLUTION_TOO_LOW`** | Product photo shorter side < `GARMENT_MIN_SHORT_SIDE` | Upload a higher-resolution photo (recommended `600px+`, ideally `1000px+`). |
