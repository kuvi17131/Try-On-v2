import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const SKU = 'SKU-OXFORD-001';
const PRODUCT_ID = '11111111-1111-4111-8111-111111111111';

let server: Server;
let baseUrl: string;

test.beforeAll(async () => {
  const rootDir = resolve(process.cwd(), '../..');
  const html = readFileSync(resolve(rootDir, 'examples/host-page.html'), 'utf8');
  const widgetJs = readFileSync(resolve(rootDir, 'apps/frontend/dist/widget.js'), 'utf8');

  server = createServer((req, res) => {
    if (req.url === '/apps/frontend/dist/widget.js') {
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(widgetJs);
      return;
    }
    // Strict CSP header forbidding inline scripts (unsafe-inline NOT allowed in script-src)
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; connect-src 'self' http://localhost:5000; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline';",
    });
    res.end(html);
  });

  await new Promise<void>((resolveListen) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolveListen();
    });
  });
});

test.afterAll(async () => {
  await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
});

test('widget renders under strict CSP at 375x812, fires events, and supports setProduct()', async ({
  page,
}) => {
  const cspViolations: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && msg.text().toLowerCase().includes('content security policy')) {
      cspViolations.push(msg.text());
    }
  });

  await page.route('**/api/v1/widget/config**', async (route) => {
    const url = new URL(route.request().url());
    const reqSku = url.searchParams.get('sku');
    if (reqSku === 'SKU-INELIGIBLE') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          eligible: false,
          reason: 'PRODUCT_AUDIENCE_NOT_SET',
          sku: 'SKU-INELIGIBLE',
          allowedSections: [],
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        eligible: true,
        productId: PRODUCT_ID,
        sku: reqSku || SKU,
        productName: 'Classic Cotton Oxford Shirt',
        allowedSections: ['MENSWEAR'],
        label: 'Menswear',
      }),
    });
  });

  await page.route(`**/api/v1/products/${PRODUCT_ID}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        product: {
          id: PRODUCT_ID,
          storeId: 'demo-store',
          sku: SKU,
          productName: 'Classic Cotton Oxford Shirt',
          description: 'Tailored shirt',
          price: 78,
          currency: 'USD',
          category: 'Tops',
          imageUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
          isActive: true,
          tryOnEnabled: true,
          tryOnLocalOverride: false,
          source: 'manual',
          productPageUrl: null,
          sizes: ['S', 'M', 'L'],
          sizeChartId: null,
          hasSizeChart: false,
          audience: 'MEN',
          productType: 'GARMENT',
          tryOnAvailableFor: ['MENSWEAR'],
          syncedAt: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      }),
    });
  });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${baseUrl}/examples/host-page.html`);

  const tryOnBtn = page.locator('#tryon-widget-container >> button:has-text("Try It On Yourself")');
  await expect(tryOnBtn).toBeVisible();
  await tryOnBtn.click();

  const modalTitle = page.locator('#tryon-widget-container >> h2:has-text("AI Virtual Try-On")');
  await expect(modalTitle).toBeVisible();

  await expect(
    page.locator('#tryon-widget-container >> button[aria-label="Womenswear"]'),
  ).toBeDisabled();

  // Verify no horizontal overflow at 375px mobile width
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
  expect(cspViolations).toHaveLength(0);

  // Close modal and test SPA navigation to ineligible SKU -> button disappears
  await page.locator('#tryon-widget-container >> button[aria-label="Close try-on modal"]').click();
  await page.evaluate(() => {
    window.TryOnWidget?.setProduct('SKU-INELIGIBLE');
  });
  await expect(tryOnBtn).toBeHidden();
});
