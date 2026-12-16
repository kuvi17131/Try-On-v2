import type { AdminUsageHistoryItem, UsageSummaryResponse } from '@tryon/shared-types';
import { getEnv } from '../config/env.js';
import { UsageRepository } from '../repositories/usage.repository.js';
import { tooManyRequests } from '../utils/errors.js';

export class UsageService {
  constructor(private readonly usageRepo: UsageRepository = new UsageRepository()) {}

  async reserveQuota(params: {
    storeId: string;
    jobId: string;
    productId: string;
    provider: string;
  }): Promise<string> {
    const env = getEnv();
    const reservation = await this.usageRepo.reserveQuotaAtomically({
      ...params,
      dailyLimit: env.SANDBOX_DAILY_LIMIT,
      monthlyLimit: env.SANDBOX_MONTHLY_LIMIT,
    });

    if (!reservation.reserved || !reservation.usageRecordId) {
      const scope = reservation.reason === 'DAILY' ? 'daily' : 'monthly';
      throw tooManyRequests(
        'QUOTA_EXHAUSTED',
        `Virtual try-on ${scope} sandbox quota has been reached. Please try again later.`,
      );
    }

    return reservation.usageRecordId;
  }

  async finalizeUsage(
    usageRecordId: string,
    status: 'SUCCESS' | 'FAILED',
    providerHttpStatus: number | null,
  ): Promise<void> {
    await this.usageRepo.finalizeUsageRecord(usageRecordId, status, providerHttpStatus);
  }

  async getUsageSummary(): Promise<UsageSummaryResponse> {
    const env = getEnv();
    const counts = await this.usageRepo.getGlobalSummary();
    return {
      total: counts.total,
      success: counts.success,
      failed: counts.failed,
      dailyUsed: counts.dailyUsed,
      dailyLimit: env.SANDBOX_DAILY_LIMIT,
      dailyRemaining: Math.max(0, env.SANDBOX_DAILY_LIMIT - counts.dailyUsed),
      monthlyUsed: counts.monthlyUsed,
      monthlyLimit: env.SANDBOX_MONTHLY_LIMIT,
      monthlyRemaining: Math.max(0, env.SANDBOX_MONTHLY_LIMIT - counts.monthlyUsed),
      mode: env.PHOTOROOM_MODE,
    };
  }

  async getRecentUsageHistory(limit = 50): Promise<AdminUsageHistoryItem[]> {
    const rows = await this.usageRepo.listRecent(limit);
    return rows.map((r) => ({
      id: r.id,
      jobId: r.job_id,
      productId: r.product_id,
      provider: r.provider,
      status: r.status,
      providerHttpStatus: r.provider_http_status,
      createdAt: r.created_at.toISOString(),
    }));
  }
}
