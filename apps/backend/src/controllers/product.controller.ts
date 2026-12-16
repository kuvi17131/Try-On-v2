import type { NextFunction, Request, Response } from 'express';
import { ProductService } from '../services/product.service.js';
import { unauthorized } from '../utils/errors.js';
import {
  listProductsQuerySchema,
  productIdParamsSchema,
  sizeRecommendationBodySchema,
} from '../validators/product.validator.js';

export class ProductController {
  constructor(private readonly productService: ProductService = new ProductService()) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store) throw unauthorized('STORE_REQUIRED', 'Store authentication required.');
      const query = listProductsQuerySchema.parse(req.query);
      const result = await this.productService.listActiveProducts(req.store.id, query.category);
      res.json(result);
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store) throw unauthorized('STORE_REQUIRED', 'Store authentication required.');
      const { id } = productIdParamsSchema.parse(req.params);
      const product = await this.productService.getActiveProduct(req.store.id, id);
      res.json({ product });
    } catch (err) {
      next(err);
    }
  };

  sizeRecommendation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store || !req.shopper) {
        throw unauthorized('SESSION_REQUIRED', 'Store and shopper session are required.');
      }
      const { id } = productIdParamsSchema.parse(req.params);
      const body = sizeRecommendationBodySchema.parse(req.body);
      const recommendation = await this.productService.recommendSize(req.store.id, id, body);
      res.json(recommendation);
    } catch (err) {
      next(err);
    }
  };
}
