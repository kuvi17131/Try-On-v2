import { PRODUCT_AUDIENCES, PRODUCT_TYPES } from '@tryon/shared-types';
import { z } from 'zod';
import { MAX_BATCH_SYNC_ITEMS } from '../../shared/constants.js';

const imageRefSchema = z
  .object({
    url: z.string().url('Image URL must be valid'),
  })
  .strict();

export const integrationProductInputSchema = z
  .object({
    sku: z.string().trim().min(1, 'SKU is required').max(64).optional(),
    name: z.string().trim().min(1, 'Product name is required').max(120),
    price: z.coerce.number().positive('Price must be positive'),
    currency: z.string().trim().min(3).max(8).default('USD'),
    category: z.string().trim().min(1, 'Category is required').max(64),
    description: z.string().trim().max(2000).nullable().optional(),
    audience: z
      .union([z.enum(PRODUCT_AUDIENCES), z.literal(''), z.null()])
      .optional()
      .transform((v) => (v ? v : null)),
    productType: z.enum(PRODUCT_TYPES).optional().default('GARMENT'),
    sizes: z.array(z.string().trim().min(1)).min(1).default(['S', 'M', 'L', 'XL']),
    active: z.boolean().default(true),
    tryOnEnabled: z.boolean().default(true),
    productPageUrl: z.string().url().nullable().optional(),
    tryOnImage: imageRefSchema.optional(),
    gallery: z.array(imageRefSchema).optional().default([]),
  })
  .strict();

export const integrationBatchSchema = z
  .object({
    items: z
      .array(integrationProductInputSchema.extend({ sku: z.string().trim().min(1).max(64) }))
      .min(1, 'At least one product item is required')
      .max(MAX_BATCH_SYNC_ITEMS, `Maximum ${MAX_BATCH_SYNC_ITEMS} items per batch`),
  })
  .strict();

export const integrationPatchActiveSchema = z
  .object({
    active: z.boolean(),
  })
  .strict();

export const skuParamSchema = z.object({
  sku: z.string().trim().min(1, 'SKU is required').max(64),
});

export type IntegrationProductInput = z.infer<typeof integrationProductInputSchema>;
