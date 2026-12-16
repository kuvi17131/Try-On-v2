import { config as loadDotenv } from 'dotenv';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

loadDotenv({ path: resolve(process.cwd(), '.env') });

async function main(): Promise<void> {
  const apiKey = process.env.PHOTOROOM_API_KEY;
  const apiUrl = process.env.PHOTOROOM_API_URL || 'https://image-api.photoroom.com/v2/edit';
  const garmentPath = resolve(process.cwd(), 'scripts/fixtures/garment.jpg');
  const personPath = resolve(process.cwd(), 'scripts/fixtures/person.jpg');
  const outputDir = resolve(process.cwd(), 'scripts/output');
  const outputPath = resolve(outputDir, 'result.png');

  const missing: string[] = [];
  if (!apiKey || apiKey === 'sandbox_YOUR_API_KEY') {
    missing.push('PHOTOROOM_API_KEY in .env (must be a real Photoroom sandbox_... key)');
  }
  if (!existsSync(garmentPath)) {
    missing.push('scripts/fixtures/garment.jpg');
  }
  if (!existsSync(personPath)) {
    missing.push('scripts/fixtures/person.jpg');
  }

  if (missing.length > 0) {
    console.log('Smoke test skipped — missing required inputs:');
    for (const item of missing) {
      console.log(`  - ${item}`);
    }
    console.log('\nInstructions:');
    console.log('1. Copy .env.example to .env and set PHOTOROOM_API_KEY=sandbox_<your_key>');
    console.log('2. Place a flat-lay/mannequin garment image at scripts/fixtures/garment.jpg');
    console.log('3. Place a person photo at scripts/fixtures/person.jpg');
    console.log('4. Re-run: npm run smoke-test');
    return;
  }

  const garmentBuffer = readFileSync(garmentPath);
  const personBuffer = readFileSync(personPath);

  const form = new FormData();
  form.append('imageFile', new Blob([garmentBuffer], { type: 'image/jpeg' }), 'garment.jpg');
  form.append(
    'virtualModel.model.custom.imageFile',
    new Blob([personBuffer], { type: 'image/jpeg' }),
    'person.jpg',
  );
  form.append('removeBackground', 'false');
  form.append('virtualModel.mode', 'ai.auto');
  form.append('virtualModel.scene.preset.name', 'studio');
  form.append('virtualModel.pose', 'standing');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);

  try {
    console.log(`Sending request to ${apiUrl}...`);
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey!,
      },
      body: form,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') ?? 'unknown';
    console.log(`HTTP Status: ${response.status}`);
    console.log(`Content-Type: ${contentType}`);

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!response.ok) {
      console.error('Non-2xx response body:');
      console.error(buffer.toString('utf8'));
      process.exitCode = 1;
      return;
    }

    mkdirSync(outputDir, { recursive: true });
    writeFileSync(outputPath, buffer);

    const metadata = await sharp(buffer).metadata();
    console.log(`Saved: ${outputPath}`);
    console.log(`Size: ${buffer.length} bytes`);
    console.log(`Dimensions: ${metadata.width ?? '?'}x${metadata.height ?? '?'}`);
  } finally {
    clearTimeout(timeout);
  }
}

main().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
