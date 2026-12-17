import type { TryOnJob, Upload } from '@prisma/client';
import type { UploadSection } from '@tryon/shared-types';
import { getPrisma } from '../config/prisma.js';

export interface CreateUploadInput {
  userId: string;
  storeId: string;
  storagePath: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  section: UploadSection;
  guardianConfirmedAt: Date | null;
  consentAt: Date;
  expiresAt: Date;
}

export type ExpiredUploadWithJobs = Upload & {
  tryon_jobs: Pick<TryOnJob, 'id' | 'result_storage_path'>[];
};

export class UploadRepository {
  async create(input: CreateUploadInput): Promise<Upload> {
    return getPrisma().upload.create({
      data: {
        user_id: input.userId,
        store_id: input.storeId,
        storage_path: input.storagePath,
        original_filename: input.originalFilename,
        mime_type: input.mimeType,
        file_size: input.fileSize,
        section: input.section,
        guardian_confirmed_at: input.guardianConfirmedAt,
        consent_at: input.consentAt,
        expires_at: input.expiresAt,
      },
    });
  }

  async findByIdAndOwner(uploadId: string, userId: string, storeId: string): Promise<Upload | null> {
    return getPrisma().upload.findFirst({
      where: {
        id: uploadId,
        user_id: userId,
        store_id: storeId,
      },
    });
  }

  async findExpired(now: Date, limit = 100): Promise<ExpiredUploadWithJobs[]> {
    return getPrisma().upload.findMany({
      where: {
        expires_at: { lte: now },
      },
      include: {
        tryon_jobs: {
          select: {
            id: true,
            result_storage_path: true,
          },
        },
      },
      take: limit,
    });
  }

  async deleteById(uploadId: string): Promise<void> {
    await getPrisma().upload.delete({
      where: { id: uploadId },
    });
  }
}
