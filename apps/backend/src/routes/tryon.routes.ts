import { Router } from 'express';
import { TryOnController } from '../controllers/tryon.controller.js';
import { generateRateLimiter } from '../middleware/rateLimit.js';
import type { TryOnService } from '../services/tryon.service.js';

export function createTryOnRouter(tryOnService?: TryOnService): Router {
  const router = Router();
  const controller = new TryOnController(tryOnService);

  router.post('/generate', generateRateLimiter, controller.generate);
  // Register /history BEFORE /:jobId
  router.get('/history', controller.history);
  router.get('/:jobId', controller.getJob);
  router.delete('/:jobId', controller.deleteResult);
  router.delete('/:jobId/photo', controller.deletePhoto);

  return router;
}
