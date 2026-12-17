import type { NextFunction, Request, Response } from 'express';
import { ProductService } from '../services/product.service.js';
import { badRequest, unauthorized } from '../utils/errors.js';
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
      const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
      if (!rawId) {
        throw badRequest('PRODUCT_ID_REQUIRED', 'Product ID or SKU is required.');
      }
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);
      const product = isUuid
        ? await this.productService.getActiveProduct(req.store.id, rawId)
        : await this.productService.getActiveProductBySku(req.store.id, rawId);
      res.json({ product });
    } catch (err) {
      next(err);
    }
  };

  getWidgetConfig = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store) throw unauthorized('STORE_REQUIRED', 'Store authentication required.');
      const sku = typeof req.query.sku === 'string' ? req.query.sku.trim() : '';
      if (!sku) {
        throw badRequest('SKU_REQUIRED', 'Query parameter "sku" is required.');
      }
      const config = await this.productService.getWidgetConfig(req.store.id, sku);
      res.setHeader('Cache-Control', 'private, max-age=60');
      res.json(config);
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
