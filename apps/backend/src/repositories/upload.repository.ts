import type { Upload } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';

export interface CreateUploadInput {
  userId: string;
  storeId: string;
  storagePath: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  consentAt: Date;
  expiresAt: Date;
}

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

  async findExpired(now: Date, limit = 100): Promise<Upload[]> {
    return getPrisma().upload.findMany({
      where: {
        expires_at: { lte: now },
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
