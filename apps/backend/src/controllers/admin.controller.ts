import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import sharp from 'sharp';
import {
  PRODUCT_AUDIENCES,
  PRODUCT_TYPES,
  getCompatibleSections,
  type AdminApiStatusResponse,
  type AdminProductDTO,
  type ProductAudience,
  type ProductType,
} from '@tryon/shared-types';
import { getEnv } from '../config/env.js';
import { getPrisma } from '../config/prisma.js';
import { ADMIN_COOKIE_NAME, signAdminToken } from '../middleware/adminAuth.js';
import { getTryOnProvider } from '../providers/photoroom.provider.js';
import { runCatalogueSync, toSyncRunDTO } from '../catalogue/catalogueSync.runner.js';
import { ProductRepository } from '../repositories/product.repository.js';
import { SizeChartRepository, toSizeChartDTO } from '../repositories/sizeChart.repository.js';
import { StoreRepository, parseAllowedOrigins } from '../repositories/store.repository.js';
import { TryOnRepository } from '../repositories/tryon.repository.js';
import { getStorageService } from '../services/storage.service.js';
import { UsageService } from '../services/usage.service.js';
import { constantTimeEqual, sha256Hex } from '../utils/crypto.js';
import { badRequest, notFound, unauthorized } from '../utils/errors.js';
import { analyzeGarmentImageQuality, validateGarmentBuffer } from '../utils/imageValidation.js';
import {
  adminBulkSetAudienceSchema,
  adminCreateProductSchema,
  adminCsvImportSchema,
  adminLoginSchema,
  adminSizeChartSchema,
  adminUpdateAllowedOriginsSchema,
  adminUpdateProductSchema,
} from '../validators/admin.validator.js';

export class AdminController {
  constructor(
    private readonly storeRepo: StoreRepository = new StoreRepository(),
    private readonly productRepo: ProductRepository = new ProductRepository(),
    private readonly tryOnRepo: TryOnRepository = new TryOnRepository(),
    private readonly usageService: UsageService = new UsageService(),
    private readonly sizeChartRepo: SizeChartRepository = new SizeChartRepository(),
  ) {}

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email, password } = adminLoginSchema.parse(req.body);
      const env = getEnv();

      const emailMatches = constantTimeEqual(email.toLowerCase(), env.ADMIN_EMAIL.toLowerCase());
      const passwordMatches = await bcrypt.compare(password, env.ADMIN_PASSWORD_HASH);

      if (!emailMatches || !passwordMatches) {
        throw unauthorized('INVALID_CREDENTIALS', 'Invalid admin email or password.');
      }

      const token = signAdminToken(env.ADMIN_EMAIL);
      res.cookie(ADMIN_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 8 * 60 * 60 * 1000,
      });

      res.json({ authenticated: true, email: env.ADMIN_EMAIL });
    } catch (err) {
      next(err);
    }
  };

  logout = async (_req: Request, res: Response): Promise<void> => {
    res.clearCookie(ADMIN_COOKIE_NAME);
    res.status(204).send();
  };

  me = async (req: Request, res: Response): Promise<void> => {
    res.json({ authenticated: true, email: req.adminEmail });
  };

  listStores = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const stores = await this.storeRepo.listAll();
      res.json({
        stores: stores.map((s) => ({
          id: s.id,
          storeName: s.store_name,
          websiteDomain: s.website_domain,
          allowedOrigins: parseAllowedOrigins(s),
          hasIntegrationSecret: Boolean(s.integration_secret_hash),
          createdAt: s.created_at.toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  };

  rotateStoreKey = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const storeId = typeof req.params.storeId === 'string' ? req.params.storeId : '';
      if (!storeId) throw badRequest('STORE_ID_REQUIRED', 'Store ID is required.');
      const store = await this.storeRepo.findById(storeId);
      if (!store) throw notFound('STORE_NOT_FOUND', 'Store not found.');

      const plaintextKey = `store_live_${randomBytes(16).toString('hex')}`;
      const newHash = sha256Hex(plaintextKey);
      await this.storeRepo.rotateApiKeyHash(store.id, newHash);

      res.json({
        storeId: store.id,
        storeKey: plaintextKey,
        note: 'Copy this key now. It will not be shown again.',
      });
    } catch (err) {
      next(err);
    }
  };

  rotateIntegrationSecret = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const storeId = typeof req.params.storeId === 'string' ? req.params.storeId : '';
      if (!storeId) throw badRequest('STORE_ID_REQUIRED', 'Store ID is required.');
      const store = await this.storeRepo.findById(storeId);
      if (!store) throw notFound('STORE_NOT_FOUND', 'Store not found.');

      const plaintextSecret = `tryon_sec_${randomBytes(24).toString('hex')}`;
      const newHash = sha256Hex(plaintextSecret);
      await this.storeRepo.rotateIntegrationSecretHash(store.id, newHash);

      res.json({
        storeId: store.id,
        integrationSecret: plaintextSecret,
        note: 'Copy this server API secret now. It will not be shown again.',
      });
    } catch (err) {
      next(err);
    }
  };

  updateAllowedOrigins = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const storeId = typeof req.params.storeId === 'string' ? req.params.storeId : '';
      if (!storeId) throw badRequest('STORE_ID_REQUIRED', 'Store ID is required.');
      const store = await this.storeRepo.findById(storeId);
      if (!store) throw notFound('STORE_NOT_FOUND', 'Store not found.');

      const body = adminUpdateAllowedOriginsSchema.parse(req.body);
      const updated = await this.storeRepo.updateAllowedOrigins(store.id, body.origins);
      res.json({
        storeId: updated.id,
        allowedOrigins: parseAllowedOrigins(updated),
      });
    } catch (err) {
      next(err);
    }
  };

  listSyncRuns = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const runs = await getPrisma().syncRun.findMany({
        orderBy: { started_at: 'desc' },
        take: 20,
      });
      res.json({ syncRuns: runs.map(toSyncRunDTO) });
    } catch (err) {
      next(err);
    }
  };

  triggerMagentoSync = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const storeId =
        typeof req.body?.storeId === 'string'
          ? req.body.storeId
          : (await this.storeRepo.listAll())[0]?.id;
      if (!storeId) throw badRequest('STORE_ID_REQUIRED', 'Store ID is required.');
      const result = await runCatalogueSync({ storeId });
      res.json({ syncRun: result });
    } catch (err) {
      next(err);
    }
  };

  listProducts = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const products = await this.productRepo.listAllForAdmin();
      const storage = getStorageService();
      const dtos: AdminProductDTO[] = await Promise.all(
        products.map(async (p) => {
          const imageUrl = p.official_image_key
            ? await storage.createSignedUrl(p.official_image_key, 900)
            : (p.official_image_url ?? '');
          return {
            id: p.id,
            storeId: p.store_id,
            sku: p.sku,
            productName: p.product_name,
            description: p.description,
            price: Number(p.price),
            currency: p.currency ?? 'USD',
            category: p.category,
            imageUrl,
            isActive: p.is_active,
            tryOnEnabled: p.try_on_enabled,
            tryOnLocalOverride: p.try_on_local_override ?? false,
            source: p.source ?? 'manual',
            productPageUrl: p.product_page_url ?? null,
            sizes: Array.isArray(p.sizes)
              ? p.sizes
              : String(p.sizes)
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
            sizeChartId: p.size_chart_id ?? null,
            hasSizeChart: Boolean(p.size_chart_id),
            audience: (p.audience as ProductAudience | null) ?? null,
            productType: ((p.product_type as ProductType | null) ?? 'GARMENT'),
            tryOnAvailableFor: getCompatibleSections(
              (p.audience as ProductAudience | null) ?? null,
            ),
            syncedAt: p.synced_at ? p.synced_at.toISOString() : null,
            hasOfficialImageKey: Boolean(p.official_image_key),
            officialImageUrl: p.official_image_url,
            createdAt: p.created_at.toISOString(),
            updatedAt: p.updated_at.toISOString(),
          };
        }),
      );
      res.json({ products: dtos });
    } catch (err) {
      next(err);
    }
  };

  createProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = adminCreateProductSchema.parse(req.body);
      if (!req.file) {
        throw badRequest('IMAGE_REQUIRED', 'Official garment image file is required.');
      }

      if (body.tryOnEnabled && !body.audience) {
        throw badRequest(
          'AUDIENCE_REQUIRED',
          'Audience is required before enabling virtual try-on.',
        );
      }
      if (body.tryOnEnabled && !body.photoAcknowledged) {
        throw badRequest(
          'PHOTO_ACK_REQUIRED',
          'Please confirm this photo shows the whole product clearly with the pattern visible.',
        );
      }

      const validBuffer = await validateGarmentBuffer(req.file.buffer);
      const qualityReport = await analyzeGarmentImageQuality(validBuffer);
      if (qualityReport.hardFail) {
        const resCheck = qualityReport.checks.find((c) => c.status === 'fail');
        throw badRequest(
          'GARMENT_RESOLUTION_TOO_LOW',
          resCheck?.message || 'Product image does not meet minimum resolution requirements.',
        );
      }

      const storageKey = `garments/${body.storeId}/${body.sku}-${Date.now()}.jpg`;
      const jpegBuffer = await sharp(validBuffer).jpeg({ quality: 90 }).toBuffer();
      await getStorageService().uploadPrivateObject(storageKey, jpegBuffer, 'image/jpeg');

      const isSqlite = getEnv().DATABASE_URL.startsWith('file:');
      const product = await this.productRepo.create({
        store_id: body.storeId,
        sku: body.sku,
        product_name: body.productName,
        description: body.description ?? null,
        price: body.price,
        category: body.category,
        sizes: (isSqlite ? body.sizes.join(',') : body.sizes) as never,
        is_active: body.isActive,
        try_on_enabled: body.tryOnEnabled,
        audience: body.audience,
        product_type: body.productType,
        size_chart_id: body.sizeChartId ?? null,
        official_image_key: storageKey,
      });

      res.status(201).json({ id: product.id });
    } catch (err) {
      next(err);
    }
  };

  updateProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const productId = typeof req.params.productId === 'string' ? req.params.productId : '';
      if (!productId) throw badRequest('PRODUCT_ID_REQUIRED', 'Product ID is required.');
      const existing = await this.productRepo.findById(productId);
      if (!existing) throw notFound('PRODUCT_NOT_FOUND', 'Product not found.');

      const body = adminUpdateProductSchema.parse(req.body);
      const nextTryOnEnabled = body.tryOnEnabled ?? existing.try_on_enabled;
      const nextAudience =
        body.audience !== undefined
          ? body.audience
          : ((existing.audience as ProductAudience | null) ?? null);

      if (nextTryOnEnabled && !nextAudience) {
        throw badRequest(
          'AUDIENCE_REQUIRED',
          'Audience is required before enabling virtual try-on.',
        );
      }

      let newImageKey: string | undefined;

      if (req.file) {
        if (nextTryOnEnabled && !body.photoAcknowledged) {
          throw badRequest(
            'PHOTO_ACK_REQUIRED',
            'Please confirm this photo shows the whole product clearly with the pattern visible.',
          );
        }
        const validBuffer = await validateGarmentBuffer(req.file.buffer);
        const qualityReport = await analyzeGarmentImageQuality(validBuffer);
        if (qualityReport.hardFail) {
          const resCheck = qualityReport.checks.find((c) => c.status === 'fail');
          throw badRequest(
            'GARMENT_RESOLUTION_TOO_LOW',
            resCheck?.message || 'Product image does not meet minimum resolution requirements.',
          );
        }
        newImageKey = `garments/${existing.store_id}/${existing.sku}-${Date.now()}.jpg`;
        const jpegBuffer = await sharp(validBuffer).jpeg({ quality: 90 }).toBuffer();
        await getStorageService().uploadPrivateObject(newImageKey, jpegBuffer, 'image/jpeg');
      }

      const isSqlite = getEnv().DATABASE_URL.startsWith('file:');
      const localOverrideUpdate =
        existing.source !== 'manual' && body.tryOnEnabled !== undefined
          ? { try_on_local_override: !body.tryOnEnabled }
          : {};
      const updated = await this.productRepo.update(existing.id, {
        ...(body.productName !== undefined ? { product_name: body.productName } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.price !== undefined ? { price: body.price } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.sizes !== undefined
          ? { sizes: (isSqlite ? body.sizes.join(',') : body.sizes) as never }
          : {}),
        ...(body.isActive !== undefined ? { is_active: body.isActive } : {}),
        ...(body.tryOnEnabled !== undefined ? { try_on_enabled: body.tryOnEnabled } : {}),
        ...localOverrideUpdate,
        ...(body.audience !== undefined ? { audience: body.audience } : {}),
        ...(body.productType !== undefined ? { product_type: body.productType } : {}),
        ...(body.sizeChartId !== undefined
          ? body.sizeChartId
            ? { size_chart: { connect: { id: body.sizeChartId } } }
            : { size_chart: { disconnect: true } }
          : {}),
        ...(newImageKey !== undefined ? { official_image_key: newImageKey } : {}),
      });

      res.json({
        id: updated.id,
        isActive: updated.is_active,
        tryOnEnabled: updated.try_on_enabled,
        audience: updated.audience,
        productType: updated.product_type,
      });
    } catch (err) {
      next(err);
    }
  };

  checkGarmentImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.file) {
        throw badRequest('IMAGE_REQUIRED', 'Image file is required.');
      }
      const report = await analyzeGarmentImageQuality(req.file.buffer);
      res.json(report);
    } catch (err) {
      next(err);
    }
  };

  bulkSetAudience = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = adminBulkSetAudienceSchema.parse(req.body);
      const result = await getPrisma().product.updateMany({
        where: { id: { in: body.productIds } },
        data: { audience: body.audience },
      });
      res.json({ updatedCount: result.count, audience: body.audience });
    } catch (err) {
      next(err);
    }
  };

  exportProductsCsv = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const products = await this.productRepo.listAllForAdmin();
      const esc = (v: string | number | boolean | null | undefined): string => {
        const str = v === null || v === undefined ? '' : String(v);
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };
      const header = [
        'sku',
        'product_name',
        'description',
        'price',
        'category',
        'sizes',
        'audience',
        'product_type',
        'is_active',
        'try_on_enabled',
        'official_image_url',
      ].join(',');

      const lines = products.map((p) => {
        const sizesStr = Array.isArray(p.sizes) ? p.sizes.join('|') : String(p.sizes);
        return [
          esc(p.sku),
          esc(p.product_name),
          esc(p.description ?? ''),
          esc(Number(p.price)),
          esc(p.category),
          esc(sizesStr),
          esc(p.audience ?? ''),
          esc(p.product_type ?? 'GARMENT'),
          esc(p.is_active),
          esc(p.try_on_enabled),
          esc(p.official_image_url ?? ''),
        ].join(',');
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="products-export.csv"');
      res.send([header, ...lines].join('\n'));
    } catch (err) {
      next(err);
    }
  };

  importProductsCsv = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = adminCsvImportSchema.parse(req.body);
      const rawLines = body.csv
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (rawLines.length < 2) {
        throw badRequest('CSV_EMPTY', 'CSV must include a header row and at least one product row.');
      }

      const parseCsvLine = (line: string): string[] => {
        const result: string[] = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
              current += '"';
              i += 1;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (ch === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
          } else {
            current += ch;
          }
        }
        result.push(current.trim());
        return result;
      };

      const headers = parseCsvLine(rawLines[0] ?? '').map((h) => h.toLowerCase());
      if (!headers.includes('sku') && !headers.includes('external_product_id')) {
        throw badRequest('CSV_MISSING_COLUMN', 'CSV is missing required column "sku".');
      }
      for (const col of ['product_name', 'price', 'category', 'audience']) {
        if (!headers.includes(col)) {
          throw badRequest('CSV_MISSING_COLUMN', `CSV is missing required column "${col}".`);
        }
      }

      const isSqlite = getEnv().DATABASE_URL.startsWith('file:');
      const prisma = getPrisma();
      let importedCount = 0;

      for (let rowIdx = 1; rowIdx < rawLines.length; rowIdx++) {
        const values = parseCsvLine(rawLines[rowIdx] ?? '');
        const row: Record<string, string> = {};
        headers.forEach((h, i) => {
          row[h] = values[i] ?? '';
        });

        const lineNum = rowIdx + 1;
        const sku = row.sku || row.external_product_id;
        const name = row.product_name;
        const price = Number(row.price);
        const category = row.category;

        if (!sku || !name || !category || Number.isNaN(price) || price <= 0) {
          throw badRequest(
            'CSV_INVALID_ROW',
            `Row ${lineNum}: sku, product_name, category, and positive price are required.`,
          );
        }

        const rawAudience = (row.audience ?? '').toUpperCase();
        if (!PRODUCT_AUDIENCES.includes(rawAudience as ProductAudience)) {
          throw badRequest(
            'CSV_INVALID_AUDIENCE',
            `Row ${lineNum}: invalid audience "${row.audience ?? ''}". Must be one of ${PRODUCT_AUDIENCES.join(', ')}.`,
          );
        }

        const rawType = (row.product_type || 'GARMENT').toUpperCase();
        if (!PRODUCT_TYPES.includes(rawType as ProductType)) {
          throw badRequest(
            'CSV_INVALID_PRODUCT_TYPE',
            `Row ${lineNum}: invalid product_type "${row.product_type ?? ''}". Must be GARMENT or ACCESSORY.`,
          );
        }

        const sizesArr = (row.sizes || 'S|M|L|XL')
          .split(/[|,]/)
          .map((s) => s.trim())
          .filter(Boolean);
        const isActive = row.is_active ? row.is_active.toLowerCase() !== 'false' : true;
        const tryOnEnabled = row.try_on_enabled
          ? row.try_on_enabled.toLowerCase() === 'true'
          : rawType === 'GARMENT';

        await prisma.product.upsert({
          where: {
            store_id_sku: {
              store_id: body.storeId,
              sku,
            },
          },
          update: {
            product_name: name,
            description: row.description || null,
            price,
            category,
            sizes: (isSqlite ? sizesArr.join(',') : sizesArr) as never,
            audience: rawAudience as ProductAudience,
            product_type: rawType as ProductType,
            is_active: isActive,
            try_on_enabled: tryOnEnabled,
            ...(row.official_image_url ? { official_image_url: row.official_image_url } : {}),
          },
          create: {
            store_id: body.storeId,
            sku,
            product_name: name,
            description: row.description || null,
            price,
            category,
            sizes: (isSqlite ? sizesArr.join(',') : sizesArr) as never,
            audience: rawAudience as ProductAudience,
            product_type: rawType as ProductType,
            is_active: isActive,
            try_on_enabled: tryOnEnabled,
            official_image_url: row.official_image_url || null,
          },
        });
        importedCount += 1;
      }

      res.json({ importedCount });
    } catch (err) {
      next(err);
    }
  };

  getHistoryAndUsage = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const [summary, usageRecords, jobs] = await Promise.all([
        this.usageService.getUsageSummary(),
        this.usageService.getRecentUsageHistory(50),
        this.tryOnRepo.listAllForAdmin(50),
      ]);

      res.json({
        summary,
        usageRecords,
        jobs: jobs.map((j) => ({
          jobId: j.id,
          status: j.status,
          productId: j.product_id,
          productName: j.product.product_name,
          errorCode: j.error_code ?? undefined,
          errorMessage: j.error_message ?? undefined,
          createdAt: j.created_at.toISOString(),
          completedAt: j.completed_at?.toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  };

  getApiStatus = async (_req: Request, res: Response): Promise<void> => {
    const env = getEnv();
    const payload: AdminApiStatusResponse = {
      configured:
        Boolean(env.PHOTOROOM_API_KEY) && env.PHOTOROOM_API_KEY !== 'sandbox_YOUR_API_KEY',
      mode: env.PHOTOROOM_MODE,
      apiUrl: env.PHOTOROOM_API_URL,
      keyPrefixValid:
        env.PHOTOROOM_MODE === 'sandbox'
          ? env.PHOTOROOM_API_KEY.startsWith('sandbox_')
          : env.PHOTOROOM_API_KEY.length > 0,
      dailyLimit: env.SANDBOX_DAILY_LIMIT,
      monthlyLimit: env.SANDBOX_MONTHLY_LIMIT,
      maxUploadSizeMb: env.MAX_UPLOAD_SIZE_MB,
    };
    res.json(payload);
  };

  runLiveCheck = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const tinyImage = await sharp({
        create: {
          width: 256,
          height: 256,
          channels: 3,
          background: { r: 240, g: 240, b: 240 },
        },
      })
        .jpeg()
        .toBuffer();

      const provider = getTryOnProvider();
      const result = await provider.generateTryOn({
        personImage: tinyImage,
        garmentImage: tinyImage,
      });

      res.json({
        ok: true,
        contentType: result.contentType,
        bytes: result.image.length,
      });
    } catch (err) {
      next(err);
    }
  };

  listSizeCharts = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const charts = await this.sizeChartRepo.listByStore();
      res.json({ charts: charts.map(toSizeChartDTO) });
    } catch (err) {
      next(err);
    }
  };

  createSizeChart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = adminSizeChartSchema.parse(req.body);
      const created = await this.sizeChartRepo.create(body);
      res.status(201).json({ chart: toSizeChartDTO(created) });
    } catch (err) {
      next(err);
    }
  };

  updateSizeChart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const chartId = typeof req.params.chartId === 'string' ? req.params.chartId : '';
      if (!chartId) throw badRequest('CHART_ID_REQUIRED', 'Size chart ID is required.');
      const existing = await this.sizeChartRepo.findById(chartId);
      if (!existing) throw notFound('CHART_NOT_FOUND', 'Size chart not found.');

      const body = adminSizeChartSchema.parse(req.body);
      const updated = await this.sizeChartRepo.update(existing.id, {
        name: body.name,
        unit: body.unit,
        rows: body.rows,
      });
      res.json({ chart: toSizeChartDTO(updated) });
    } catch (err) {
      next(err);
    }
  };

  duplicateSizeChart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const chartId = typeof req.params.chartId === 'string' ? req.params.chartId : '';
      if (!chartId) throw badRequest('CHART_ID_REQUIRED', 'Size chart ID is required.');
      const existing = await this.sizeChartRepo.findById(chartId);
      if (!existing) throw notFound('CHART_NOT_FOUND', 'Size chart not found.');

      const dto = toSizeChartDTO(existing);
      const created = await this.sizeChartRepo.create({
        storeId: dto.storeId,
        name: `${dto.name} (Copy)`,
        unit: dto.unit,
        rows: dto.rows,
      });
      res.status(201).json({ chart: toSizeChartDTO(created) });
    } catch (err) {
      next(err);
    }
  };

  deleteSizeChart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const chartId = typeof req.params.chartId === 'string' ? req.params.chartId : '';
      if (!chartId) throw badRequest('CHART_ID_REQUIRED', 'Size chart ID is required.');
      const existing = await this.sizeChartRepo.findById(chartId);
      if (!existing) throw notFound('CHART_NOT_FOUND', 'Size chart not found.');
      await this.sizeChartRepo.delete(existing.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}
