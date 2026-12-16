import type { UsageRecord } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';

const QUOTA_SPENDING_STATUSES = ['RESERVED', 'SUCCESS', 'FAILED'];

export class UsageRepository {
  async reserveQuotaAtomically(params: {
    storeId: string;
    jobId: string;
    productId: string;
    provider: string;
    dailyLimit: number;
    monthlyLimit: number;
  }): Promise<{ reserved: boolean; usageRecordId?: string; reason?: 'DAILY' | 'MONTHLY' }> {
    const prisma = getPrisma();
    const now = new Date();
    const utcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const utcMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    return prisma.$transaction(async (tx) => {
      // Global advisory lock for Postgres sandbox account quota serialization
      if (!process.env.DATABASE_URL?.startsWith('file:')) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(948271)`;
      }

      const [dailyUsed, monthlyUsed] = await Promise.all([
        tx.usageRecord.count({
          where: {
            created_at: { gte: utcDayStart },
            status: { in: QUOTA_SPENDING_STATUSES },
          },
        }),
        tx.usageRecord.count({
          where: {
            created_at: { gte: utcMonthStart },
            status: { in: QUOTA_SPENDING_STATUSES },
          },
        }),
      ]);

      if (dailyUsed >= params.dailyLimit) {
        return { reserved: false, reason: 'DAILY' as const };
      }
      if (monthlyUsed >= params.monthlyLimit) {
        return { reserved: false, reason: 'MONTHLY' as const };
      }

      const record = await tx.usageRecord.create({
        data: {
          store_id: params.storeId,
          job_id: params.jobId,
          product_id: params.productId,
          provider: params.provider,
          status: 'RESERVED',
        },
      });

      return { reserved: true, usageRecordId: record.id };
    });
  }

  async finalizeUsageRecord(
    id: string,
    status: 'SUCCESS' | 'FAILED',
    providerHttpStatus: number | null,
  ): Promise<void> {
    await getPrisma().usageRecord.update({
      where: { id },
      data: {
        status,
        provider_http_status: providerHttpStatus,
      },
    });
  }

  async getGlobalSummary(): Promise<{
    total: number;
    success: number;
    failed: number;
    dailyUsed: number;
    monthlyUsed: number;
  }> {
    const prisma = getPrisma();
    const now = new Date();
    const utcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const utcMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const [total, success, failed, dailyUsed, monthlyUsed] = await Promise.all([
      prisma.usageRecord.count({ where: { status: { in: QUOTA_SPENDING_STATUSES } } }),
      prisma.usageRecord.count({ where: { status: 'SUCCESS' } }),
      prisma.usageRecord.count({ where: { status: 'FAILED' } }),
      prisma.usageRecord.count({
        where: { created_at: { gte: utcDayStart }, status: { in: QUOTA_SPENDING_STATUSES } },
      }),
      prisma.usageRecord.count({
        where: { created_at: { gte: utcMonthStart }, status: { in: QUOTA_SPENDING_STATUSES } },
      }),
    ]);

    return { total, success, failed, dailyUsed, monthlyUsed };
  }

  async listRecent(limit = 50): Promise<UsageRecord[]> {
    return getPrisma().usageRecord.findMany({
      orderBy: { created_at: 'desc' },
      take: limit,
    });
  }
}
