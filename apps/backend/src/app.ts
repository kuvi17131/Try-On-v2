import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { HealthResponse } from '@tryon/shared-types';
import { getEnv } from './config/env.js';
import { getPrisma } from './config/prisma.js';
import { ProductController } from './controllers/product.controller.js';
import { buildOpenApiSpec } from './docs/openapi.js';
import { getStorageService, LocalStorageService } from './services/storage.service.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createIntegrationAuthMiddleware } from './middleware/integrationAuth.js';
import { generalRateLimiter, uploadRateLimiter } from './middleware/rateLimit.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createShopperSessionMiddleware } from './middleware/shopperSession.js';
import { createStoreAuthMiddleware } from './middleware/storeAuth.js';
import { createIntegrationRouter } from './modules/integration/integration.routes.js';
import type { IntegrationSyncService } from './modules/integration/integration.service.js';
import type { StoreRepository } from './repositories/store.repository.js';
import type { UserRepository } from './repositories/user.repository.js';
import { createAdminRouter } from './routes/admin.routes.js';
import { createProductRouter } from './routes/product.routes.js';
import { createTryOnRouter } from './routes/tryon.routes.js';
import { createUploadRouter } from './routes/upload.routes.js';
import { createUsageRouter } from './routes/usage.routes.js';
import { WIDGET_VERSION } from './shared/constants.js';
import type { ProductService } from './services/product.service.js';
import type { TryOnService } from './services/tryon.service.js';
import type { UploadService } from './services/upload.service.js';
import type { UsageService } from './services/usage.service.js';

export interface AppDependencies {
  allowedDomainsLoader?: () => Promise<string[]>;
  storeRepo?: StoreRepository;
  userRepo?: UserRepository;
  productService?: ProductService;
  uploadService?: UploadService;
  tryOnService?: TryOnService;
  usageService?: UsageService;
  integrationSyncService?: IntegrationSyncService;
}

export function createApp(deps: AppDependencies = {}): Express {
  const env = getEnv();
  const app = express();

  app.set('trust proxy', 1);

  app.use(requestIdMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: async (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        try {
          const frontendOrigin = new URL(env.FRONTEND_URL).origin;
          if (origin === frontendOrigin) {
            callback(null, true);
            return;
          }
          if (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') {
            const parsed = new URL(origin);
            if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
              callback(null, true);
              return;
            }
          }
          if (deps.allowedDomainsLoader) {
            const domains = await deps.allowedDomainsLoader();
            const parsed = new URL(origin);
            if (domains.includes(parsed.origin) || domains.includes(parsed.hostname)) {
              callback(null, true);
              return;
            }
          }
          callback(null, false);
        } catch {
          callback(null, false);
        }
      },
      credentials: true,
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'x-store-key',
        'x-session-token',
        'x-request-id',
      ],
      exposedHeaders: ['x-session-token', 'x-request-id'],
    }),
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());
  app.use(generalRateLimiter);

  app.get('/api/health', (_req, res) => {
    const payload: HealthResponse = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      mode: env.PHOTOROOM_MODE,
    };
    res.json(payload);
  });

  app.get('/api/ready', async (_req, res) => {
    let dbOk = false;
    let storageOk = false;
    try {
      await getPrisma().$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }
    try {
      const storage = getStorageService();
      storageOk = storage.checkReady ? await storage.checkReady() : true;
    } catch {
      storageOk = false;
    }
    const ready = dbOk && storageOk;
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not_ready',
      checks: {
        database: dbOk ? 'ok' : 'error',
        storage: storageOk ? 'ok' : 'error',
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/storage/signed', async (req, res, next) => {
    try {
      const path = typeof req.query.path === 'string' ? req.query.path : '';
      const exp = Number(req.query.exp);
      const sig = typeof req.query.sig === 'string' ? req.query.sig : '';

      if (!path || !sig || !LocalStorageService.verifySignature(path, exp, sig, env.SESSION_SECRET)) {
        res.status(403).json({
          error: { code: 'INVALID_SIGNED_URL', message: 'Signed URL is invalid or expired.' },
        });
        return;
      }

      const buf = await getStorageService().downloadPrivateObject(path);
      const contentType = path.endsWith('.png')
        ? 'image/png'
        : path.endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buf);
    } catch (err) {
      next(err);
    }
  });

  if (env.NODE_ENV !== 'production') {
    app.get('/api/docs', (_req, res) => {
      res.json(buildOpenApiSpec(env.API_BASE_URL));
    });
  }

  const serveWidgetBundle = (cacheControl: string) => (_req: express.Request, res: express.Response) => {
    const candidates = [
      resolve(process.cwd(), 'apps/frontend/dist/widget.js'),
      resolve(process.cwd(), '../frontend/dist/widget.js'),
    ];
    const widgetPath = candidates.find((p) => existsSync(p));
    if (!widgetPath) {
      res.status(404).json({ error: { code: 'WIDGET_NOT_BUILT', message: 'widget.js not built.' } });
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', cacheControl);
    res.sendFile(widgetPath);
  };

  app.get('/widget/widget.js', serveWidgetBundle('public, max-age=300'));
  app.get(`/widget/${WIDGET_VERSION}/widget.js`, serveWidgetBundle('public, max-age=31536000, immutable'));

  const storeAuth = createStoreAuthMiddleware(deps.storeRepo);
  const integrationAuth = createIntegrationAuthMiddleware(deps.storeRepo);
  const shopperSession = createShopperSessionMiddleware(deps.userRepo);
  const productController = new ProductController(deps.productService);

  app.get('/api/v1/widget/config', storeAuth, productController.getWidgetConfig);

  app.use('/api/v1/products', storeAuth, createProductRouter(deps.productService, shopperSession));

  app.use('/api/v1/integration', integrationAuth, createIntegrationRouter(deps.integrationSyncService));

  app.use(
    '/api/v1/tryon',
    storeAuth,
    shopperSession,
    uploadRateLimiter,
    createUploadRouter(deps.uploadService),
  );
  app.use('/api/v1/tryon', storeAuth, shopperSession, createTryOnRouter(deps.tryOnService));

  app.use('/api/v1/usage', storeAuth, createUsageRouter(deps.usageService));

  app.use('/api/v1/admin', createAdminRouter());

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint not found',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
