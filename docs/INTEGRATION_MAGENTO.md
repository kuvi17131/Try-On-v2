# Magento 2 Integration Guide

A starter module skeleton is provided at `integrations/magento-reference/` (**UNTESTED** against live Magento).

## 1. Create Magento Product Attributes
In Magento Admin (**Stores → Attributes → Product**), create:
1. `tryon_enabled` (Yes/No, default No)
2. `tryon_audience` (Dropdown or Text with values: `MEN`, `WOMEN`, `UNISEX_ADULT`, `BOYS`, `GIRLS`, `UNISEX_KIDS`)
3. `tryon_image` (Media Image — optional dedicated flat-lay/ghost-mannequin image; falls back to base `image`)

*(Attribute codes are configurable via `MAGENTO_ATTR_TRYON_ENABLED`, `MAGENTO_ATTR_TRYON_AUDIENCE`, `MAGENTO_ATTR_TRYON_IMAGE`.)*

## 2. Place the Widget Script (No Inline JS)
In `catalog_product_view.xml` / `tryon.phtml`, render:
```html
<div id="tryon-widget-container"></div>
<script
  src="https://tryon-api.example.com/widget/widget.js"
  data-store-key="<PUBLIC_STORE_KEY>"
  data-api-base="https://tryon-api.example.com"
  data-sku="<?= $escaper->escapeHtmlAttr($sku) ?>"
  data-mount="#tryon-widget-container"
  data-add-to-cart-selector="#product-addtocart-button"
  defer
></script>
```
For configurable products with swatches, update `data-sku` on the `<script>` tag or call `window.TryOnWidget.setProduct(selectedSku)` when the variant changes.

## 3. Configure Magento CSP Whitelist
In `etc/frontend/csp_whitelist.xml`, whitelist your Try-On backend origin under:
- `script-src`
- `connect-src`
- `img-src` (plus `blob:` for local upload previews)

## 4. Choose Catalogue Sync Mode
- **Option A — Push Sync (Recommended):** Call `PUT /api/v1/integration/products/:sku` from a Magento observer/cron on product save using the Server API Secret.
- **Option B — Pull Adapter:** Set `MAGENTO_BASE_URL`, `MAGENTO_INTEGRATION_TOKEN` (read-only Catalog integration), `MAGENTO_MEDIA_BASE_URL`, and `INTEGRATION_IMAGE_HOSTS`, then run `npm run catalogue:sync -- --source=magento` or click **Run sync now** in **Admin → Integration**.

## 5. Test Checklist & Rollback
- [ ] Verify `/api/v1/widget/config?sku=...` returns `eligible: true` for a test product.
- [ ] Verify ineligible products render nothing (no broken button).
- [ ] Verify CSP console shows zero violations in enforced mode.
- [ ] **Rollback:** Set **Stores → Configuration → Catalog → AI Virtual Try-On → Enable** to **No** (no DB changes on Magento required).
