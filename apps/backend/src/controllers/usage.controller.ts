import type { NextFunction, Request, Response } from 'express';
import { UsageService } from '../services/usage.service.js';

export class UsageController {
  constructor(private readonly usageService: UsageService = new UsageService()) {}

  getSummary = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const summary = await this.usageService.getUsageSummary();
      res.json(summary);
    } catch (err) {
      next(err);
    }
  };
}
