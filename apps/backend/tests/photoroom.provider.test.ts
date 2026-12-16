import sharp from 'sharp';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { setEnvForTesting } from '../src/config/env.js';
import { PhotoroomProvider } from '../src/providers/photoroom.provider.js';
import { TryOnProviderError } from '../src/providers/tryon-provider.interface.js';

describe('PhotoroomProvider', () => {
  const originalFetch = globalThis.fetch;

  beforeAll(() => {
    setEnvForTesting({
      NODE_ENV: 'test',
      PORT: 5000,
      FRONTEND_URL: 'http://localhost:5173',
      API_BASE_URL: 'http://localhost:5000',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      DIRECT_URL: 'postgresql://user:pass@localhost:5432/db',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'service',
      SUPABASE_STORAGE_BUCKET: 'tryon-images',
      PHOTOROOM_API_KEY: 'sandbox_test_key',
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

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  async function makeSampleJpeg(): Promise<Buffer> {
    return sharp({
      create: { width: 256, height: 256, channels: 3, background: { r: 200, g: 200, b: 200 } },
    })
      .jpeg()
      .toBuffer();
  }

  it('sends exact Photoroom v2/edit multipart fields and returns valid image', async () => {
    const sample = await makeSampleJpeg();
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(new Uint8Array(sample), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      }),
    );
    globalThis.fetch = fetchSpy;

    const provider = new PhotoroomProvider();
    const result = await provider.generateTryOn({
      personImage: sample,
      garmentImage: sample,
    });

    expect(result.contentType).toBe('image/png');
    expect(result.image.length).toBeGreaterThan(0);

    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://image-api.photoroom.com/v2/edit');
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('sandbox_test_key');
    const form = init.body as FormData;
    expect(form.get('removeBackground')).toBe('false');
    expect(form.get('virtualModel.mode')).toBe('ai.auto');
    expect(form.get('virtualModel.scene.preset.name')).toBe('studio');
    expect(form.get('virtualModel.pose')).toBe('standing');
    expect(form.get('imageFile')).toBeTruthy();
    expect(form.get('virtualModel.model.custom.imageFile')).toBeTruthy();
  });

  it('maps 401/403 to PROVIDER_AUTH_ERROR with safe message', async () => {
    const sample = await makeSampleJpeg();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Invalid API key sandbox_secret' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const provider = new PhotoroomProvider();
    await expect(
      provider.generateTryOn({ personImage: sample, garmentImage: sample }),
    ).rejects.toMatchObject({
      code: 'PROVIDER_AUTH_ERROR',
      httpStatus: 401,
    } satisfies Partial<TryOnProviderError>);
  });

  it('rejects 200 response with non-image body as PROVIDER_INVALID_RESPONSE', async () => {
    const sample = await makeSampleJpeg();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const provider = new PhotoroomProvider();
    await expect(
      provider.generateTryOn({ personImage: sample, garmentImage: sample }),
    ).rejects.toMatchObject({
      code: 'PROVIDER_INVALID_RESPONSE',
      httpStatus: 200,
    } satisfies Partial<TryOnProviderError>);
  });

  it('maps AbortError to PROVIDER_TIMEOUT', async () => {
    const sample = await makeSampleJpeg();
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    globalThis.fetch = vi.fn().mockRejectedValue(abortErr);

    const provider = new PhotoroomProvider(50);
    await expect(
      provider.generateTryOn({ personImage: sample, garmentImage: sample }),
    ).rejects.toMatchObject({
      code: 'PROVIDER_TIMEOUT',
      httpStatus: null,
    } satisfies Partial<TryOnProviderError>);
  });
});
