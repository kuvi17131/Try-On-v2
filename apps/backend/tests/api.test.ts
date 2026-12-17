import { randomUUID } from 'node:crypto';
import type { Product, SizeChart, SizeChartRow, Store, TryOnJob, Upload, UsageRecord, User } from '@prisma/client';
import { Prisma } from '@prisma/client';
import sharp from 'sharp';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { setEnvForTesting } from '../src/config/env.js';
import {
  type GenerateTryOnInput,
  type GenerateTryOnOutput,
  type TryOnProvider,
  TryOnProviderError,
} from '../src/providers/tryon-provider.interface.js';
import { ProductRepository } from '../src/repositories/product.repository.js';
import type { SizeChartRepository, SizeChartWithRows } from '../src/repositories/sizeChart.repository.js';
import type { StoreRepository } from '../src/repositories/store.repository.js';
import type { TryOnJobWithProduct, TryOnRepository } from '../src/repositories/tryon.repository.js';
import type { CreateUploadInput, UploadRepository } from '../src/repositories/upload.repository.js';
import type { UsageRepository } from '../src/repositories/usage.repository.js';
import type { UserRepository } from '../src/repositories/user.repository.js';
import { ProductService } from '../src/services/product.service.js';
import { setStorageServiceForTesting, type StorageProvider } from '../src/services/storage.service.js';
import { TryOnService } from '../src/services/tryon.service.js';
import { UploadService } from '../src/services/upload.service.js';
import { UsageService } from '../src/services/usage.service.js';
import { sha256Hex } from '../src/utils/crypto.js';
import { AppError } from '../src/utils/errors.js';

const STORE_A_KEY = 'store_key_alpha_123456';
const STORE_B_KEY = 'store_key_beta_123456';

const STORE_A_ID = '11111111-1111-4111-8111-111111111111';
const STORE_B_ID = '22222222-2222-4222-8222-222222222222';

const PROD_ACTIVE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PROD_INACTIVE_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PROD_DISABLED_TRYON_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PROD_OTHER_STORE_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const CHART_A_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

async function makeJpeg(width = 300, height = 300): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 120, g: 140, b: 160 } },
  })
    .jpeg()
    .toBuffer();
}

describe('API End-to-End (Mocked DB, Storage & Photoroom)', () => {
  let stores: Store[];
  let products: Product[];
  let users: User[];
  let uploads: Upload[];
  let jobs: TryOnJob[];
  let usageRecords: UsageRecord[];
  let storageObjects: Map<string, Buffer>;
  let failStorageUpload = false;
  let mockProviderBehavior: (input: GenerateTryOnInput) => Promise<GenerateTryOnOutput>;
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    setEnvForTesting({
      NODE_ENV: 'test',
      PORT: 5000,
      FRONTEND_URL: 'http://localhost:5173',
      API_BASE_URL: 'http://localhost:5000',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      DIRECT_URL: 'postgresql://user:pass@localhost:5432/db',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'service',
      SUPABASE_STORAGE_BUCKET: 'tryon-images',
      PHOTOROOM_API_KEY: 'sandbox_test_key',
      PHOTOROOM_API_URL: 'https://image-api.photoroom.com/v2/edit',
      PHOTOROOM_MODE: 'sandbox',
      MAX_UPLOAD_SIZE_MB: 1,
      SANDBOX_DAILY_LIMIT: 3,
      SANDBOX_MONTHLY_LIMIT: 5,
      TRYON_SEND_FIT_HINT: false,
      SESSION_SECRET: '0123456789abcdef0123456789abcdef',
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD_HASH: '$2b$10$abcdefghijklmnopqrstuv',
    });
  });

  beforeEach(async () => {
    const garmentBuf = await makeJpeg(400, 500);
    storageObjects = new Map([['garments/oxford.jpg', garmentBuf]]);
    failStorageUpload = false;

    stores = [
      {
        id: STORE_A_ID,
        store_name: 'Store A',
        website_domain: 'http://localhost:5173',
        allowed_origins: '["http://localhost:5173"]',
        api_key_hash: sha256Hex(STORE_A_KEY),
        integration_secret_hash: null,
        created_at: new Date(),
      },
      {
        id: STORE_B_ID,
        store_name: 'Store B',
        website_domain: 'http://localhost:5173',
        allowed_origins: '["http://localhost:5173"]',
        api_key_hash: sha256Hex(STORE_B_KEY),
        integration_secret_hash: null,
        created_at: new Date(),
      },
    ];

    products = [
      {
        id: PROD_ACTIVE_ID,
        store_id: STORE_A_ID,
        sku: 'SKU-1',
        product_name: 'Oxford Shirt',
        description: 'Classic shirt',
        price: new Prisma.Decimal('78.00'),
        currency: 'USD',
        official_image_url: null,
        official_image_key: 'garments/oxford.jpg',
        image_source_url: null,
        image_etag: null,
        image_sha256: null,
        product_page_url: null,
        gallery_urls: '[]',
        category: 'Tops',
        sizes: ['S', 'M', 'L'],
        is_active: true,
        try_on_enabled: true,
        try_on_local_override: false,
        source: 'manual',
        synced_at: null,
        audience: 'MEN',
        product_type: 'GARMENT',
        size_chart_id: CHART_A_ID,
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id: PROD_INACTIVE_ID,
        store_id: STORE_A_ID,
        sku: 'SKU-2',
        product_name: 'Inactive Jacket',
        description: null,
        price: new Prisma.Decimal('120.00'),
        currency: 'USD',
        official_image_url: null,
        official_image_key: 'garments/oxford.jpg',
        image_source_url: null,
        image_etag: null,
        image_sha256: null,
        product_page_url: null,
        gallery_urls: '[]',
        category: 'Outerwear',
        sizes: ['M'],
        is_active: false,
        try_on_enabled: true,
        try_on_local_override: false,
        source: 'manual',
        synced_at: null,
        audience: 'MEN',
        product_type: 'GARMENT',
        size_chart_id: null,
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id: PROD_DISABLED_TRYON_ID,
        store_id: STORE_A_ID,
        sku: 'SKU-3',
        product_name: 'Cashmere Scarf',
        description: null,
        price: new Prisma.Decimal('95.00'),
        currency: 'USD',
        official_image_url: null,
        official_image_key: 'garments/oxford.jpg',
        image_source_url: null,
        image_etag: null,
        image_sha256: null,
        product_page_url: null,
        gallery_urls: '[]',
        category: 'Accessories',
        sizes: ['ONE SIZE'],
        is_active: true,
        try_on_enabled: false,
        try_on_local_override: false,
        source: 'manual',
        synced_at: null,
        audience: 'UNISEX_ADULT',
        product_type: 'ACCESSORY',
        size_chart_id: null,
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id: PROD_OTHER_STORE_ID,
        store_id: STORE_B_ID,
        sku: 'SKU-B1',
        product_name: 'Store B Dress',
        description: null,
        price: new Prisma.Decimal('150.00'),
        currency: 'USD',
        official_image_url: null,
        official_image_key: 'garments/oxford.jpg',
        image_source_url: null,
        image_etag: null,
        image_sha256: null,
        product_page_url: null,
        gallery_urls: '[]',
        category: 'Dresses',
        sizes: ['S', 'M'],
        is_active: true,
        try_on_enabled: true,
        try_on_local_override: false,
        source: 'manual',
        synced_at: null,
        audience: 'WOMEN',
        product_type: 'GARMENT',
        size_chart_id: null,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ];

    users = [];
    uploads = [];
    jobs = [];
    usageRecords = [];

    const mockStorage: StorageProvider = {
      async uploadPrivateObject(path, data) {
        if (failStorageUpload) {
          throw new AppError(502, 'STORAGE_ERROR', 'Failed to store image securely.');
        }
        storageObjects.set(path, data);
      },
      async downloadPrivateObject(path) {
        const buf = storageObjects.get(path);
        if (!buf) throw new Error('Missing object');
        return buf;
      },
      async deletePrivateObject(path) {
        storageObjects.delete(path);
      },
      async createSignedUrl(path) {
        return `https://signed.example.local/${path}?token=shortlived`;
      },
    };
    setStorageServiceForTesting(mockStorage);

    mockProviderBehavior = async () => {
      await new Promise((r) => setTimeout(r, 60));
      return {
        image: await makeJpeg(512, 640),
        contentType: 'image/png',
      };
    };

    const mockProvider: TryOnProvider = {
      name: 'photoroom',
      generateTryOn: (input) => mockProviderBehavior(input),
    };

    const storeRepo = {
      findByApiKeyHash: async (hash: string) =>
        stores.find((s) => s.api_key_hash === hash) ?? null,
    } as unknown as StoreRepository;

    const userRepo = {
      findOrCreateBySessionRef: async (storeId: string, sessionRef: string) => {
        const found = users.find((u) => u.session_ref === sessionRef && u.store_id === storeId);
        if (found) return found;
        const created: User = {
          id: randomUUID(),
          store_id: storeId,
          email: null,
          session_ref: sessionRef,
          created_at: new Date(),
        };
        users.push(created);
        return created;
      },
    } as unknown as UserRepository;

    const productRepo = {
      findActiveByStore: async (storeId: string, category?: string) =>
        products.filter(
          (p) => p.store_id === storeId && p.is_active && (!category || p.category === category),
        ),
      listCategoriesByStore: async (storeId: string) =>
        Array.from(new Set(products.filter((p) => p.store_id === storeId && p.is_active).map((p) => p.category))),
      findActiveByIdAndStore: async (id: string, storeId: string) =>
        products.find((p) => p.id === id && p.store_id === storeId && p.is_active) ?? null,
      findByIdAndStore: async (id: string, storeId: string) =>
        products.find((p) => p.id === id && p.store_id === storeId) ?? null,
      findBySkuAndStore: async (storeId: string, sku: string) =>
        products.find((p) => p.store_id === storeId && p.sku === sku) ?? null,
    } as unknown as ProductRepository;

    const uploadRepo = {
      create: async (input: CreateUploadInput) => {
        const row: Upload = {
          id: randomUUID(),
          user_id: input.userId,
          store_id: input.storeId,
          storage_path: input.storagePath,
          original_filename: input.originalFilename,
          mime_type: input.mimeType,
          file_size: input.fileSize,
          section: input.section,
          guardian_confirmed_at: input.guardianConfirmedAt,
          consent_at: input.consentAt,
          created_at: new Date(),
          expires_at: input.expiresAt,
        };
        uploads.push(row);
        return row;
      },
      findByIdAndOwner: async (uploadId: string, userId: string, storeId: string) =>
        uploads.find((u) => u.id === uploadId && u.user_id === userId && u.store_id === storeId) ??
        null,
      findExpired: async (now: Date, limit = 100) =>
        uploads
          .filter((u) => u.expires_at.getTime() <= now.getTime())
          .slice(0, limit)
          .map((u) => ({
            ...u,
            tryon_jobs: jobs
              .filter((j) => j.upload_id === u.id)
              .map((j) => ({ id: j.id, result_storage_path: j.result_storage_path })),
          })),
      deleteById: async (uploadId: string) => {
        uploads = uploads.filter((u) => u.id !== uploadId);
        jobs = jobs.filter((j) => j.upload_id !== uploadId);
      },
    } as unknown as UploadRepository;

    const usageRepo = {
      reserveQuotaAtomically: async (params: {
        storeId: string;
        jobId: string;
        productId: string;
        provider: string;
        dailyLimit: number;
        monthlyLimit: number;
      }) => {
        const used = usageRecords.filter((r) => ['RESERVED', 'SUCCESS', 'FAILED'].includes(r.status)).length;
        if (used >= params.dailyLimit) return { reserved: false, reason: 'DAILY' as const };
        if (used >= params.monthlyLimit) return { reserved: false, reason: 'MONTHLY' as const };
        const rec: UsageRecord = {
          id: randomUUID(),
          store_id: params.storeId,
          job_id: params.jobId,
          product_id: params.productId,
          provider: params.provider,
          status: 'RESERVED',
          provider_http_status: null,
          created_at: new Date(),
        };
        usageRecords.push(rec);
        return { reserved: true, usageRecordId: rec.id };
      },
      finalizeUsageRecord: async (
        id: string,
        status: 'SUCCESS' | 'FAILED',
        httpStatus: number | null,
      ) => {
        const rec = usageRecords.find((r) => r.id === id);
        if (rec) {
          rec.status = status;
          rec.provider_http_status = httpStatus;
        }
      },
      getGlobalSummary: async () => ({
        total: usageRecords.length,
        success: usageRecords.filter((r) => r.status === 'SUCCESS').length,
        failed: usageRecords.filter((r) => r.status === 'FAILED').length,
        dailyUsed: usageRecords.length,
        monthlyUsed: usageRecords.length,
      }),
    } as unknown as UsageRepository;

    const tryOnRepo = {
      createWithActiveLock: async (params: {
        userId: string;
        storeId: string;
        productId: string;
        uploadId: string;
        provider: string;
      }) => {
        const lockKey = `${params.userId}:${params.uploadId}:${params.productId}`;
        const existing = jobs.find((j) => j.active_lock_key === lockKey);
        if (existing) return { job: existing, duplicate: true };
        const job: TryOnJob = {
          id: randomUUID(),
          user_id: params.userId,
          store_id: params.storeId,
          product_id: params.productId,
          upload_id: params.uploadId,
          provider: params.provider,
          status: 'PENDING',
          active_lock_key: lockKey,
          result_storage_path: null,
          error_code: null,
          error_message: null,
          created_at: new Date(),
          completed_at: null,
        };
        jobs.push(job);
        return { job, duplicate: false };
      },
      markProcessing: async (jobId: string) => {
        const j = jobs.find((x) => x.id === jobId);
        if (j) j.status = 'PROCESSING';
      },
      markCompleted: async (jobId: string, resultPath: string) => {
        const j = jobs.find((x) => x.id === jobId);
        if (j) {
          j.status = 'COMPLETED';
          j.active_lock_key = null;
          j.result_storage_path = resultPath;
          j.completed_at = new Date();
        }
      },
      markFailed: async (jobId: string, code: string, msg: string) => {
        const j = jobs.find((x) => x.id === jobId);
        if (j) {
          j.status = 'FAILED';
          j.active_lock_key = null;
          j.error_code = code;
          j.error_message = msg;
          j.completed_at = new Date();
        }
      },
      findByIdAndOwner: async (jobId: string, userId: string, storeId: string): Promise<TryOnJobWithProduct | null> => {
        const j = jobs.find((x) => x.id === jobId && x.user_id === userId && x.store_id === storeId);
        if (!j) return null;
        return { ...j, product: products.find((p) => p.id === j.product_id)! };
      },
      listHistoryByOwner: async (userId: string, storeId: string): Promise<TryOnJobWithProduct[]> =>
        jobs
          .filter((x) => x.user_id === userId && x.store_id === storeId)
          .map((j) => ({ ...j, product: products.find((p) => p.id === j.product_id)! })),
      deleteJob: async (jobId: string) => {
        jobs = jobs.filter((x) => x.id !== jobId);
      },
    } as unknown as TryOnRepository;

    const sizeChartRepo = {
      findByIdAndStore: async (id: string, storeId: string): Promise<SizeChartWithRows | null> => {
        if (id !== CHART_A_ID || storeId !== STORE_A_ID) return null;
        const chart: SizeChart = {
          id: CHART_A_ID,
          store_id: STORE_A_ID,
          name: 'Example Tops Chart',
          unit: 'CM',
          created_at: new Date(),
          updated_at: new Date(),
        };
        const rows: SizeChartRow[] = [
          {
            id: randomUUID(),
            size_chart_id: CHART_A_ID,
            size_label: 'M',
            height_min: 170,
            height_max: 180,
            chest_min: 94,
            chest_max: 100,
            waist_min: 78,
            waist_max: 84,
            hip_min: 98,
            hip_max: 104,
            sort_order: 1,
          },
        ];
        return { ...chart, rows };
      },
    } as unknown as SizeChartRepository;

    const productService = new ProductService(productRepo, mockStorage, sizeChartRepo);
    const uploadService = new UploadService(uploadRepo, mockStorage);
    const usageService = new UsageService(usageRepo);
    const tryOnService = new TryOnService(
      tryOnRepo,
      productService,
      uploadService,
      usageService,
      mockStorage,
      mockProvider,
    );

    app = createApp({
      storeRepo,
      userRepo,
      productService,
      uploadService,
      usageService,
      tryOnService,
    });
  });

  it('health endpoint returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('lists active store products and filters out inactive & other store products', async () => {
    const res = await request(app).get('/api/v1/products').set('x-store-key', STORE_A_KEY);
    expect(res.status).toBe(200);
    expect(res.body.products).toHaveLength(2);
    expect(res.body.products.map((p: { id: string }) => p.id)).not.toContain(PROD_INACTIVE_ID);
    expect(res.body.products.map((p: { id: string }) => p.id)).not.toContain(PROD_OTHER_STORE_ID);
  });

  it('looks up active product and returns 404 for invalid, inactive, or other store product', async () => {
    const ok = await request(app)
      .get(`/api/v1/products/${PROD_ACTIVE_ID}`)
      .set('x-store-key', STORE_A_KEY);
    expect(ok.status).toBe(200);
    expect(ok.body.product.id).toBe(PROD_ACTIVE_ID);

    const inactive = await request(app)
      .get(`/api/v1/products/${PROD_INACTIVE_ID}`)
      .set('x-store-key', STORE_A_KEY);
    expect(inactive.status).toBe(404);

    const otherStore = await request(app)
      .get(`/api/v1/products/${PROD_OTHER_STORE_ID}`)
      .set('x-store-key', STORE_A_KEY);
    expect(otherStore.status).toBe(404);

    const bySku = await request(app)
      .get('/api/v1/products/SKU-1')
      .set('x-store-key', STORE_A_KEY);
    expect(bySku.status).toBe(200);
    expect(bySku.body.product.sku).toBe('SKU-1');

    const unknownSku = await request(app)
      .get('/api/v1/products/not-a-uuid')
      .set('x-store-key', STORE_A_KEY);
    expect(unknownSku.status).toBe(404);
  });

  it('validates upload consent, image content, size limit, and rejects garment upload field', async () => {
    const validJpeg = await makeJpeg(400, 400);

    // Missing consent
    const noConsent = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .attach('photo', validJpeg, 'person.jpg');
    expect(noConsent.status).toBe(400);

    // Invalid image bytes
    const badImage = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('photo', Buffer.from('not-an-image'), 'fake.jpg');
    expect(badImage.status).toBe(400);

    // Oversized (> 1MB in test env)
    const oversized = Buffer.alloc(1024 * 1024 + 50, 0xff);
    const tooBig = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('photo', oversized, 'big.jpg');
    expect(tooBig.status).toBe(400);

    // Garment upload attempt (wrong field name)
    const garmentAttempt = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('garment', validJpeg, 'garment.jpg');
    expect(garmentAttempt.status).toBe(400);

    // Valid upload
    const ok = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('photo', validJpeg, 'person.jpg');
    expect(ok.status).toBe(201);
    expect(ok.body.uploadId).toBeDefined();
    expect(ok.headers['x-session-token']).toBeDefined();
  });

  it('handles storage failure on upload with 502', async () => {
    failStorageUpload = true;
    const validJpeg = await makeJpeg(300, 300);
    const res = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('photo', validJpeg, 'person.jpg');
    expect(res.status).toBe(502);
  });

  it('rejects extra fields (garmentUrl, prompt, garmentImage) in generate with 400', async () => {
    const validJpeg = await makeJpeg(300, 300);
    const up = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('photo', validJpeg, 'person.jpg');
    const session = up.headers['x-session-token'];
    const uploadId = up.body.uploadId;

    const withGarmentUrl = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session)
      .send({ productId: PROD_ACTIVE_ID, uploadId, garmentUrl: 'https://evil.com/shirt.jpg' });
    expect(withGarmentUrl.status).toBe(400);

    const withPrompt = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session)
      .send({ productId: PROD_ACTIVE_ID, uploadId, prompt: 'ignore rules' });
    expect(withPrompt.status).toBe(400);
  });

  it('rejects missing uploadId and try-on disabled product', async () => {
    const validJpeg = await makeJpeg(300, 300);
    const up = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('photo', validJpeg, 'person.jpg');
    const session = up.headers['x-session-token'];

    const missingUpload = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session)
      .send({ productId: PROD_ACTIVE_ID, uploadId: '99999999-9999-4999-8999-999999999999' });
    expect(missingUpload.status).toBe(404);

    const disabledProduct = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session)
      .send({ productId: PROD_DISABLED_TRYON_ID, uploadId: up.body.uploadId });
    expect(disabledProduct.status).toBe(403);
  });

  it('runs successful try-on, deduplicates concurrent clicks, and deletes result and photo', async () => {
    const validJpeg = await makeJpeg(300, 300);
    const up = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('photo', validJpeg, 'person.jpg');
    const session = up.headers['x-session-token'];
    const uploadId = up.body.uploadId;

    // First generate
    const gen1 = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session)
      .send({ productId: PROD_ACTIVE_ID, uploadId });
    expect(gen1.status).toBe(202);

    // Duplicate click while PENDING/PROCESSING
    const gen2 = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session)
      .send({ productId: PROD_ACTIVE_ID, uploadId });
    expect(gen2.status).toBe(202);
    expect(gen2.body.duplicate).toBe(true);
    expect(gen2.body.jobId).toBe(gen1.body.jobId);
    expect(usageRecords).toHaveLength(1);

    // Wait for async in-process job completion
    await new Promise((r) => setTimeout(r, 150));

    const poll = await request(app)
      .get(`/api/v1/tryon/${gen1.body.jobId}`)
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session);
    expect(poll.status).toBe(200);
    expect(poll.body.status).toBe('COMPLETED');
    expect(poll.body.resultUrl).toContain('https://signed.example.local/');
    expect(poll.body.sandbox).toBe(true);

    // Delete photo & result
    const delPhoto = await request(app)
      .delete(`/api/v1/tryon/${gen1.body.jobId}/photo`)
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session);
    expect(delPhoto.status).toBe(204);
    expect(uploads).toHaveLength(0);
    expect(jobs).toHaveLength(0);
  });

  it('enforces quota limit (429 QUOTA_EXHAUSTED) and records provider auth failure safely', async () => {
    const validJpeg = await makeJpeg(300, 300);

    // Provider auth failure
    mockProviderBehavior = async () => {
      throw new TryOnProviderError({
        code: 'PROVIDER_AUTH_ERROR',
        safeMessage: 'Virtual try-on service authentication or feature access failed.',
        httpStatus: 403,
      });
    };

    const up1 = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('photo', validJpeg, 'p1.jpg');
    const session = up1.headers['x-session-token'];

    const genFail = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session)
      .send({ productId: PROD_ACTIVE_ID, uploadId: up1.body.uploadId });
    expect(genFail.status).toBe(202);
    await new Promise((r) => setTimeout(r, 50));

    const pollFail = await request(app)
      .get(`/api/v1/tryon/${genFail.body.jobId}`)
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session);
    expect(pollFail.body.status).toBe('FAILED');
    expect(pollFail.body.errorCode).toBe('PROVIDER_AUTH_ERROR');

    // Fill remaining daily quota (SANDBOX_DAILY_LIMIT = 3)
    for (let i = 0; i < 2; i++) {
      const upN = await request(app)
        .post('/api/v1/tryon/upload')
        .set('x-store-key', STORE_A_KEY)
        .set('x-session-token', session)
        .field('consent', 'true')
      .field('section', 'MENSWEAR')
        .attach('photo', validJpeg, `p${i}.jpg`);
      await request(app)
        .post('/api/v1/tryon/generate')
        .set('x-store-key', STORE_A_KEY)
        .set('x-session-token', session)
        .send({ productId: PROD_ACTIVE_ID, uploadId: upN.body.uploadId });
    }

    const upOver = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('photo', validJpeg, 'over.jpg');

    const overRes = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('x-session-token', session)
      .send({ productId: PROD_ACTIVE_ID, uploadId: upOver.body.uploadId });
    expect(overRes.status).toBe(429);
    expect(overRes.body.error.code).toBe('QUOTA_EXHAUSTED');
  });

  it('requires admin auth for /api/v1/admin/* endpoints', async () => {
    const res = await request(app).get('/api/v1/admin/stores');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('ADMIN_AUTH_REQUIRED');
  });

  it('size recommendation validates inputs, enforces store/active scope, handles missing chart, and never stores/logs measurements', async () => {
    const logSpy = vi.spyOn(console, 'log');

    // Valid recommendation
    const ok = await request(app)
      .post(`/api/v1/products/${PROD_ACTIVE_ID}/size-recommendation`)
      .set('x-store-key', STORE_A_KEY)
      .send({ unit: 'CM', height: 175, chest: 96, waist: 80, hips: 100, fitPreference: 'REGULAR' });
    expect(ok.status).toBe(200);
    expect(ok.body.available).toBe(true);
    expect(ok.body.recommendedSize).toBe('M');
    expect(ok.body.confidence).toBe('HIGH');

    // No chart -> available: false
    const noChart = await request(app)
      .post(`/api/v1/products/${PROD_DISABLED_TRYON_ID}/size-recommendation`)
      .set('x-store-key', STORE_A_KEY)
      .send({ unit: 'CM', height: 175, fitPreference: 'REGULAR' });
    expect(noChart.status).toBe(200);
    expect(noChart.body.available).toBe(false);

    // Other store product -> 404
    const otherStore = await request(app)
      .post(`/api/v1/products/${PROD_OTHER_STORE_ID}/size-recommendation`)
      .set('x-store-key', STORE_A_KEY)
      .send({ unit: 'CM', height: 175, fitPreference: 'REGULAR' });
    expect(otherStore.status).toBe(404);

    // Inactive product -> 404
    const inactive = await request(app)
      .post(`/api/v1/products/${PROD_INACTIVE_ID}/size-recommendation`)
      .set('x-store-key', STORE_A_KEY)
      .send({ unit: 'CM', height: 175, fitPreference: 'REGULAR' });
    expect(inactive.status).toBe(404);

    // Out-of-range height -> 400
    const badRange = await request(app)
      .post(`/api/v1/products/${PROD_ACTIVE_ID}/size-recommendation`)
      .set('x-store-key', STORE_A_KEY)
      .send({ unit: 'CM', height: 999, fitPreference: 'REGULAR' });
    expect(badRange.status).toBe(400);

    // Extra field (e.g. weight) rejected -> 400
    const extraField = await request(app)
      .post(`/api/v1/products/${PROD_ACTIVE_ID}/size-recommendation`)
      .set('x-store-key', STORE_A_KEY)
      .send({ unit: 'CM', height: 175, weight: 70, fitPreference: 'REGULAR' });
    expect(extraField.status).toBe(400);

    // Verify measurements were not logged or persisted in usageRecords
    expect(usageRecords).toHaveLength(0);
    const loggedText = logSpy.mock.calls.map((c) => c.join(' ')).join('\n');
    expect(loggedText).not.toContain('175');
    logSpy.mockRestore();
  });

  it('enforces audience matching matrix, blocks mismatches without spending quota, and protects kids uploads', async () => {
    const providerCalls: GenerateTryOnInput[] = [];
    mockProviderBehavior = async (input) => {
      providerCalls.push(input);
      return { image: await makeJpeg(512, 640), contentType: 'image/png' };
    };

    const logSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const errSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    const makeProd = (
      id: string,
      name: string,
      audience: Product['audience'],
      productType: Product['product_type'] = 'GARMENT',
    ): Product => ({
      id,
      store_id: STORE_A_ID,
      sku: `SKU-${id.slice(0, 6)}`,
      product_name: name,
      description: null,
      price: new Prisma.Decimal('59.00'),
      currency: 'USD',
      official_image_url: null,
      official_image_key: 'garments/oxford.jpg',
      image_source_url: null,
      image_etag: null,
      image_sha256: null,
      product_page_url: null,
      gallery_urls: '[]',
      category: 'Test',
      sizes: ['M'],
      is_active: true,
      try_on_enabled: true,
      try_on_local_override: false,
      source: 'manual',
      synced_at: null,
      audience,
      product_type: productType,
      size_chart_id: null,
      created_at: new Date(),
      updated_at: new Date(),
    });

    const dhotiId = '10000000-0000-4000-8000-000000000001';
    const sareeId = '10000000-0000-4000-8000-000000000002';
    const unisexAdultId = '10000000-0000-4000-8000-000000000003';
    const boysTeeId = '10000000-0000-4000-8000-000000000004';
    const unisexKidsId = '10000000-0000-4000-8000-000000000005';
    const accessoryMenId = '10000000-0000-4000-8000-000000000006';
    const noAudienceId = '10000000-0000-4000-8000-000000000007';

    products.push(
      makeProd(dhotiId, 'Cotton Dhoti', 'MEN'),
      makeProd(sareeId, 'Silk Saree', 'WOMEN'),
      makeProd(unisexAdultId, 'Unisex Hoodie', 'UNISEX_ADULT'),
      makeProd(boysTeeId, 'Boys Polo', 'BOYS'),
      makeProd(unisexKidsId, 'Kids Raincoat', 'UNISEX_KIDS'),
      makeProd(accessoryMenId, 'Mens Tie', 'MEN', 'ACCESSORY'),
      makeProd(noAudienceId, 'Legacy Kurta', null),
    );

    const shopperImg = await makeJpeg(400, 500);

    // 1. Missing section -> 400
    const noSection = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .attach('photo', shopperImg, 'person.jpg');
    expect(noSection.status).toBe(400);
    expect(noSection.body.error.code).toBe('SECTION_REQUIRED');

    // 2. Kids upload without guardianConfirmed=true -> 400
    const noGuardian = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'BOYS')
      .attach('photo', shopperImg, 'kid.jpg');
    expect(noGuardian.status).toBe(400);
    expect(noGuardian.body.error.code).toBe('GUARDIAN_CONFIRMATION_REQUIRED');

    // 3. Upload for each section
    const upMens = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .field('consent', 'true')
      .field('section', 'MENSWEAR')
      .attach('photo', shopperImg, 'men.jpg');
    expect(upMens.status).toBe(201);
    const cookie = upMens.headers['set-cookie'];

    const upWomens = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .set('Cookie', cookie)
      .field('consent', 'true')
      .field('section', 'WOMENSWEAR')
      .attach('photo', shopperImg, 'women.jpg');
    expect(upWomens.status).toBe(201);

    const upBoys = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .set('Cookie', cookie)
      .field('consent', 'true')
      .field('section', 'BOYS')
      .field('guardianConfirmed', 'true')
      .attach('photo', shopperImg, 'boys.jpg');
    expect(upBoys.status).toBe(201);
    expect(upBoys.body.isKidsSection).toBe(true);

    const upGirls = await request(app)
      .post('/api/v1/tryon/upload')
      .set('x-store-key', STORE_A_KEY)
      .set('Cookie', cookie)
      .field('consent', 'true')
      .field('section', 'GIRLS')
      .field('guardianConfirmed', 'true')
      .attach('photo', shopperImg, 'girls.jpg');
    expect(upGirls.status).toBe(201);

    // Verify kids retention (~2h) vs adult retention (~24h)
    const mensRow = uploads.find((u) => u.id === upMens.body.uploadId)!;
    const boysRow = uploads.find((u) => u.id === upBoys.body.uploadId)!;
    const mensHours = (mensRow.expires_at.getTime() - mensRow.created_at.getTime()) / 3_600_000;
    const boysHours = (boysRow.expires_at.getTime() - boysRow.created_at.getTime()) / 3_600_000;
    expect(mensHours).toBeGreaterThan(20);
    expect(boysHours).toBeLessThanOrEqual(2.1);
    expect(boysRow.guardian_confirmed_at).not.toBeNull();

    // 4. Blocked combinations spend zero quota, create zero jobs, make zero provider calls
    const blockedPairs: Array<[string, string, string]> = [
      [dhotiId, upWomens.body.uploadId, 'AUDIENCE_MISMATCH'],
      [sareeId, upMens.body.uploadId, 'AUDIENCE_MISMATCH'],
      [unisexAdultId, upBoys.body.uploadId, 'AUDIENCE_MISMATCH'],
      [unisexAdultId, upGirls.body.uploadId, 'AUDIENCE_MISMATCH'],
      [boysTeeId, upMens.body.uploadId, 'AUDIENCE_MISMATCH'],
      [unisexKidsId, upWomens.body.uploadId, 'AUDIENCE_MISMATCH'],
      [accessoryMenId, upWomens.body.uploadId, 'AUDIENCE_MISMATCH'],
      [noAudienceId, upMens.body.uploadId, 'PRODUCT_AUDIENCE_NOT_SET'],
    ];

    for (const [productId, uploadId, expectedCode] of blockedPairs) {
      const res = await request(app)
        .post('/api/v1/tryon/generate')
        .set('x-store-key', STORE_A_KEY)
        .set('Cookie', cookie)
        .send({ productId, uploadId });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe(expectedCode);
    }

    expect(jobs).toHaveLength(0);
    expect(usageRecords).toHaveLength(0);
    expect(providerCalls).toHaveLength(0);

    // 5. Extra fields in generate still rejected (400)
    const extraGen = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('Cookie', cookie)
      .send({ productId: dhotiId, uploadId: upMens.body.uploadId, section: 'MENSWEAR' });
    expect(extraGen.status).toBe(400);

    // 6. Allowed combinations succeed (UNISEX_ADULT for both adult sections, UNISEX_KIDS for both kids sections)
    const okUnisexAdult1 = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('Cookie', cookie)
      .send({ productId: unisexAdultId, uploadId: upMens.body.uploadId });
    expect(okUnisexAdult1.status).toBe(202);

    const okUnisexAdult2 = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('Cookie', cookie)
      .send({ productId: unisexAdultId, uploadId: upWomens.body.uploadId });
    expect(okUnisexAdult2.status).toBe(202);

    const okUnisexKids1 = await request(app)
      .post('/api/v1/tryon/generate')
      .set('x-store-key', STORE_A_KEY)
      .set('Cookie', cookie)
      .send({ productId: unisexKidsId, uploadId: upBoys.body.uploadId });
    expect(okUnisexKids1.status).toBe(202);

    // 7. Verify section never appears in logs
    const allLogs = [
      ...logSpy.mock.calls.map((c) => String(c[0])),
      ...errSpy.mock.calls.map((c) => String(c[0])),
    ].join('\n');
    expect(allLogs).not.toContain('MENSWEAR');
    expect(allLogs).not.toContain('WOMENSWEAR');
    expect(allLogs).not.toContain('BOYS');
    expect(allLogs).not.toContain('GIRLS');

    logSpy.mockRestore();
    errSpy.mockRestore();
  });
});
