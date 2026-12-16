import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import sharp from 'sharp';
import type { AdminApiStatusResponse, AdminProductDTO } from '@tryon/shared-types';
import { getEnv } from '../config/env.js';
import { ADMIN_COOKIE_NAME, signAdminToken } from '../middleware/adminAuth.js';
import { getTryOnProvider } from '../providers/photoroom.provider.js';
import { ProductRepository } from '../repositories/product.repository.js';
import { SizeChartRepository, toSizeChartDTO } from '../repositories/sizeChart.repository.js';
import { StoreRepository } from '../repositories/store.repository.js';
import { TryOnRepository } from '../repositories/tryon.repository.js';
import { getStorageService } from '../services/storage.service.js';
import { UsageService } from '../services/usage.service.js';
import { constantTimeEqual, sha256Hex } from '../utils/crypto.js';
import { badRequest, notFound, unauthorized } from '../utils/errors.js';
import { validateGarmentBuffer } from '../utils/imageValidation.js';
import {
  adminCreateProductSchema,
  adminLoginSchema,
  adminSizeChartSchema,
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
            externalProductId: p.external_product_id,
            productName: p.product_name,
            description: p.description,
            price: Number(p.price),
            category: p.category,
            imageUrl,
            isActive: p.is_active,
            tryOnEnabled: p.try_on_enabled,
            sizes: Array.isArray(p.sizes)
              ? p.sizes
              : String(p.sizes)
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
            sizeChartId: p.size_chart_id ?? null,
            hasSizeChart: Boolean(p.size_chart_id),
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

      const validBuffer = await validateGarmentBuffer(req.file.buffer);
      const storageKey = `garments/${body.storeId}/${body.externalProductId}-${Date.now()}.jpg`;
      const jpegBuffer = await sharp(validBuffer).jpeg({ quality: 90 }).toBuffer();
      await getStorageService().uploadPrivateObject(storageKey, jpegBuffer, 'image/jpeg');

      const isSqlite = getEnv().DATABASE_URL.startsWith('file:');
      const product = await this.productRepo.create({
        store_id: body.storeId,
        external_product_id: body.externalProductId,
        product_name: body.productName,
        description: body.description ?? null,
        price: body.price,
        category: body.category,
        sizes: (isSqlite ? body.sizes.join(',') : body.sizes) as never,
        is_active: body.isActive,
        try_on_enabled: body.tryOnEnabled,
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
      let newImageKey: string | undefined;

      if (req.file) {
        const validBuffer = await validateGarmentBuffer(req.file.buffer);
        newImageKey = `garments/${existing.store_id}/${existing.external_product_id}-${Date.now()}.jpg`;
        const jpegBuffer = await sharp(validBuffer).jpeg({ quality: 90 }).toBuffer();
        await getStorageService().uploadPrivateObject(newImageKey, jpegBuffer, 'image/jpeg');
      }

      const isSqlite = getEnv().DATABASE_URL.startsWith('file:');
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
      });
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
