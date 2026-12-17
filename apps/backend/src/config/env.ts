import { config as loadDotenv } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const rootEnvPath = resolve(process.cwd(), '.env');
const monorepoEnvPath = resolve(process.cwd(), '../../.env');
if (existsSync(rootEnvPath)) {
  loadDotenv({ path: rootEnvPath });
} else if (existsSync(monorepoEnvPath)) {
  loadDotenv({ path: monorepoEnvPath });
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    FRONTEND_URL: z.string().url('FRONTEND_URL must be a valid URL'),
    API_BASE_URL: z.string().url('API_BASE_URL must be a valid URL'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    LOCAL_STORAGE_DIR: z.string().min(1).default('./local-storage'),
    PHOTOROOM_API_KEY: z.string().min(1, 'PHOTOROOM_API_KEY is required'),
    PHOTOROOM_API_URL: z
      .string()
      .url('PHOTOROOM_API_URL must be a valid URL')
      .default('https://image-api.photoroom.com/v2/edit'),
    PHOTOROOM_MODE: z.enum(['sandbox', 'production']).default('sandbox'),
    MAX_UPLOAD_SIZE_MB: z.coerce.number().int().min(1).max(25).default(10),
    SANDBOX_DAILY_LIMIT: z.coerce.number().int().min(1).default(100),
    SANDBOX_MONTHLY_LIMIT: z.coerce.number().int().min(1).default(1000),
    KIDS_UPLOAD_RETENTION_HOURS: z.coerce.number().positive().default(2),
    GARMENT_MIN_SHORT_SIDE: z.coerce.number().int().min(100).default(400),
    GARMENT_RECOMMENDED_SHORT_SIDE: z.coerce.number().int().min(200).default(600),
    TRYON_SEND_FIT_HINT: z
      .union([z.boolean(), z.literal('true'), z.literal('false')])
      .optional()
      .default(false)
      .transform((v) => v === true || v === 'true'),
    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
    ADMIN_EMAIL: z.string().email('ADMIN_EMAIL must be a valid email'),
    ADMIN_PASSWORD_HASH: z.string().min(20, 'ADMIN_PASSWORD_HASH must be a valid password hash'),
    // Integration & Magento REST pull adapter (optional)
    INTEGRATION_IMAGE_HOSTS: z.string().optional().default(''),
    MAGENTO_BASE_URL: z.string().optional().default(''),
    MAGENTO_INTEGRATION_TOKEN: z.string().optional().default(''),
    MAGENTO_MEDIA_BASE_URL: z.string().optional().default(''),
    MAGENTO_STORE_CODE: z.string().optional().default('default'),
    MAGENTO_ATTR_TRYON_ENABLED: z.string().optional().default('tryon_enabled'),
    MAGENTO_ATTR_TRYON_AUDIENCE: z.string().optional().default('tryon_audience'),
    MAGENTO_ATTR_TRYON_IMAGE: z.string().optional().default('tryon_image'),
    CATALOGUE_SYNC_CRON: z.string().optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.PHOTOROOM_MODE === 'sandbox' && !data.PHOTOROOM_API_KEY.startsWith('sandbox_')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PHOTOROOM_API_KEY'],
        message: 'When PHOTOROOM_MODE=sandbox, PHOTOROOM_API_KEY must start with "sandbox_"',
      });
    }
    if (data.PHOTOROOM_MODE === 'production' && data.PHOTOROOM_API_KEY.startsWith('sandbox_')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PHOTOROOM_API_KEY'],
        message: 'When PHOTOROOM_MODE=production, PHOTOROOM_API_KEY must NOT start with "sandbox_"',
      });
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

let cachedEnv: EnvConfig | null = null;

export function validateEnv(raw: NodeJS.ProcessEnv = process.env): EnvConfig {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getEnv(): EnvConfig {
  if (!cachedEnv) {
    return validateEnv(process.env);
  }
  return cachedEnv;
}

export function setEnvForTesting(env: Partial<EnvConfig>): void {
  cachedEnv = {
    NODE_ENV: 'test',
    PORT: 5000,
    FRONTEND_URL: 'http://localhost:5173',
    API_BASE_URL: 'http://localhost:5000',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    LOCAL_STORAGE_DIR: './local-storage',
    PHOTOROOM_API_KEY: 'sandbox_test_key',
    PHOTOROOM_API_URL: 'https://image-api.photoroom.com/v2/edit',
    PHOTOROOM_MODE: 'sandbox',
    MAX_UPLOAD_SIZE_MB: 10,
    SANDBOX_DAILY_LIMIT: 100,
    SANDBOX_MONTHLY_LIMIT: 1000,
    KIDS_UPLOAD_RETENTION_HOURS: 2,
    GARMENT_MIN_SHORT_SIDE: 400,
    GARMENT_RECOMMENDED_SHORT_SIDE: 600,
    TRYON_SEND_FIT_HINT: false,
    SESSION_SECRET: '0123456789abcdef0123456789abcdef',
    ADMIN_EMAIL: 'admin@example.com',
    ADMIN_PASSWORD_HASH: '$2b$10$abcdefghijklmnopqrstuv',
    INTEGRATION_IMAGE_HOSTS: '',
    MAGENTO_BASE_URL: '',
    MAGENTO_INTEGRATION_TOKEN: '',
    MAGENTO_MEDIA_BASE_URL: '',
    MAGENTO_STORE_CODE: 'default',
    MAGENTO_ATTR_TRYON_ENABLED: 'tryon_enabled',
    MAGENTO_ATTR_TRYON_AUDIENCE: 'tryon_audience',
    MAGENTO_ATTR_TRYON_IMAGE: 'tryon_image',
    CATALOGUE_SYNC_CRON: '',
    ...env,
  };
}
