# Security Architecture & Controls

## Invariants & Access Controls
- **No customer garment input**: `POST /api/v1/tryon/upload` accepts only the `"photo"` file field; `POST /api/v1/tryon/generate` uses Zod `.strict()` to accept only `{ productId, uploadId }`.
- **Store authentication**: Public `x-store-key` is SHA-256 hashed and compared in constant time (`crypto.timingSafeEqual`) against `Store.api_key_hash`, paired with `Origin` validation against `Store.website_domain`.
- **Shopper sessions**: Anonymous sessions use HMAC-SHA256 signed tokens (`SESSION_SECRET`). Every `Upload` and `TryOnJob` is scoped to `user_id` and `store_id`.
- **Admin authentication**: Separate `POST /api/v1/admin/login` using `bcrypt` against `ADMIN_PASSWORD_HASH`, issuing an `httpOnly` JWT cookie (`tryon_admin`).

## Image & Network Hardening
- **Upload validation**: Sharp verifies JPEG/PNG/WEBP magic bytes and dimensions (`256px`–`8192px`), applies EXIF orientation, strips metadata, resizes longest side to `<= 2048px`, and re-encodes.
- **SSRF protection**: Any remote `official_image_url` fallback requires HTTPS and blocks private/loopback/link-local IP ranges after DNS resolution.
- **Rate limiting**: `express-rate-limit` applies general, upload, strict generate (per IP + session), size-recommendation, and admin login limits.
- **Log redaction**: `logger.ts` redacts keys, cookies, signed URLs, and buffers.
- **Size-recommendation measurement privacy**: `POST /api/v1/products/:id/size-recommendation` processes body measurements strictly in memory against the store's `SizeChart`. Measurements are never persisted to the database, never logged, and never forwarded to Photoroom (and weight is never requested or accepted). Storing measurements in the future would require a separate explicit consent flag.

## Dependency Audit Notes
- `npm audit` during development reported `multer@1.4.5-lts.2` deprecation/advisories (1.x branch). Upgrading to `multer@2.x` when convenient is recommended; we mitigate risk by using memory storage, `fileSize` limits, `files: 1`, single-field `"photo"` filtering, and full Sharp image re-encoding.
