import { config as loadDotenv } from 'dotenv';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

loadDotenv({ path: resolve(process.cwd(), '../../.env') });

const RUN_REAL = process.env.RUN_REAL_PHOTOROOM === '1';

describe.skipIf(!RUN_REAL)('Real Photoroom Sandbox Integration', () => {
  it('uploads, generates, polls, and downloads a valid try-on image', async () => {
    const apiBase = process.env.API_BASE_URL || 'http://localhost:5000';
    const storeKey = process.env.DEMO_STORE_KEY;
    const personPath = resolve(process.cwd(), '../../scripts/fixtures/person.jpg');
    const outputDir = resolve(process.cwd(), 'tests/output');

    if (!storeKey || !existsSync(personPath)) {
      throw new Error('DEMO_STORE_KEY and scripts/fixtures/person.jpg are required.');
    }

    const productsRes = await fetch(`${apiBase}/api/v1/products`, {
      headers: { 'x-store-key': storeKey },
    });
    expect(productsRes.status).toBe(200);
    const { products } = (await productsRes.json()) as {
      products: Array<{ id: string; tryOnEnabled: boolean }>;
    };
    const targetProduct = products.find((p) => p.tryOnEnabled);
    expect(targetProduct).toBeDefined();

    const personBuffer = readFileSync(personPath);
    const form = new FormData();
    form.append('photo', new Blob([new Uint8Array(personBuffer)], { type: 'image/jpeg' }), 'person.jpg');
    form.append('consent', 'true');

    const uploadRes = await fetch(`${apiBase}/api/v1/tryon/upload`, {
      method: 'POST',
      headers: { 'x-store-key': storeKey },
      body: form,
    });
    expect(uploadRes.status).toBe(201);
    const sessionToken = uploadRes.headers.get('x-session-token')!;
    const { uploadId } = (await uploadRes.json()) as { uploadId: string };

    const genRes = await fetch(`${apiBase}/api/v1/tryon/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-key': storeKey,
        'x-session-token': sessionToken,
      },
      body: JSON.stringify({ productId: targetProduct!.id, uploadId }),
    });
    expect(genRes.status).toBe(202);
    const { jobId } = (await genRes.json()) as { jobId: string };

    let resultUrl: string | undefined;
    for (let i = 0; i < 45; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const pollRes = await fetch(`${apiBase}/api/v1/tryon/${jobId}`, {
        headers: {
          'x-store-key': storeKey,
          'x-session-token': sessionToken,
        },
      });
      const job = (await pollRes.json()) as { status: string; resultUrl?: string; errorMessage?: string };
      if (job.status === 'COMPLETED') {
        resultUrl = job.resultUrl;
        break;
      }
      if (job.status === 'FAILED') {
        throw new Error(`Try-on failed: ${job.errorMessage}`);
      }
    }

    expect(resultUrl).toBeDefined();
    const imgRes = await fetch(resultUrl!);
    expect(imgRes.status).toBe(200);
    const imgBuffer = Buffer.from(await imgRes.arrayBuffer());
    const meta = await sharp(imgBuffer).metadata();
    expect(meta.width).toBeGreaterThan(0);

    mkdirSync(outputDir, { recursive: true });
    writeFileSync(resolve(outputDir, 'real-integration-result.png'), imgBuffer);
  }, 120_000);
});
