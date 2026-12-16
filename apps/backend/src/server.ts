import { validateEnv } from './config/env.js';
import { disconnectPrisma, getPrisma } from './config/prisma.js';
import { createApp } from './app.js';
import { TryOnService } from './services/tryon.service.js';
import { UploadService } from './services/upload.service.js';
import { logger } from './utils/logger.js';

async function main(): Promise<void> {
  let env;
  try {
    env = validateEnv(process.env);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  const prisma = getPrisma();
  const tryOnService = new TryOnService();
  const uploadService = new UploadService();

  // Startup sweep for stale PROCESSING/PENDING jobs left by previous server restarts
  try {
    const swept = await tryOnService.sweepStaleJobs();
    if (swept > 0) {
      logger.warn('Marked stale try-on jobs as FAILED on startup', { count: swept });
    }
  } catch (err) {
    logger.warn('Startup stale-job sweep skipped', {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // Periodic retention job for expired uploads (every 15 minutes)
  const retentionInterval = setInterval(() => {
    void uploadService.purgeExpiredUploads().catch((err) => {
      logger.warn('Retention purge error', {
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }, 15 * 60 * 1000);

  const app = createApp({
    allowedDomainsLoader: async () => {
      const stores = await prisma.store.findMany({ select: { website_domain: true } });
      return stores.map((s) => s.website_domain);
    },
    tryOnService,
    uploadService,
  });

  const server = app.listen(env.PORT, () => {
    logger.info('Backend server listening', {
      port: env.PORT,
      nodeEnv: env.NODE_ENV,
      photoroomMode: env.PHOTOROOM_MODE,
    });
  });

  const shutdown = async (signal: string) => {
    logger.info('Shutting down backend server', { signal });
    clearInterval(retentionInterval);
    server.close(async () => {
      await disconnectPrisma();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void main();
