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

  const modalTitle = page.locator('#tryon-widget-container >> text=AI Virtual Try-On');
  await expect(modalTitle).toBeVisible();

  const consentCheckbox = page.locator('#tryon-widget-container >> input[type="checkbox"]');
  await expect(consentCheckbox).toBeVisible();

  // Verify no horizontal overflow at 375px mobile width
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
