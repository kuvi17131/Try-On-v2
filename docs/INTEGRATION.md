# Platform-Neutral Integration Guide

## 1. Authentication Model (Two Scoped Credentials)
Every store has two separate credentials:
1. **Public Store Key (`x-store-key`)**: Safe for browser `<script>` tags. Checked together with the request `Origin` against the store's `allowedOrigins`. Cannot call `/api/v1/integration/*`.
2. **Server API Secret (`x-integration-secret` or `Authorization: Bearer <secret>`)**: Server-to-server only. Created/rotated in **Admin → Integration** (shown once, stored SHA-256 hashed). Rejected on widget/storefront routes.

## 2. Widget Contract (CSP-Friendly, Zero Inline Scripts)
Serve `widget.js` from `/widget/widget.js` (or pinned `/widget/1.0.0/widget.js`).
Current `widget.js` SRI hash:
```
sha384-1Rz5VlzmTRT/dwElR8GLeAWu6ec40MD/x1Nf7ZUwH1Z1RnsgKS50vsyx490CRFZR
```

### Auto-Init via `<script>` Data Attributes
```html
<div id="tryon-widget-container"></div>
<script
  src="https://tryon-api.example.com/widget/widget.js"
  data-store-key="store_pub_..."
  data-api-base="https://tryon-api.example.com"
  data-sku="SKU-OXFORD-001"
  data-mount="#tryon-widget-container"
  data-theme="light"
  data-size-selector="#size-select"
  data-add-to-cart-selector="#product-addtocart-button"
  defer
></script>
```
- **SPA support:** Call `window.TryOnWidget.setProduct(newSku)` or mutate `data-sku` on the `<script>` tag (observed via `MutationObserver`).
- **Events dispatched on `window`:** `tryon:opened`, `tryon:generated` (`{ sku, size }`), `tryon:error` (`{ code }`).
- **Eligibility check:** On load, the widget calls `GET /api/v1/widget/config?sku=...`. If `eligible` is `false`, it renders nothing.

## 3. Server-to-Server Catalogue Sync API
All endpoints require `x-integration-secret` and `Content-Type: application/json`.

- `PUT /api/v1/integration/products/:sku` — Upsert product by SKU
- `POST /api/v1/integration/products/batch` — Upsert up to 100 items (`{ items: [...] }`)
- `PATCH /api/v1/integration/products/:sku` — Activate/deactivate (`{ active: boolean }`)
- `DELETE /api/v1/integration/products/:sku` — Soft-deactivate (`is_active = false`)

### Example Upsert Request (`PUT /api/v1/integration/products/SKU-001`)
```json
{
  "name": "Classic Cotton Oxford Shirt",
  "price": 78.00,
  "currency": "USD",
  "category": "Tops",
  "audience": "MEN",
  "productType": "GARMENT",
  "sizes": ["S", "M", "L", "XL"],
  "active": true,
  "tryOnEnabled": true,
  "tryOnImage": { "url": "https://media.example.com/shirt.jpg" }
}
```

### Example Response (`201 Created`)
```json
{
  "sku": "SKU-001",
  "productId": "uuid",
  "action": "created",
  "eligible": true,
  "imageSkipped": false,
  "qualityWarnings": []
}
```

## 4. Key Error Codes
- `401 STORE_KEY_INVALID` / `INVALID_INTEGRATION_SECRET`
- `403 ORIGIN_NOT_ALLOWED` / `UNSAFE_GARMENT_URL`
- `400 GARMENT_RESOLUTION_TOO_LOW` / `SECTION_REQUIRED` / `GUARDIAN_CONFIRMATION_REQUIRED`
- `422 PRODUCT_AUDIENCE_NOT_SET` / `AUDIENCE_MISMATCH`
- `429 QUOTA_EXHAUSTED`
