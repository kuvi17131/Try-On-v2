# Embeddable Widget Guide

The widget is built as a standalone IIFE bundle (`apps/frontend/dist/widget.js`) that mounts inside an open **Shadow DOM** with inlined Tailwind CSS so host-page styles never leak in or out.

## Option 1: Script Tag Auto-Initialization

```html
<div id="tryon-widget-container"></div>
<script
  src="https://YOUR-DOMAIN/widget.js"
  data-store-id="YOUR_STORE_ID"
  data-store-key="YOUR_PUBLIC_STORE_KEY"
  data-api-base="https://YOUR-BACKEND.onrender.com"
  data-product-id="PRODUCT_UUID"
  data-container="#tryon-widget-container"
  defer
></script>
```

## Option 2: Programmatic JavaScript API

```html
<div id="tryon-widget-container"></div>
<script src="https://YOUR-DOMAIN/widget.js"></script>
<script>
  window.TryOnWidget.init({
    productId: 'PRODUCT_UUID',
    storeId: 'STORE_ID',
    storeKey: 'PUBLIC_STORE_KEY',
    apiBase: 'https://YOUR-BACKEND.onrender.com',
    container: '#tryon-widget-container',
    onAddToCart: function (productId, size) {
      // Add productId + size to host store cart
    },
  });

  // Switch active product when shopper selects a variant/product:
  window.TryOnWidget.setProduct('ANOTHER_PRODUCT_UUID');
</script>
```

See `examples/host-page.html` for a working static HTML example.
