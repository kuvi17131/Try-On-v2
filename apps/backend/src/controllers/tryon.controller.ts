import type { NextFunction, Request, Response } from 'express';
import { TryOnService } from '../services/tryon.service.js';
import { unauthorized } from '../utils/errors.js';
import { generateTryOnSchema, jobIdParamsSchema } from '../validators/tryon.validator.js';

export class TryOnController {
  constructor(private readonly tryOnService: TryOnService = new TryOnService()) {}

  generate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store || !req.shopper) {
        throw unauthorized('SESSION_REQUIRED', 'Store and shopper session are required.');
      }
      const body = generateTryOnSchema.parse(req.body);
      const result = await this.tryOnService.startGeneration({
        userId: req.shopper.id,
        storeId: req.store.id,
        productId: body.productId,
        uploadId: body.uploadId,
      });
      res.status(202).json(result);
    } catch (err) {
      next(err);
    }
  };

  history = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store || !req.shopper) {
        throw unauthorized('SESSION_REQUIRED', 'Store and shopper session are required.');
      }
      const result = await this.tryOnService.getHistory(req.shopper.id, req.store.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  };

  getJob = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store || !req.shopper) {
        throw unauthorized('SESSION_REQUIRED', 'Store and shopper session are required.');
      }
      const { jobId } = jobIdParamsSchema.parse(req.params);
      const result = await this.tryOnService.getJob(jobId, req.shopper.id, req.store.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  };

  deleteResult = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store || !req.shopper) {
        throw unauthorized('SESSION_REQUIRED', 'Store and shopper session are required.');
      }
      const { jobId } = jobIdParamsSchema.parse(req.params);
      await this.tryOnService.deleteResult(jobId, req.shopper.id, req.store.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  deletePhoto = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store || !req.shopper) {
        throw unauthorized('SESSION_REQUIRED', 'Store and shopper session are required.');
      }
      const { jobId } = jobIdParamsSchema.parse(req.params);
      await this.tryOnService.deletePhotoAndResult(jobId, req.shopper.id, req.store.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}
