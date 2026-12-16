import { Router, type RequestHandler } from 'express';
import { ProductController } from '../controllers/product.controller.js';
import { sizeRecommendationRateLimiter } from '../middleware/rateLimit.js';
import type { ProductService } from '../services/product.service.js';

export function createProductRouter(
  productService?: ProductService,
  shopperSession?: RequestHandler,
): Router {
  const router = Router();
  const controller = new ProductController(productService);

  router.get('/', controller.list);
  router.get('/:id', controller.getById);

  if (shopperSession) {
    router.post(
      '/:id/size-recommendation',
      shopperSession,
      sizeRecommendationRateLimiter,
      controller.sizeRecommendation,
    );
  } else {
    router.post(
      '/:id/size-recommendation',
      sizeRecommendationRateLimiter,
      controller.sizeRecommendation,
    );
  }

  return router;
}
