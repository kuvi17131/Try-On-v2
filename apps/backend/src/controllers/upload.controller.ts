import type { NextFunction, Request, Response } from 'express';
import { isKidsSection, type UploadSection } from '@tryon/shared-types';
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
        const firstIssue = parsed.error.issues[0];
        const path = firstIssue?.path[0];
        if (path === 'consent') {
          throw badRequest(
            'CONSENT_REQUIRED',
            'Explicit consent (consent=true) is required to upload a photo.',
          );
        }
        if (path === 'guardianConfirmed') {
          throw badRequest(
            'GUARDIAN_CONFIRMATION_REQUIRED',
            firstIssue?.message ||
              'Parent or guardian confirmation is required for Boys or Girls uploads.',
          );
        }
        if (path === 'section') {
          throw badRequest(
            'SECTION_REQUIRED',
            firstIssue?.message || 'A valid shopping collection section is required.',
          );
        }
        throw badRequest('INVALID_UPLOAD_INPUT', firstIssue?.message || 'Invalid upload request.');
      }

      const result = await this.uploadService.uploadShopperPhoto({
        userId: req.shopper.id,
        storeId: req.store.id,
        buffer: req.file.buffer,
        originalFilename: req.file.originalname || 'photo.jpg',
        consent: true,
        section: parsed.data.section,
        guardianConfirmed: parsed.data.guardianConfirmed,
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
      const section = (upload.section as UploadSection | null) ?? null;

      res.json({
        uploadId: upload.id,
        mimeType: upload.mime_type,
        fileSize: upload.file_size,
        section,
        isKidsSection: isKidsSection(section),
        expiresAt: upload.expires_at.toISOString(),
        previewUrl,
      });
    } catch (err) {
      next(err);
    }
  };
}
