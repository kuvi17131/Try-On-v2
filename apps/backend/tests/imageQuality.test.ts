import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { analyzeGarmentImageQuality } from '../src/utils/imageValidation.js';

describe('analyzeGarmentImageQuality', () => {
  it('fails hard when shorter side is below GARMENT_MIN_SHORT_SIDE', async () => {
    const smallImg = await sharp({
      create: { width: 250, height: 350, channels: 3, background: { r: 240, g: 240, b: 240 } },
    })
      .jpeg()
      .toBuffer();

    const report = await analyzeGarmentImageQuality(smallImg, 400, 600);
    expect(report.hardFail).toBe(true);
    expect(report.valid).toBe(false);
    const resCheck = report.checks.find((c) => c.id === 'resolution');
    expect(resCheck?.status).toBe('fail');
  });

  it('warns when shorter side is between min and recommended', async () => {
    const medImg = await sharp({
      create: { width: 450, height: 550, channels: 3, background: { r: 245, g: 245, b: 245 } },
    })
      .jpeg()
      .toBuffer();

    const report = await analyzeGarmentImageQuality(medImg, 400, 600);
    expect(report.hardFail).toBe(false);
    expect(report.valid).toBe(true);
    const resCheck = report.checks.find((c) => c.id === 'resolution');
    expect(resCheck?.status).toBe('warn');
  });

  it('passes resolution and warns on dark/low-contrast/small-subject flat image', async () => {
    const darkImg = await sharp({
      create: { width: 700, height: 900, channels: 3, background: { r: 15, g: 15, b: 15 } },
    })
      .jpeg()
      .toBuffer();

    const report = await analyzeGarmentImageQuality(darkImg, 400, 600);
    expect(report.hardFail).toBe(false);
    expect(report.checks.find((c) => c.id === 'resolution')?.status).toBe('pass');
    expect(report.checks.find((c) => c.id === 'brightness')?.status).toBe('warn');
    expect(report.checks.find((c) => c.id === 'contrast')?.status).toBe('warn');
    expect(report.checks.find((c) => c.id === 'subject_area')?.status).toBe('warn');
  });
});
