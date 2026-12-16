import { z } from 'zod';

export const uploadBodySchema = z
  .object({
    consent: z.union([z.literal('true'), z.literal(true)]),
  })
  .strict();

export const uploadIdParamsSchema = z.object({
  uploadId: z.string().uuid('Invalid upload ID'),
});
