# AI Virtual Try-On Plugin (`ai-tryon-plugin`)

Embeddable, CSP-safe AI Virtual Try-On plugin and Admin Dashboard for e-commerce storefronts (ready for **Magento 2** integration) powered by **Photoroom v2/edit**, **Express + TypeScript**, **Prisma + PostgreSQL**, and **React + Vite + Shadow DOM**.

```
[Shopper Browser / Magento 2] ──(widget.js + x-store-key + Origin)──▶ [Express Backend] ──▶ [Photoroom v2/edit]
                                                                               │
[Magento / PIM Push or Pull] ──(x-integration-secret)──────────────────────────┼──▶ [PostgreSQL + Local Private Storage]
```

## Core Invariants
1. **Shopper photo only:** Customers upload only their own person photo. `POST /api/v1/tryon/generate` accepts strictly `{ productId, uploadId }`.
2. **Server-verified garments:** Garment images are imported/stored server-side in private storage; the browser never supplies a garment image or URL.
3. **Backend-only Photoroom key:** `PHOTOROOM_API_KEY` never leaves the backend.
4. **Audience & kids guardrails:** Products require an admin-set `audience`; kids uploads (`BOYS`/`GIRLS`) require guardian confirmation and expire in `KIDS_UPLOAD_RETENTION_HOURS` (default `2`h).

## Quick Start (Docker Compose)
```bash
cp .env.example .env
docker compose up -d --build
docker compose exec backend npx prisma migrate deploy --schema=prisma/schema.prisma
docker compose exec backend npx tsx prisma/seed.ts
```

## Quick Start (Local Development)
```bash
npm install
npm run prisma:generate
npm run dev
```

## Documentation
- [Handover Guide](docs/HANDOVER.md) — Architecture, data flows, retention, and troubleshooting
- [Platform-Neutral Integration](docs/INTEGRATION.md) — Widget contract, Sync API, auth, and error codes
- [Magento 2 Integration Guide](docs/INTEGRATION_MAGENTO.md) — Step-by-step for Magento developers
- [Go-Live Checklist](docs/GO_LIVE_CHECKLIST.md) — Production readiness & Photoroom upgrade steps
- [Configuration Reference](docs/CONFIG.md) — Every environment variable
- [Admin Guide](docs/ADMIN.md) — Audience rules and product photo quality guidance
- [Security](docs/SECURITY.md) — Threat model, self-declaration limits, and kids photo handling
- [OpenAPI Spec](docs/openapi.json) & [Postman Collection](docs/postman/ai-tryon-plugin.postman_collection.json)
