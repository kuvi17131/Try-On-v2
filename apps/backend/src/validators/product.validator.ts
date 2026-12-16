import { z } from 'zod';

export const listProductsQuerySchema = z
  .object({
    category: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const productIdParamsSchema = z.object({
  id: z.string().uuid('Invalid product ID'),
});

export const sizeRecommendationBodySchema = z
  .object({
    unit: z.enum(['CM', 'IN']),
    height: z.number().finite(),
    chest: z.number().finite().optional(),
    waist: z.number().finite().optional(),
    hips: z.number().finite().optional(),
    fitPreference: z.enum(['SLIM', 'REGULAR', 'LOOSE']).default('REGULAR'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const isCm = data.unit === 'CM';
    const [hMin, hMax] = isCm ? [120, 220] : [47, 87];
    const [gMin, gMax] = isCm ? [40, 200] : [15, 79];
    const unitLabel = isCm ? 'cm' : 'in';

    if (data.height < hMin || data.height > hMax) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['height'],
        message: `Height must be between ${hMin} and ${hMax} ${unitLabel}.`,
      });
    }

    for (const field of ['chest', 'waist', 'hips'] as const) {
      const val = data[field];
      if (val !== undefined && (val < gMin || val > gMax)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: `${field.charAt(0).toUpperCase() + field.slice(1)} must be between ${gMin} and ${gMax} ${unitLabel}.`,
        });
      }
    }
  });
