import { Prisma, type Product, type TryOnJob } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';

export type TryOnJobWithProduct = TryOnJob & { product: Product };

export class TryOnRepository {
  async createWithActiveLock(params: {
    userId: string;
    storeId: string;
    productId: string;
    uploadId: string;
    provider: string;
  }): Promise<{ job: TryOnJob; duplicate: boolean }> {
    const prisma = getPrisma();
    const lockKey = `${params.userId}:${params.uploadId}:${params.productId}`;

    try {
      const job = await prisma.tryOnJob.create({
        data: {
          user_id: params.userId,
          store_id: params.storeId,
          product_id: params.productId,
          upload_id: params.uploadId,
          provider: params.provider,
          status: 'PENDING',
          active_lock_key: lockKey,
        },
      });
      return { job, duplicate: false };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const existing = await prisma.tryOnJob.findUnique({
          where: { active_lock_key: lockKey },
        });
        if (existing) {
          return { job: existing, duplicate: true };
        }
      }
      throw err;
    }
  }

  async markProcessing(jobId: string): Promise<void> {
    await getPrisma().tryOnJob.update({
      where: { id: jobId },
      data: { status: 'PROCESSING' },
    });
  }

  async markCompleted(jobId: string, resultStoragePath: string): Promise<void> {
    await getPrisma().tryOnJob.update({
      where: { id: jobId },
      data: {
        status: 'COMPLETED',
        active_lock_key: null,
        result_storage_path: resultStoragePath,
        completed_at: new Date(),
      },
    });
  }

  async markFailed(jobId: string, errorCode: string, errorMessage: string): Promise<void> {
    await getPrisma().tryOnJob.update({
      where: { id: jobId },
      data: {
        status: 'FAILED',
        active_lock_key: null,
        error_code: errorCode,
        error_message: errorMessage,
        completed_at: new Date(),
      },
    });
  }

  async findByIdAndOwner(
    jobId: string,
    userId: string,
    storeId: string,
  ): Promise<TryOnJobWithProduct | null> {
    return getPrisma().tryOnJob.findFirst({
      where: {
        id: jobId,
        user_id: userId,
        store_id: storeId,
      },
      include: { product: true },
    });
  }

  async listHistoryByOwner(
    userId: string,
    storeId: string,
    limit = 20,
  ): Promise<TryOnJobWithProduct[]> {
    return getPrisma().tryOnJob.findMany({
      where: {
        user_id: userId,
        store_id: storeId,
      },
      include: { product: true },
      orderBy: { created_at: 'desc' },
      take: limit,
    });
  }

  async listAllForAdmin(limit = 50): Promise<TryOnJobWithProduct[]> {
    return getPrisma().tryOnJob.findMany({
      include: { product: true },
      orderBy: { created_at: 'desc' },
      take: limit,
    });
  }

  async clearResultPath(jobId: string): Promise<void> {
    await getPrisma().tryOnJob.update({
      where: { id: jobId },
      data: { result_storage_path: null },
    });
  }

  async deleteJob(jobId: string): Promise<void> {
    await getPrisma().tryOnJob.delete({
      where: { id: jobId },
    });
  }

  async failStaleJobs(maxAgeMinutes = 10): Promise<number> {
    const cutoff = new Date(Date.now() - maxAgeMinutes * 60 * 1000);
    const result = await getPrisma().tryOnJob.updateMany({
      where: {
        status: { in: ['PENDING', 'PROCESSING'] },
        created_at: { lt: cutoff },
      },
      data: {
        status: 'FAILED',
        active_lock_key: null,
        error_code: 'JOB_INTERRUPTED',
        error_message: 'Generation was interrupted by a server restart. Please try again.',
        completed_at: new Date(),
      },
    });
    return result.count;
  }
}
