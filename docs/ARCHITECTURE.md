# Architecture

## Overview

The system is structured as an npm workspaces monorepo with strict separation between the browser storefront/widget, the Express API backend, and external services (Supabase PostgreSQL, Supabase Private Storage, Photoroom v2/edit).

```
Browser (Storefront / Shadow DOM Widget)
  │  x-store-key + x-session-token (HMAC-signed)
  ▼
Express Backend (apps/backend)
  ├── routes -> controllers -> services -> repositories -> Prisma -> Supabase PostgreSQL
  ├── Sharp image validation (person photo normalization & EXIF stripping)
  ├── SupabaseStorageService (private bucket, short-lived signed URLs)
  └── PhotoroomProvider -> POST https://image-api.photoroom.com/v2/edit
```

## Backend Layering

- **Routes (`src/routes/`)**: HTTP routing, Multer memory upload (`photo` field only), and route-specific rate limiters.
- **Controllers (`src/controllers/`)**: Zod request validation and HTTP status mapping.
- **Services (`src/services/`)**: Business logic (`product`, `upload`, `tryon`, `storage`, `usage`).
- **Providers (`src/providers/`)**: `TryOnProvider` interface and `PhotoroomProvider` implementation.
- **Repositories (`src/repositories/`)**: Prisma data access, atomic quota reservation (`pg_advisory_xact_lock`), and duplicate-job locking (`active_lock_key`).

## Try-On Job Lifecycle

1. Shopper uploads their photo with `consent=true` (`POST /api/v1/tryon/upload`).
2. Shopper triggers generation with `{ productId, uploadId }` (`POST /api/v1/tryon/generate`).
3. Backend verifies upload ownership/expiry, verifies product ownership/`is_active`/`try_on_enabled`, enforces duplicate protection via `active_lock_key`, and atomically reserves global sandbox quota in a PostgreSQL transaction.
4. Backend returns `202 Accepted` with `jobId` and processes the Photoroom call asynchronously in-process.
5. On startup, `TryOnService.sweepStaleJobs()` marks any stale `PENDING`/`PROCESSING` jobs from prior crashes as `FAILED`.
6. A 15-minute interval job purges expired `Upload` records and their private storage objects.
