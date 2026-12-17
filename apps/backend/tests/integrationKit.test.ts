import { randomUUID } from 'node:crypto';
import type { Product, Store } from '@prisma/client';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { mapMagentoProduct, type MagentoProductRecord } from '../src/catalogue/magentoRest.adapter.js';
import { setEnvForTesting } from '../src/config/env.js';
import { IntegrationSyncService } from '../src/modules/integration/integration.service.js';
import type { ProductRepository } from '../src/repositories/product.repository.js';
import type { StoreRepository } from '../src/repositories/store.repository.js';
import { setStorageServiceForTesting, type StorageProvider } from '../src/services/storage.service.js';
import { sha256Hex } from '../src/utils/crypto.js';
import { assertSafeIntegrationImageUrl } from '../src/utils/remoteImageImport.js';

const STORE_ID = '11111111-1111-4111-8111-111111111111';
const PUBLIC_KEY = 'store_pub_test_123456';
const INTEGRATION_SECRET = 'tryon_sec_test_secret_1234567890';

describe('Integration Kit: Auth Scope, Multi-Origin, Sync API, Widget Config & Magento Adapter', () => {
  let store: Store;
  let products: Product[];
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    setEnvForTesting({
      NODE_ENV: 'production',
      INTEGRATION_IMAGE_HOSTS: 'media.example.com',
    });
  });

  beforeEach(() => {
    store = {
      id: STORE_ID,
      store_name: 'Magento Store',
      website_domain: 'https://shop.example.com',
      allowed_origins: '["https://shop.example.com","https://staging.example.com"]',
      api_key_hash: sha256Hex(PUBLIC_KEY),
      integration_secret_hash: sha256Hex(INTEGRATION_SECRET),
      created_at: new Date(),
    };

    products = [];

    const mockStorage: StorageProvider = {
      async uploadPrivateObject() {},
      async downloadPrivateObject() {
        return Buffer.from('');
      },
      async deletePrivateObject() {},
      async createSignedUrl(path) {
        return `https://signed.local/${path}`;
      },
    };
    setStorageServiceForTesting(mockStorage);

    const storeRepo = {
      findByApiKeyHash: async (h: string) => (h === store.api_key_hash ? store : null),
      findByIntegrationSecretHash: async (h: string) =>
        h === store.integration_secret_hash ? store : null,
    } as unknown as StoreRepository;

    const productRepo = {
      findBySkuAndStore: async (sid: string, sku: string) =>
        products.find((p) => p.store_id === sid && p.sku === sku) ?? null,
      findByIdAndStore: async (id: string, sid: string) =>
        products.find((p) => p.id === id && p.store_id === sid) ?? null,
      findActiveByIdAndStore: async (id: string, sid: string) =>
        products.find((p) => p.id === id && p.store_id === sid && p.is_active) ?? null,
      create: async (data: Record<string, unknown>) => {
        const row: Product = {
          id: randomUUID(),
          store_id: String(data.store_id),
          sku: String(data.sku),
          product_name: String(data.product_name),
          description: (data.description as string | null) ?? null,
          price: new Prisma.Decimal(String(data.price)),
          currency: String(data.currency ?? 'USD'),
          official_image_url: (data.official_image_url as string | null) ?? null,
          official_image_key: (data.official_image_key as string | null) ?? null,
          image_source_url: (data.image_source_url as string | null) ?? null,
          image_etag: (data.image_etag as string | null) ?? null,
          image_sha256: (data.image_sha256 as string | null) ?? null,
          product_page_url: (data.product_page_url as string | null) ?? null,
          gallery_urls: String(data.gallery_urls ?? '[]'),
          category: String(data.category),
          sizes: String(data.sizes ?? 'S,M,L'),
          is_active: Boolean(data.is_active ?? true),
          try_on_enabled: Boolean(data.try_on_enabled ?? true),
          try_on_local_override: Boolean(data.try_on_local_override ?? false),
          source: String(data.source ?? 'integration'),
          synced_at: (data.synced_at as Date | null) ?? new Date(),
          audience: (data.audience as Product['audience']) ?? null,
          product_type: (data.product_type as Product['product_type']) ?? 'GARMENT',
          size_chart_id: null,
          created_at: new Date(),
          updated_at: new Date(),
        };
        products.push(row);
        return row;
      },
      update: async (id: string, data: Record<string, unknown>) => {
        const idx = products.findIndex((p) => p.id === id);
        if (idx === -1) throw new Error('Not found');
        const updated = { ...products[idx]!, ...data, updated_at: new Date() } as Product;
        products[idx] = updated;
        return updated;
      },
    } as unknown as ProductRepository;

    const integrationSyncService = new IntegrationSyncService(productRepo, mockStorage);
    app = createApp({
      storeRepo,
      integrationSyncService,
      allowedDomainsLoader: async () => ['https://shop.example.com', 'https://staging.example.com'],
    });
  });

  it('enforces auth scope separation between public store key and server integration secret', async () => {
    // Public key cannot call integration routes
    const pubOnIntegration = await request(app)
      .put('/api/v1/integration/products/SKU-1')
      .set('x-store-key', PUBLIC_KEY)
      .send({ name: 'Test', price: 50, category: 'Tops' });
    expect(pubOnIntegration.status).toBe(401);

    // Integration secret cannot call widget routes
    const secOnWidget = await request(app)
      .get('/api/v1/widget/config?sku=SKU-1')
      .set('x-integration-secret', INTEGRATION_SECRET);
    expect(secOnWidget.status).toBe(401);
  });

  it('enforces multiple allowed origins and rejects unknown origins', async () => {
    const okProd = await request(app)
      .get('/api/v1/widget/config?sku=SKU-1')
      .set('x-store-key', PUBLIC_KEY)
      .set('Origin', 'https://shop.example.com');
    expect(okProd.status).toBe(200);

    const okStaging = await request(app)
      .get('/api/v1/widget/config?sku=SKU-1')
      .set('x-store-key', PUBLIC_KEY)
      .set('Origin', 'https://staging.example.com');
    expect(okStaging.status).toBe(200);

    const badOrigin = await request(app)
      .get('/api/v1/widget/config?sku=SKU-1')
      .set('x-store-key', PUBLIC_KEY)
      .set('Origin', 'https://evil.example.com');
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
  });

  it('upserts by SKU, respects local try-on override, and handles batch partial failures', async () => {
    // 1. Create without audience -> eligible: false (PRODUCT_AUDIENCE_NOT_SET)
    const createdNoAud = await request(app)
      .put('/api/v1/integration/products/SKU-100')
      .set('x-integration-secret', INTEGRATION_SECRET)
      .send({
        name: 'Cotton Kurta',
        price: 60,
        category: 'Kurtas',
        sizes: ['M', 'L'],
      });
    expect(createdNoAud.status).toBe(201);
    expect(createdNoAud.body.eligible).toBe(false);
    expect(createdNoAud.body.ineligibleReason).toBe('PRODUCT_AUDIENCE_NOT_SET');

    // 2. Simulate admin setting try_on_local_override = true & try_on_enabled = false
    products[0]!.try_on_local_override = true;
    products[0]!.try_on_enabled = false;

    // Sync update with tryOnEnabled: true must NOT override admin's local disable
    const updated = await request(app)
      .put('/api/v1/integration/products/SKU-100')
      .set('x-integration-secret', INTEGRATION_SECRET)
      .send({
        name: 'Cotton Kurta Updated',
        price: 65,
        category: 'Kurtas',
        audience: 'MEN',
        tryOnEnabled: true,
        sizes: ['M', 'L'],
      });
    expect(updated.status).toBe(200);
    expect(products[0]!.try_on_enabled).toBe(false);
    expect(updated.body.ineligibleReason).toBe('TRYON_DISABLED');

    // 3. Batch upsert with 1 valid item and 1 item with disallowed image host
    const batch = await request(app)
      .post('/api/v1/integration/products/batch')
      .set('x-integration-secret', INTEGRATION_SECRET)
      .send({
        items: [
          {
            sku: 'SKU-BATCH-OK',
            name: 'Silk Saree',
            price: 120,
            category: 'Sarees',
            audience: 'WOMEN',
          },
          {
            sku: 'SKU-BATCH-BAD-IMG',
            name: 'Bad Host Shirt',
            price: 45,
            category: 'Tops',
            audience: 'MEN',
            tryOnImage: { url: 'https://untrusted-host.com/shirt.jpg' },
          },
        ],
      });
    expect(batch.status).toBe(200);
    expect(batch.body.total).toBe(2);
    expect(batch.body.succeeded).toBe(1);
    expect(batch.body.failed).toBe(1);
    expect(batch.body.results[0].ok).toBe(true);
    expect(batch.body.results[1].ok).toBe(false);
    expect(batch.body.results[1].errorCode).toBe('UNSAFE_GARMENT_URL');
  });

  it('blocks SSRF URLs in remoteImageImport', async () => {
    await expect(assertSafeIntegrationImageUrl('http://media.example.com/a.jpg')).rejects.toThrow();
    await expect(assertSafeIntegrationImageUrl('https://169.254.169.254/latest')).rejects.toThrow();
    await expect(assertSafeIntegrationImageUrl('https://127.0.0.1/a.jpg')).rejects.toThrow();
    await expect(assertSafeIntegrationImageUrl('https://other.com/a.jpg')).rejects.toThrow();
  });

  it('maps Magento REST product JSON fixture accurately', () => {
    const magentoFixture: MagentoProductRecord = {
      id: 42,
      sku: 'MAG-DHOTI-01',
      name: 'Pure Cotton Kasavu Dhoti',
      price: 49.5,
      status: 1,
      media_gallery_entries: [
        { file: '/m/a/dhoti.jpg', disabled: false, types: ['image'] },
      ],
      custom_attributes: [
        { attribute_code: 'tryon_enabled', value: '1' },
        { attribute_code: 'tryon_audience', value: 'MEN' },
        { attribute_code: 'tryon_image', value: '/m/a/dhoti-flatlay.jpg' },
        { attribute_code: 'url_key', value: 'pure-cotton-kasavu-dhoti' },
      ],
    };

    const mapped = mapMagentoProduct(magentoFixture, {
      baseUrl: 'https://shop.example.com',
      mediaBaseUrl: 'https://media.example.com/catalog/product',
      attrTryOnEnabled: 'tryon_enabled',
      attrTryOnAudience: 'tryon_audience',
      attrTryOnImage: 'tryon_image',
    });

    expect(mapped.sku).toBe('MAG-DHOTI-01');
    expect(mapped.audience).toBe('MEN');
    expect(mapped.tryOnEnabled).toBe(true);
    expect(mapped.tryOnImage?.url).toBe('https://media.example.com/catalog/product/m/a/dhoti-flatlay.jpg');
    expect(mapped.productPageUrl).toBe('https://shop.example.com/pure-cotton-kasavu-dhoti.html');
  });
});
