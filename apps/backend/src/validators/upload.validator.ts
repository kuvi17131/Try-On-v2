import { UPLOAD_SECTIONS, isKidsSection } from '@tryon/shared-types';
import { z } from 'zod';

const booleanTrue = z.union([z.literal('true'), z.literal(true)]);

export const uploadBodySchema = z
  .object({
    consent: booleanTrue,
    section: z.enum(UPLOAD_SECTIONS, {
      errorMap: () => ({
        message: 'A valid shopping collection section (MENSWEAR, WOMENSWEAR, BOYS, GIRLS) is required.',
      }),
    }),
    guardianConfirmed: z
      .union([z.boolean(), z.literal('true'), z.literal('false')])
      .optional()
      .transform((v) => v === true || v === 'true'),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (isKidsSection(data.section) && !data.guardianConfirmed) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['guardianConfirmed'],
        message:
          'Parent or guardian confirmation (guardianConfirmed=true) is required for Boys or Girls uploads.',
      });
    }
  });

export const uploadIdParamsSchema = z.object({
  uploadId: z.string().uuid('Invalid upload ID'),
});
