import { Router } from 'express';
import multer from 'multer';
import { getEnv } from '../config/env.js';
import { AdminController } from '../controllers/admin.controller.js';
import { adminAuthMiddleware } from '../middleware/adminAuth.js';
import { adminLoginRateLimiter } from '../middleware/rateLimit.js';

export function createAdminRouter(): Router {
  const router = Router();
  const controller = new AdminController();

  const garmentUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: getEnv().MAX_UPLOAD_SIZE_MB * 1024 * 1024,
      files: 1,
    },
  });

  router.post('/login', adminLoginRateLimiter, controller.login);
  router.post('/logout', controller.logout);

  router.use(adminAuthMiddleware);
  router.get('/me', controller.me);
  router.get('/stores', controller.listStores);
  router.post('/stores/:storeId/rotate-key', controller.rotateStoreKey);
  router.post('/stores/:storeId/rotate-integration-secret', controller.rotateIntegrationSecret);
  router.put('/stores/:storeId/allowed-origins', controller.updateAllowedOrigins);
  router.get('/integration/sync-runs', controller.listSyncRuns);
  router.post('/integration/sync-now', controller.triggerMagentoSync);
  router.get('/products', controller.listProducts);
  router.post('/products', garmentUpload.single('image'), controller.createProduct);
  router.post('/products/check-image', garmentUpload.single('image'), controller.checkGarmentImage);
  router.post('/products/bulk-audience', controller.bulkSetAudience);
  router.get('/products/export-csv', controller.exportProductsCsv);
  router.post('/products/import-csv', controller.importProductsCsv);
  router.patch('/products/:productId', garmentUpload.single('image'), controller.updateProduct);
  router.get('/history', controller.getHistoryAndUsage);
  router.get('/status', controller.getApiStatus);
  router.post('/status/live-check', controller.runLiveCheck);
  router.get('/size-charts', controller.listSizeCharts);
  router.post('/size-charts', controller.createSizeChart);
  router.put('/size-charts/:chartId', controller.updateSizeChart);
  router.post('/size-charts/:chartId/duplicate', controller.duplicateSizeChart);
  router.delete('/size-charts/:chartId', controller.deleteSizeChart);

  return router;
}
