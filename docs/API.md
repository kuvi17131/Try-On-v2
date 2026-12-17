# API Reference

All errors return a consistent envelope:
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Safe, user-facing description"
  }
}
```

## Health
- `GET /api/health` → `{ "status": "ok", "timestamp": "...", "mode": "sandbox" }`

## Storefront & Widget Endpoints
Require `x-store-key` header (public store key, matched via SHA-256 hash and Origin allowlist).
Try-On endpoints also manage an anonymous shopper session via `x-session-token` header / `tryon_session` httpOnly cookie.

### Products
- `GET /api/v1/products?category=` → `{ products: ProductDTO[], categories: string[] }` (active products only, short-lived signed `imageUrl`, includes `sizeChartId`, `hasSizeChart`, `audience`, `productType`, `tryOnAvailableFor`; never exposes storage keys)
- `GET /api/v1/products/:id` → `{ product: ProductDTO }`
- `POST /api/v1/products/:id/size-recommendation` (`application/json`, strict `{ unit: 'CM'|'IN', height, chest?, waist?, hips?, fitPreference: 'SLIM'|'REGULAR'|'LOOSE' }`) → deterministic size recommendation (`{ available: true, recommendedSize, alternativeSize?, confidence, perMeasurement, missingInputs, disclaimer }` or `{ available: false, reason }`). Does not call Photoroom, does not use quota, and does not store or log measurements.

### Upload
- `POST /api/v1/tryon/upload` (`multipart/form-data`, field `photo` only, `consent=true` required, `section` required: `MENSWEAR|WOMENSWEAR|BOYS|GIRLS`, `guardianConfirmed=true` required when `section` is `BOYS` or `GIRLS`) → `201 { uploadId, mimeType, fileSize, section, isKidsSection, expiresAt }`
- `GET /api/v1/tryon/upload/:uploadId` → `{ uploadId, mimeType, fileSize, section, isKidsSection, expiresAt, previewUrl }`

### Try-On
- `POST /api/v1/tryon/generate` (`application/json`, strict `{ productId, uploadId }`) → `202 { jobId, status, productId, uploadId, duplicate? }`. Returns `422 PRODUCT_AUDIENCE_NOT_SET` if product has no audience, or `422 AUDIENCE_MISMATCH` if `isCompatible(upload.section, product.audience)` is false (without creating a job, reserving quota, or calling Photoroom).
- `GET /api/v1/tryon/history` → `{ jobs: TryOnJobResponse[] }`
- `GET /api/v1/tryon/:jobId` → `{ jobId, status, productId, productName, productImageUrl, uploadId, sandbox, resultUrl?, errorCode?, errorMessage?, createdAt, completedAt? }`
- `DELETE /api/v1/tryon/:jobId` → `204` (deletes result object and job)
- `DELETE /api/v1/tryon/:jobId/photo` → `204` (deletes result object, job, uploaded photo object, and upload record)

### Usage
- `GET /api/v1/usage` → `{ total, success, failed, dailyUsed, dailyLimit, dailyRemaining, monthlyUsed, monthlyLimit, monthlyRemaining, mode }`

## Admin Endpoints
Protected by `tryon_admin` httpOnly JWT cookie (`POST /api/v1/admin/login`).

- `POST /api/v1/admin/login` (`{ email, password }`)
- `POST /api/v1/admin/logout`
- `GET /api/v1/admin/me`
- `GET /api/v1/admin/stores`
- `POST /api/v1/admin/stores/:storeId/rotate-key`
- `GET /api/v1/admin/products`
- `POST /api/v1/admin/products` (`multipart/form-data`, `image` field, required `audience`, `productType`, `photoAcknowledged=true` when `tryOnEnabled=true`)
- `POST /api/v1/admin/products/check-image` (`multipart/form-data`, `image` field) → `GarmentImageQualityReport`
- `POST /api/v1/admin/products/bulk-audience` (`{ productIds, audience }`)
- `GET /api/v1/admin/products/export-csv`
- `POST /api/v1/admin/products/import-csv` (`{ storeId, csv }`)
- `PATCH /api/v1/admin/products/:productId`
- `GET /api/v1/admin/history`
- `GET /api/v1/admin/status`
- `POST /api/v1/admin/status/live-check`
- `GET /api/v1/admin/size-charts`
- `POST /api/v1/admin/size-charts`
- `PUT /api/v1/admin/size-charts/:chartId`
- `POST /api/v1/admin/size-charts/:chartId/duplicate`
- `DELETE /api/v1/admin/size-charts/:chartId`
