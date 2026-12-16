import { z } from 'zod';

export const generateTryOnSchema = z
  .object({
    productId: z.string().uuid('Invalid productId'),
    uploadId: z.string().uuid('Invalid uploadId'),
  })
  .strict();

export const jobIdParamsSchema = z.object({
  jobId: z.string().uuid('Invalid jobId'),
});
