# Magento 2 Reference Starter (`Vendor_AiTryOn`) — UNTESTED

> **IMPORTANT:** This module skeleton is provided as a starting point for your Magento 2 developer. It has **NOT** been executed or tested against a live Magento 2 instance.

## What the Magento Developer Must Verify
1. **Theme compatibility:** Tested/intended for standard **Luma / Blank** (`catalog_product_view.xml`). **Hyvä** themes and **PWA/headless** storefronts require separate integration (either Alpine/Hyvä template adaptation or direct `TryOnWidget.init({...})` calls).
2. **CSP mode:** Verify `etc/frontend/csp_whitelist.xml` in both `report-only` and `enforced` modes, replacing `tryon-api.example.com` with your actual backend hostname.
3. **Full Page Cache (FPC) & Varnish:** The rendered `<script>` tag contains only public configuration (`data-store-key`, `data-api-base`, `data-sku`) and no shopper-specific data, so it is safe to cache per product page. Verify block cache tags (`product_id`) if needed.
4. **Configurable vs Simple SKUs:** Decide whether to pass the parent configurable product SKU or update `data-sku` dynamically via `MutationObserver` / `window.TryOnWidget.setProduct(sku)` when a shopper selects swatch options.
5. **Add-to-Cart & Size Selectors:** Set `data-size-selector` and `data-add-to-cart-selector` if you want the widget to read the selected size and trigger Magento's Add-to-Cart button.
