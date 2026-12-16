import { Router } from 'express';
import { UsageController } from '../controllers/usage.controller.js';
import type { UsageService } from '../services/usage.service.js';

export function createUsageRouter(usageService?: UsageService): Router {
  const router = Router();
  const controller = new UsageController(usageService);

  router.get('/', controller.getSummary);

  return router;
}
