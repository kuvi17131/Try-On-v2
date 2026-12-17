import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const PRODUCT_ID = '11111111-1111-4111-8111-111111111111';

let server: Server;
let baseUrl: string;

test.beforeAll(async () => {
  const rootDir = resolve(process.cwd(), '../..');
  const html = readFileSync(resolve(rootDir, 'examples/host-page.html'), 'utf8');
  const widgetJs = readFileSync(resolve(rootDir, 'apps/frontend/dist/widget.js'), 'utf8');

  server = createServer((req, res) => {
    if (req.url === '/apps/frontend/dist/widget.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end(widgetJs);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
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

test('widget renders in Shadow DOM at 375x812 on examples/host-page.html', async ({ page }) => {
  await page.route(`**/api/v1/products/${PRODUCT_ID}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        product: {
          id: PRODUCT_ID,
          storeId: 'demo-store',
          externalProductId: 'SKU-1',
          productName: 'Classic Cotton Oxford Shirt',
          description: 'Tailored shirt',
          price: 78,
          category: 'Tops',
          imageUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
          isActive: true,
          tryOnEnabled: true,
          sizes: ['S', 'M', 'L'],
          audience: 'MEN',
          productType: 'GARMENT',
          tryOnAvailableFor: ['MENSWEAR'],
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

  // Menswear enabled & preselected; Womenswear, Boys, Girls disabled
  await expect(
    page.locator('#tryon-widget-container >> button[aria-label="Womenswear"]'),
  ).toBeDisabled();
  await expect(page.locator('#tryon-widget-container >> button[aria-label="Boys"]')).toBeDisabled();
  await expect(
    page.locator('#tryon-widget-container >> button[aria-label="Girls"]'),
  ).toBeDisabled();

  const consentCheckbox = page.locator('#tryon-widget-container >> input[type="checkbox"]');
  await expect(consentCheckbox).toBeVisible();

  // Verify no horizontal overflow at 375px mobile width
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});

test('widget shows guardian confirmation for kids product at 375x812', async ({ page }) => {
  await page.route(`**/api/v1/products/${PRODUCT_ID}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        product: {
          id: PRODUCT_ID,
          storeId: 'demo-store',
          externalProductId: 'SKU-KIDS',
          productName: 'Boys Cotton Polo',
          description: 'Kids polo',
          price: 35,
          category: 'Kids',
          imageUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
          isActive: true,
          tryOnEnabled: true,
          sizes: ['6Y', '8Y'],
          audience: 'BOYS',
          productType: 'GARMENT',
          tryOnAvailableFor: ['BOYS'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      }),
    });
  });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${baseUrl}/examples/host-page.html`);

  await page.locator('#tryon-widget-container >> button:has-text("Try It On Yourself")').click();
  await expect(
    page.locator('#tryon-widget-container >> text=I am the parent or guardian'),
  ).toBeVisible();
  await expect(
    page.locator('#tryon-widget-container >> button[aria-label="Menswear"]'),
  ).toBeDisabled();
});

test('widget blocks try-on when product audience is not set at 375x812', async ({ page }) => {
  await page.route(`**/api/v1/products/${PRODUCT_ID}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        product: {
          id: PRODUCT_ID,
          storeId: 'demo-store',
          externalProductId: 'SKU-LEGACY',
          productName: 'Legacy Shirt',
          description: 'Legacy item',
          price: 45,
          category: 'Tops',
          imageUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
          isActive: true,
          tryOnEnabled: true,
          sizes: ['M'],
          audience: null,
          productType: 'GARMENT',
          tryOnAvailableFor: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      }),
    });
  });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${baseUrl}/examples/host-page.html`);

  await expect(
    page.locator('#tryon-widget-container >> button:has-text("Try-on unavailable: audience not set")'),
  ).toBeDisabled();
});
