import type { NextFunction, Request, Response } from 'express';
import { UploadService } from '../services/upload.service.js';
import { getStorageService } from '../services/storage.service.js';
import { badRequest, unauthorized } from '../utils/errors.js';
import { uploadBodySchema, uploadIdParamsSchema } from '../validators/upload.validator.js';

export class UploadController {
  constructor(private readonly uploadService: UploadService = new UploadService()) {}

  upload = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store || !req.shopper) {
        throw unauthorized('SESSION_REQUIRED', 'Store and shopper session are required.');
      }

      if (!req.file) {
        throw badRequest('PHOTO_REQUIRED', 'Please upload your photo using the "photo" field.');
      }

      const parsed = uploadBodySchema.safeParse(req.body);
      if (!parsed.success) {
        throw badRequest(
          'CONSENT_REQUIRED',
          'Explicit consent (consent=true) is required to upload a photo.',
        );
      }

      const result = await this.uploadService.uploadShopperPhoto({
        userId: req.shopper.id,
        storeId: req.store.id,
        buffer: req.file.buffer,
        originalFilename: req.file.originalname || 'photo.jpg',
        consent: true,
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  };

  getUpload = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.store || !req.shopper) {
        throw unauthorized('SESSION_REQUIRED', 'Store and shopper session are required.');
      }
      const { uploadId } = uploadIdParamsSchema.parse(req.params);
      const upload = await this.uploadService.getUploadWithOwnership(
        uploadId,
        req.shopper.id,
        req.store.id,
      );
      const previewUrl = await getStorageService().createSignedUrl(upload.storage_path, 300);

      res.json({
        uploadId: upload.id,
        mimeType: upload.mime_type,
        fileSize: upload.file_size,
        expiresAt: upload.expires_at.toISOString(),
        previewUrl,
      });
    } catch (err) {
      next(err);
    }
  };
}
