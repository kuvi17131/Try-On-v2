import { Router } from 'express';
import multer from 'multer';
import { getEnv } from '../config/env.js';
import { UploadController } from '../controllers/upload.controller.js';
import type { UploadService } from '../services/upload.service.js';

export function createUploadRouter(uploadService?: UploadService): Router {
  const router = Router();
  const controller = new UploadController(uploadService);

  const uploadMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: getEnv().MAX_UPLOAD_SIZE_MB * 1024 * 1024,
      files: 1,
    },
  });

  // Only "photo" field is accepted; any other file field (e.g. "garment") is rejected by Multer
  router.post('/upload', uploadMiddleware.single('photo'), controller.upload);
  router.get('/upload/:uploadId', controller.getUpload);

  return router;
}
