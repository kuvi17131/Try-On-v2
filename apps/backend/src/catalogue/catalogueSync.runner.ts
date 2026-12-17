import type { SyncRunDTO } from '@tryon/shared-types';
import { getEnv } from '../config/env.js';
import { getPrisma } from '../config/prisma.js';
import { IntegrationSyncService } from '../modules/integration/integration.service.js';
import { logger } from '../utils/logger.js';
import type { CatalogueSource } from './catalogueSource.interface.js';
import { MagentoRestCatalogueSource } from './magentoRest.adapter.js';

export async function runCatalogueSync(params: {
  storeId: string;
  source?: CatalogueSource;
  since?: string;
  dryRun?: boolean;
}): Promise<SyncRunDTO> {
  const source = params.source ?? new MagentoRestCatalogueSource();
  const prisma = getPrisma();
  const isSqlite = getEnv().DATABASE_URL.startsWith('file:');

  const run = await prisma.syncRun.create({
    data: {
      store_id: params.storeId,
      source: source.name,
      status: 'RUNNING',
    },
  });

  try {
    const items = await source.listProducts(params.since);

    if (params.dryRun) {
      const finished = await prisma.syncRun.update({
        where: { id: run.id },
        data: {
          status: 'COMPLETED',
          finished_at: new Date(),
          total_count: items.length,
          skipped_count: items.length,
          errors: (isSqlite ? '[]' : []) as never,
        },
      });
      return toSyncRunDTO(finished);
    }

    const syncService = new IntegrationSyncService();
    const batch = await syncService.batchUpsertProducts(params.storeId, items, 'magento');

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: Array<{ sku?: string; message: string }> = [];

    for (const res of batch.results) {
      if (res.ok) {
        if (res.action === 'created') createdCount += 1;
        else updatedCount += 1;
        if (res.imageSkipped) skippedCount += 1;
      } else {
        errors.push({ sku: res.sku, message: `${res.errorCode}: ${res.message}` });
      }
    }

    const finished = await prisma.syncRun.update({
      where: { id: run.id },
      data: {
        status: errors.length > 0 && batch.succeeded === 0 ? 'FAILED' : 'COMPLETED',
        finished_at: new Date(),
        total_count: batch.total,
        created_count: createdCount,
        updated_count: updatedCount,
        skipped_count: skippedCount,
        error_count: errors.length,
        errors: (isSqlite ? JSON.stringify(errors) : errors) as never,
      },
    });

    logger.info('Catalogue sync completed', {
      syncRunId: finished.id,
      source: source.name,
      total: batch.total,
      createdCount,
      updatedCount,
      errorCount: errors.length,
    });

    return toSyncRunDTO(finished);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown sync error';
    const errors = [{ message: msg }];
    const failed = await prisma.syncRun.update({
      where: { id: run.id },
      data: {
        status: 'FAILED',
        finished_at: new Date(),
        error_count: 1,
        errors: (isSqlite ? JSON.stringify(errors) : errors) as never,
      },
    });
    logger.error('Catalogue sync failed', { syncRunId: failed.id, error: msg });
    return toSyncRunDTO(failed);
  }
}

export function toSyncRunDTO(row: {
  id: string;
  store_id: string;
  source: string;
  status: string;
  started_at: Date;
  finished_at: Date | null;
  total_count: number;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  error_count: number;
  errors: unknown;
}): SyncRunDTO {
  let errors: Array<{ sku?: string; message: string }> = [];
  if (Array.isArray(row.errors)) {
    errors = row.errors as Array<{ sku?: string; message: string }>;
  } else if (typeof row.errors === 'string' && row.errors.trim()) {
    try {
      const parsed = JSON.parse(row.errors);
      if (Array.isArray(parsed)) errors = parsed;
    } catch {
      errors = [];
    }
  }
  return {
    id: row.id,
    storeId: row.store_id,
    source: row.source,
    status: row.status,
    startedAt: row.started_at.toISOString(),
    finishedAt: row.finished_at ? row.finished_at.toISOString() : null,
    totalCount: row.total_count,
    createdCount: row.created_count,
    updatedCount: row.updated_count,
    skippedCount: row.skipped_count,
    errorCount: row.error_count,
    errors,
  };
}
