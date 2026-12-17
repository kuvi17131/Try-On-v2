import { randomUUID } from 'node:crypto';
import {
  PRODUCT_AUDIENCE_LABELS,
  isCompatible,
  type ProductAudience,
  type TryOnGenerateResponse,
  type TryOnHistoryResponse,
  type TryOnJobResponse,
  type TryOnJobStatus,
  type UploadSection,
} from '@tryon/shared-types';
import { getEnv } from '../config/env.js';
import { getTryOnProvider } from '../providers/photoroom.provider.js';
import {
  type TryOnProvider,
  TryOnProviderError,
} from '../providers/tryon-provider.interface.js';
import { TryOnRepository, type TryOnJobWithProduct } from '../repositories/tryon.repository.js';
import { AppError, notFound, unprocessableEntity } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { ProductService } from './product.service.js';
import { getStorageService, type StorageProvider } from './storage.service.js';
import { UploadService } from './upload.service.js';
import { UsageService } from './usage.service.js';

export class TryOnService {
  constructor(
    private readonly tryOnRepo: TryOnRepository = new TryOnRepository(),
    private readonly productService: ProductService = new ProductService(),
    private readonly uploadService: UploadService = new UploadService(),
    private readonly usageService: UsageService = new UsageService(),
    private readonly storageProvider: StorageProvider = getStorageService(),
    private readonly provider: TryOnProvider = getTryOnProvider(),
  ) {}

  async startGeneration(params: {
    userId: string;
    storeId: string;
    productId: string;
    uploadId: string;
  }): Promise<TryOnGenerateResponse> {
    // 1. Verify upload ownership & expiry
    const upload = await this.uploadService.getUploadWithOwnership(
      params.uploadId,
      params.userId,
      params.storeId,
    );

    // 2. Verify product ownership, is_active, try_on_enabled, and official garment image
    const { product, garmentImage } = await this.productService.getVerifiedGarment(
      params.storeId,
      params.productId,
    );

    // 2b. Verify product audience & upload section compatibility
    const productAudience = (product.audience as ProductAudience | null) ?? null;
    if (!productAudience) {
      throw unprocessableEntity(
        'PRODUCT_AUDIENCE_NOT_SET',
        "Try-on isn't available for this item yet because its audience has not been set.",
      );
    }

    const uploadSection = (upload.section as UploadSection | null) ?? null;
    if (!isCompatible(uploadSection, productAudience)) {
      const audienceLabel = PRODUCT_AUDIENCE_LABELS[productAudience] ?? productAudience;
      throw unprocessableEntity(
        'AUDIENCE_MISMATCH',
        `This item is designed for ${audienceLabel}. Choose a matching collection to try it on.`,
      );
    }

    // 3. Enforce duplicate protection (one active PENDING/PROCESSING job per user+upload+product)
    const { job, duplicate } = await this.tryOnRepo.createWithActiveLock({
      userId: params.userId,
      storeId: params.storeId,
      productId: product.id,
      uploadId: upload.id,
      provider: this.provider.name,
    });

    if (duplicate) {
      return {
        jobId: job.id,
        status: job.status as TryOnJobStatus,
        productId: job.product_id,
        uploadId: job.upload_id,
        duplicate: true,
      };
    }

    // 4. Atomically reserve global sandbox quota BEFORE launching async processing
    let usageRecordId: string;
    try {
      usageRecordId = await this.usageService.reserveQuota({
        storeId: params.storeId,
        jobId: job.id,
        productId: product.id,
        provider: this.provider.name,
      });
    } catch (err) {
      const code = err instanceof AppError ? err.code : 'QUOTA_EXHAUSTED';
      const message =
        err instanceof AppError
          ? err.message
          : 'Virtual try-on quota has been reached. Please try again later.';
      await this.tryOnRepo.markFailed(job.id, code, message);
      throw err;
    }

    // 5. Process asynchronously in-process (no automatic quota-spending retries)
    const env = getEnv();
    const fitPrompt = env.TRYON_SEND_FIT_HINT
      ? `Dress the person in ${product.product_name} (available sizes: ${Array.isArray(product.sizes) ? product.sizes.join(', ') : String(product.sizes)}). Preserve the person's identity, pose, and proportions.`
      : undefined;

    setImmediate(() => {
      void this.processJob({
        jobId: job.id,
        storeId: params.storeId,
        userId: params.userId,
        uploadStoragePath: upload.storage_path,
        garmentImage,
        usageRecordId,
        fitPrompt,
      });
    });

    return {
      jobId: job.id,
      status: job.status as TryOnJobStatus,
      productId: job.product_id,
      uploadId: job.upload_id,
    };
  }

  private async processJob(params: {
    jobId: string;
    storeId: string;
    userId: string;
    uploadStoragePath: string;
    garmentImage: Buffer;
    usageRecordId: string;
    fitPrompt?: string;
  }): Promise<void> {
    try {
      await this.tryOnRepo.markProcessing(params.jobId);

      const personImage = await this.storageProvider.downloadPrivateObject(
        params.uploadStoragePath,
      );

      const result = await this.provider.generateTryOn({
        personImage,
        garmentImage: params.garmentImage,
        fitPrompt: params.fitPrompt,
      });

      const ext = result.contentType.includes('png') ? 'png' : 'jpg';
      const resultPath = `results/${params.storeId}/${params.userId}/${params.jobId}-${randomUUID()}.${ext}`;

      await this.storageProvider.uploadPrivateObject(resultPath, result.image, result.contentType);
      await this.tryOnRepo.markCompleted(params.jobId, resultPath);
      await this.usageService.finalizeUsage(params.usageRecordId, 'SUCCESS', 200);
    } catch (err) {
      let errorCode = 'TRYON_FAILED';
      let safeMessage = 'Virtual try-on generation failed. Please try again.';
      let httpStatus: number | null = null;

      if (err instanceof TryOnProviderError) {
        errorCode = err.code;
        safeMessage = err.safeMessage;
        httpStatus = err.httpStatus;
      } else if (err instanceof AppError) {
        errorCode = err.code;
        safeMessage = err.message;
      }

      logger.error('Try-on job failed', {
        jobId: params.jobId,
        errorCode,
        httpStatus,
      });

      await this.tryOnRepo.markFailed(params.jobId, errorCode, safeMessage);
      await this.usageService.finalizeUsage(params.usageRecordId, 'FAILED', httpStatus);
    }
  }

  private async toJobResponse(job: TryOnJobWithProduct): Promise<TryOnJobResponse> {
    const env = getEnv();
    let resultUrl: string | undefined;
    if (job.status === 'COMPLETED' && job.result_storage_path) {
      resultUrl = await this.storageProvider.createSignedUrl(job.result_storage_path, 300);
    }

    let productImageUrl = '';
    if (job.product.official_image_key) {
      productImageUrl = await this.storageProvider.createSignedUrl(
        job.product.official_image_key,
        900,
      );
    } else if (job.product.official_image_url) {
      productImageUrl = job.product.official_image_url;
    }

    return {
      jobId: job.id,
      status: job.status as TryOnJobStatus,
      productId: job.product_id,
      productName: job.product.product_name,
      productImageUrl,
      uploadId: job.upload_id,
      sandbox: env.PHOTOROOM_MODE === 'sandbox',
      resultUrl,
      errorCode: job.error_code ?? undefined,
      errorMessage: job.error_message ?? undefined,
      createdAt: job.created_at.toISOString(),
      completedAt: job.completed_at?.toISOString(),
    };
  }

  async getJob(jobId: string, userId: string, storeId: string): Promise<TryOnJobResponse> {
    const job = await this.tryOnRepo.findByIdAndOwner(jobId, userId, storeId);
    if (!job) {
      throw notFound('JOB_NOT_FOUND', 'Try-on job not found.');
    }
    return this.toJobResponse(job);
  }

  async getHistory(userId: string, storeId: string): Promise<TryOnHistoryResponse> {
    const jobs = await this.tryOnRepo.listHistoryByOwner(userId, storeId, 20);
    const items = await Promise.all(jobs.map((j) => this.toJobResponse(j)));
    return { jobs: items };
  }

  async deleteResult(jobId: string, userId: string, storeId: string): Promise<void> {
    const job = await this.tryOnRepo.findByIdAndOwner(jobId, userId, storeId);
    if (!job) {
      throw notFound('JOB_NOT_FOUND', 'Try-on job not found.');
    }
    if (job.result_storage_path) {
      await this.storageProvider.deletePrivateObject(job.result_storage_path);
    }
    await this.tryOnRepo.deleteJob(job.id);
  }

  async deletePhotoAndResult(jobId: string, userId: string, storeId: string): Promise<void> {
    const job = await this.tryOnRepo.findByIdAndOwner(jobId, userId, storeId);
    if (!job) {
      throw notFound('JOB_NOT_FOUND', 'Try-on job not found.');
    }
    if (job.result_storage_path) {
      await this.storageProvider.deletePrivateObject(job.result_storage_path);
    }
    const upload = await this.uploadService
      .getUploadWithOwnership(job.upload_id, userId, storeId)
      .catch(() => null);
    await this.tryOnRepo.deleteJob(job.id);
    if (upload) {
      await this.uploadService.deleteUpload(upload);
    }
  }

  async sweepStaleJobs(): Promise<number> {
    return this.tryOnRepo.failStaleJobs(10);
  }
}
