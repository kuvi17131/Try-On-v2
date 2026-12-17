import { Router } from 'express';
import { IntegrationController } from './integration.controller.js';
import type { IntegrationSyncService } from './integration.service.js';

export function createIntegrationRouter(syncService?: IntegrationSyncService): Router {
  const router = Router();
  const controller = new IntegrationController(syncService);

  router.put('/products/:sku', controller.upsertBySku);
  router.post('/products/batch', controller.batchUpsert);
  router.patch('/products/:sku', controller.patchActive);
  router.delete('/products/:sku', controller.deactivateBySku);

  return router;
}
