import type { NextFunction, Request, Response } from 'express';
import { unauthorized } from '../../utils/errors.js';
import { IntegrationSyncService } from './integration.service.js';
import {
  integrationBatchSchema,
  integrationPatchActiveSchema,
  integrationProductInputSchema,
  skuParamSchema,
} from './integration.validator.js';

export class IntegrationController {
  constructor(private readonly syncService: IntegrationSyncService = new IntegrationSyncService()) {}

  upsertBySku = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.integrationStore) {
        throw unauthorized('INVALID_INTEGRATION_SECRET', 'Integration store context is required.');
      }
      const { sku } = skuParamSchema.parse(req.params);
      const body = integrationProductInputSchema.parse(req.body);
      const result = await this.syncService.upsertProduct(req.integrationStore.id, sku, body);
      res.status(result.action === 'created' ? 201 : 200).json(result);
    } catch (err) {
      next(err);
    }
  };

  batchUpsert = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.integrationStore) {
        throw unauthorized('INVALID_INTEGRATION_SECRET', 'Integration store context is required.');
      }
      const body = integrationBatchSchema.parse(req.body);
      const result = await this.syncService.batchUpsertProducts(req.integrationStore.id, body.items);
      res.status(result.failed > 0 && result.succeeded === 0 ? 422 : 200).json(result);
    } catch (err) {
      next(err);
    }
  };

  patchActive = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.integrationStore) {
        throw unauthorized('INVALID_INTEGRATION_SECRET', 'Integration store context is required.');
      }
      const { sku } = skuParamSchema.parse(req.params);
      const body = integrationPatchActiveSchema.parse(req.body);
      const result = await this.syncService.setProductActive(
        req.integrationStore.id,
        sku,
        body.active,
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  };

  deactivateBySku = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.integrationStore) {
        throw unauthorized('INVALID_INTEGRATION_SECRET', 'Integration store context is required.');
      }
      const { sku } = skuParamSchema.parse(req.params);
      const result = await this.syncService.setProductActive(req.integrationStore.id, sku, false);
      res.json(result);
    } catch (err) {
      next(err);
    }
  };
}
