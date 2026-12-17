import { PRODUCT_AUDIENCES, PRODUCT_TYPES } from '@tryon/shared-types';
import { z } from 'zod';

export const adminLoginSchema = z
  .object({
    email: z.string().email('Valid email is required'),
    password: z.string().min(1, 'Password is required'),
  })
  .strict();

export const adminCreateProductSchema = z
  .object({
    storeId: z.string().uuid(),
    sku: z.string().trim().min(1).max(64),
    productName: z.string().trim().min(1).max(120),
    description: z.string().trim().max(1000).optional(),
    price: z.coerce.number().positive(),
    category: z.string().trim().min(1).max(64),
    sizes: z
      .union([z.array(z.string().trim().min(1)), z.string()])
      .optional()
      .transform((val) => {
        if (!val) return ['S', 'M', 'L', 'XL'];
        if (Array.isArray(val)) return val;
        return val
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }),
    isActive: z
      .union([z.boolean(), z.literal('true'), z.literal('false')])
      .optional()
      .transform((v) => (v === undefined ? true : v === true || v === 'true')),
    tryOnEnabled: z
      .union([z.boolean(), z.literal('true'), z.literal('false')])
      .optional()
      .transform((v) => (v === undefined ? true : v === true || v === 'true')),
    audience: z.enum(PRODUCT_AUDIENCES, {
      errorMap: () => ({
        message: 'Audience is required (MEN, WOMEN, UNISEX_ADULT, BOYS, GIRLS, UNISEX_KIDS).',
      }),
    }),
    productType: z.enum(PRODUCT_TYPES).optional().default('GARMENT'),
    photoAcknowledged: z
      .union([z.boolean(), z.literal('true'), z.literal('false')])
      .optional()
      .transform((v) => v === true || v === 'true'),
    sizeChartId: z
      .union([z.string().uuid(), z.literal(''), z.null()])
      .optional()
      .transform((v) => (v ? v : null)),
  })
  .strict();

export const adminUpdateProductSchema = z
  .object({
    productName: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    price: z.coerce.number().positive().optional(),
    category: z.string().trim().min(1).max(64).optional(),
    sizes: z
      .union([z.array(z.string().trim().min(1)), z.string()])
      .optional()
      .transform((val) => {
        if (!val) return undefined;
        if (Array.isArray(val)) return val;
        return val
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }),
    isActive: z
      .union([z.boolean(), z.literal('true'), z.literal('false')])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === true || v === 'true')),
    tryOnEnabled: z
      .union([z.boolean(), z.literal('true'), z.literal('false')])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === true || v === 'true')),
    audience: z
      .union([z.enum(PRODUCT_AUDIENCES), z.literal(''), z.null()])
      .optional()
      .transform((v) => (v === undefined ? undefined : v ? v : null)),
    productType: z.enum(PRODUCT_TYPES).optional(),
    photoAcknowledged: z
      .union([z.boolean(), z.literal('true'), z.literal('false')])
      .optional()
      .transform((v) => v === true || v === 'true'),
    sizeChartId: z
      .union([z.string().uuid(), z.literal(''), z.null()])
      .optional()
      .transform((v) => (v === undefined ? undefined : v ? v : null)),
  })
  .strict();

const nullableMeasurement = z.union([z.number().nonnegative(), z.null()]).optional().transform((v) => v ?? null);

export const sizeChartRowSchema = z
  .object({
    sizeLabel: z.string().trim().min(1, 'Size label is required').max(24),
    heightMin: nullableMeasurement,
    heightMax: nullableMeasurement,
    chestMin: nullableMeasurement,
    chestMax: nullableMeasurement,
    waistMin: nullableMeasurement,
    waistMax: nullableMeasurement,
    hipMin: nullableMeasurement,
    hipMax: nullableMeasurement,
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict()
  .superRefine((row, ctx) => {
    const pairs: Array<[string, number | null, number | null]> = [
      ['height', row.heightMin, row.heightMax],
      ['chest', row.chestMin, row.chestMax],
      ['waist', row.waistMin, row.waistMax],
      ['hip', row.hipMin, row.hipMax],
    ];
    for (const [label, minVal, maxVal] of pairs) {
      if (minVal !== null && maxVal !== null && minVal > maxVal) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [`${label}Min`],
          message: `${row.sizeLabel}: ${label} min (${minVal}) must be <= max (${maxVal}).`,
        });
      }
    }
  });

export const adminSizeChartSchema = z
  .object({
    storeId: z.string().uuid(),
    name: z.string().trim().min(1, 'Chart name is required').max(120),
    unit: z.enum(['CM', 'IN']),
    rows: z.array(sizeChartRowSchema).min(1, 'At least one size row is required'),
  })
  .strict()
  .superRefine((chart, ctx) => {
    const seen = new Set<string>();
    for (const row of chart.rows) {
      const norm = row.sizeLabel.toUpperCase();
      if (seen.has(norm)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['rows'],
          message: `Duplicate size label "${row.sizeLabel}" in chart.`,
        });
      }
      seen.add(norm);
    }
  });

export const adminBulkSetAudienceSchema = z
  .object({
    productIds: z.array(z.string().uuid('Invalid product ID')).min(1, 'Select at least one product'),
    audience: z.enum(PRODUCT_AUDIENCES, {
      errorMap: () => ({
        message: 'Valid audience is required (MEN, WOMEN, UNISEX_ADULT, BOYS, GIRLS, UNISEX_KIDS).',
      }),
    }),
  })
  .strict();

export const adminCsvImportSchema = z
  .object({
    storeId: z.string().uuid('Valid storeId is required'),
    csv: z.string().min(1, 'CSV content is required'),
  })
  .strict();

export const adminUpdateAllowedOriginsSchema = z
  .object({
    origins: z.array(z.string().trim().min(1)).max(20),
  })
  .strict();
