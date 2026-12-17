import { randomUUID } from 'node:crypto';
import type { Upload } from '@prisma/client';
import { isKidsSection, type UploadResponse, type UploadSection } from '@tryon/shared-types';
import { getEnv } from '../config/env.js';
import { UploadRepository } from '../repositories/upload.repository.js';
import { badRequest, notFound } from '../utils/errors.js';
import { validateAndNormalizeShopperPhoto } from '../utils/imageValidation.js';
import { logger } from '../utils/logger.js';
import { getStorageService, type StorageProvider } from './storage.service.js';

const DEFAULT_UPLOAD_TTL_HOURS = 24;

export class UploadService {
  constructor(
    private readonly uploadRepo: UploadRepository = new UploadRepository(),
    private readonly storageProvider: StorageProvider = getStorageService(),
  ) {}

  async uploadShopperPhoto(params: {
    userId: string;
    storeId: string;
    buffer: Buffer;
    originalFilename: string;
    consent: boolean;
    section: UploadSection;
    guardianConfirmed?: boolean;
  }): Promise<UploadResponse> {
    if (!params.consent) {
      throw badRequest(
        'CONSENT_REQUIRED',
        'Explicit consent is required before uploading your photo.',
      );
    }

    const kids = isKidsSection(params.section);
    if (kids && !params.guardianConfirmed) {
      throw badRequest(
        'GUARDIAN_CONFIRMATION_REQUIRED',
        'Parent or guardian confirmation is required for Boys or Girls uploads.',
      );
    }

    const processed = await validateAndNormalizeShopperPhoto(params.buffer);
    const uploadId = randomUUID();
    const storagePath = `uploads/${params.storeId}/${params.userId}/${uploadId}.${processed.extension}`;

    await this.storageProvider.uploadPrivateObject(
      storagePath,
      processed.buffer,
      processed.mimeType,
    );

    const now = new Date();
    const retentionHours = kids ? getEnv().KIDS_UPLOAD_RETENTION_HOURS : DEFAULT_UPLOAD_TTL_HOURS;
    const expiresAt = new Date(now.getTime() + retentionHours * 60 * 60 * 1000);

    const upload = await this.uploadRepo.create({
      userId: params.userId,
      storeId: params.storeId,
      storagePath,
      originalFilename: params.originalFilename.slice(0, 120),
      mimeType: processed.mimeType,
      fileSize: processed.buffer.length,
      section: params.section,
      guardianConfirmedAt: kids ? now : null,
      consentAt: now,
      expiresAt,
    });

    return {
      uploadId: upload.id,
      mimeType: upload.mime_type,
      fileSize: upload.file_size,
      section: params.section,
      isKidsSection: kids,
      expiresAt: upload.expires_at.toISOString(),
    };
  }

  async getUploadWithOwnership(
    uploadId: string,
    userId: string,
    storeId: string,
  ): Promise<Upload> {
    const upload = await this.uploadRepo.findByIdAndOwner(uploadId, userId, storeId);
    if (!upload) {
      throw notFound('UPLOAD_NOT_FOUND', 'Uploaded photo not found.');
    }
    if (upload.expires_at.getTime() <= Date.now()) {
      throw badRequest('UPLOAD_EXPIRED', 'Uploaded photo has expired. Please upload a new photo.');
    }
    return upload;
  }

  async deleteUpload(upload: Upload): Promise<void> {
    await this.storageProvider.deletePrivateObject(upload.storage_path);
    await this.uploadRepo.deleteById(upload.id);
  }

  async purgeExpiredUploads(): Promise<number> {
    const expired = await this.uploadRepo.findExpired(new Date(), 100);
    let deleted = 0;
    for (const item of expired) {
      try {
        for (const job of item.tryon_jobs ?? []) {
          if (job.result_storage_path) {
            await this.storageProvider.deletePrivateObject(job.result_storage_path);
          }
        }
        await this.storageProvider.deletePrivateObject(item.storage_path);
        await this.uploadRepo.deleteById(item.id);
        deleted += 1;
      } catch (err) {
        logger.warn('Failed to purge expired upload', {
          uploadId: item.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return deleted;
  }
}
