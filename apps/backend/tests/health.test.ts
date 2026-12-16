import request from 'supertest';
import { describe, expect, it, beforeAll } from 'vitest';
import { setEnvForTesting } from '../src/config/env.js';
import { createApp } from '../src/app.js';

describe('Health endpoint', () => {
  beforeAll(() => {
    setEnvForTesting({
      NODE_ENV: 'test',
      PORT: 5000,
      FRONTEND_URL: 'http://localhost:5173',
      API_BASE_URL: 'http://localhost:5000',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      DIRECT_URL: 'postgresql://user:pass@localhost:5432/db',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
      SUPABASE_STORAGE_BUCKET: 'tryon-images',
      PHOTOROOM_API_KEY: 'sandbox_test_key_123',
      PHOTOROOM_API_URL: 'https://image-api.photoroom.com/v2/edit',
      PHOTOROOM_MODE: 'sandbox',
      MAX_UPLOAD_SIZE_MB: 10,
      SANDBOX_DAILY_LIMIT: 100,
      SANDBOX_MONTHLY_LIMIT: 1000,
      SESSION_SECRET: '0123456789abcdef0123456789abcdef',
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD_HASH: '$2b$10$abcdefghijklmnopqrstuv',
    });
  });

  it('returns 200 ok with sandbox mode', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.mode).toBe('sandbox');
    expect(res.headers['x-request-id']).toBeDefined();
  });
});
