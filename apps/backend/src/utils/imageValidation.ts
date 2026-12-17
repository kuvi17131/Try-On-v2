import type { GarmentImageQualityReport, GarmentQualityCheckItem } from '@tryon/shared-types';
import sharp from 'sharp';
import { getEnv } from '../config/env.js';
import { badRequest } from './errors.js';

export interface ProcessedImage {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  extension: 'jpg' | 'png' | 'webp';
  width: number;
  height: number;
}

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const MIN_DIMENSION = 256;
const MAX_DIMENSION = 8192;
const MAX_OUTPUT_SIDE = 2048;

export async function validateAndNormalizeShopperPhoto(input: Buffer): Promise<ProcessedImage> {
  if (!input || input.length === 0) {
    throw badRequest('EMPTY_IMAGE', 'Uploaded photo is empty.');
  }

  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(input, { failOn: 'error' }).metadata();
  } catch {
    throw badRequest(
      'INVALID_IMAGE',
      'Uploaded file is not a valid or readable JPEG, PNG, or WEBP image.',
    );
  }

  if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
    throw badRequest(
      'UNSUPPORTED_IMAGE_FORMAT',
      'Only JPEG, PNG, and WEBP images are supported.',
    );
  }

  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;

  if (width < MIN_DIMENSION || height < MIN_DIMENSION) {
    throw badRequest(
      'IMAGE_TOO_SMALL',
      `Photo dimensions must be at least ${MIN_DIMENSION}x${MIN_DIMENSION} pixels.`,
    );
  }

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    throw badRequest(
      'IMAGE_TOO_LARGE',
      `Photo dimensions must not exceed ${MAX_DIMENSION}x${MAX_DIMENSION} pixels.`,
    );
  }

  try {
    // rotate() applies EXIF orientation; default sharp output strips EXIF/IPTC/XMP metadata
    const pipeline = sharp(input, { failOn: 'error' })
      .rotate()
      .resize(MAX_OUTPUT_SIDE, MAX_OUTPUT_SIDE, {
        fit: 'inside',
        withoutEnlargement: true,
      });

    let outputBuffer: Buffer;
    let mimeType: ProcessedImage['mimeType'];
    let extension: ProcessedImage['extension'];

    if (metadata.format === 'png') {
      outputBuffer = await pipeline.png({ compressionLevel: 8 }).toBuffer();
      mimeType = 'image/png';
      extension = 'png';
    } else if (metadata.format === 'webp') {
      outputBuffer = await pipeline.webp({ quality: 90 }).toBuffer();
      mimeType = 'image/webp';
      extension = 'webp';
    } else {
      outputBuffer = await pipeline.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
      mimeType = 'image/jpeg';
      extension = 'jpg';
    }

    const finalMeta = await sharp(outputBuffer).metadata();
    return {
      buffer: outputBuffer,
      mimeType,
      extension,
      width: finalMeta.width ?? width,
      height: finalMeta.height ?? height,
    };
  } catch {
    throw badRequest('CORRUPT_IMAGE', 'Uploaded photo could not be processed.');
  }
}

export async function validateGarmentBuffer(input: Buffer): Promise<Buffer> {
  try {
    const meta = await sharp(input, { failOn: 'error' }).metadata();
    if (!meta.format || !ALLOWED_FORMATS.has(meta.format) || !meta.width || !meta.height) {
      throw new Error('Invalid garment image');
    }
    return input;
  } catch {
    throw badRequest('INVALID_GARMENT_IMAGE', 'Official garment image is invalid or unreadable.');
  }
}

export async function analyzeGarmentImageQuality(
  input: Buffer,
  minShortSide = getEnv().GARMENT_MIN_SHORT_SIDE,
  recommendedShortSide = getEnv().GARMENT_RECOMMENDED_SHORT_SIDE,
): Promise<GarmentImageQualityReport> {
  if (!input || input.length === 0) {
    throw badRequest('EMPTY_IMAGE', 'Garment image file is empty.');
  }

  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(input, { failOn: 'error' }).metadata();
  } catch {
    throw badRequest(
      'INVALID_GARMENT_IMAGE',
      'Garment image is not a valid or readable JPEG, PNG, or WEBP file.',
    );
  }

  if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
    throw badRequest(
      'UNSUPPORTED_IMAGE_FORMAT',
      'Only JPEG, PNG, and WEBP images are supported.',
    );
  }

  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  const shortSide = Math.min(width, height);

  const checks: GarmentQualityCheckItem[] = [];

  // 1. Resolution check
  if (shortSide < minShortSide) {
    checks.push({
      id: 'resolution',
      label: 'Resolution',
      status: 'fail',
      message: `Image is ${width}×${height}px (shorter side ${shortSide}px). Minimum required is ${minShortSide}px.`,
    });
  } else if (shortSide < recommendedShortSide) {
    checks.push({
      id: 'resolution',
      label: 'Resolution',
      status: 'warn',
      message: `Image is ${width}×${height}px. At least ${recommendedShortSide}px on the shorter side (ideally 1000px+) is recommended for crisp patterns.`,
    });
  } else {
    checks.push({
      id: 'resolution',
      label: 'Resolution',
      status: 'pass',
      message: `Good resolution (${width}×${height}px).`,
    });
  }

  // Downscale to <= 256px for fast pixel analysis
  const { data: rgbData, info } = await sharp(input)
    .rotate()
    .resize(256, 256, { fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const totalPixels = w * h;

  const gray = new Float64Array(totalPixels);
  let sumLum = 0;
  for (let i = 0; i < totalPixels; i++) {
    const r = rgbData[i * 3] ?? 0;
    const g = rgbData[i * 3 + 1] ?? 0;
    const b = rgbData[i * 3 + 2] ?? 0;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = lum;
    sumLum += lum;
  }

  const meanLum = totalPixels > 0 ? sumLum / totalPixels : 0;
  let lumSqDiff = 0;
  for (let i = 0; i < totalPixels; i++) {
    const d = (gray[i] ?? 0) - meanLum;
    lumSqDiff += d * d;
  }
  const stdDevLum = totalPixels > 0 ? Math.sqrt(lumSqDiff / totalPixels) : 0;

  // 2. Blur check via discrete 3x3 Laplacian variance
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const lap =
        4 * (gray[idx] ?? 0) -
        (gray[idx - 1] ?? 0) -
        (gray[idx + 1] ?? 0) -
        (gray[idx - w] ?? 0) -
        (gray[idx + w] ?? 0);
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount += 1;
    }
  }
  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const lapVariance = lapCount > 0 ? lapSqSum / lapCount - lapMean * lapMean : 0;

  if (lapVariance < 35) {
    checks.push({
      id: 'blur',
      label: 'Sharpness',
      status: 'warn',
      message: 'Photo looks soft or slightly blurry. Use a sharper image so borders and embroidery render cleanly.',
    });
  } else {
    checks.push({
      id: 'blur',
      label: 'Sharpness',
      status: 'pass',
      message: 'Focus and edge detail look sharp.',
    });
  }

  // 3. Brightness check
  if (meanLum < 45) {
    checks.push({
      id: 'brightness',
      label: 'Lighting',
      status: 'warn',
      message: 'Photo appears too dark. Use even lighting so fabric texture and true colors remain visible.',
    });
  } else if (meanLum > 245) {
    checks.push({
      id: 'brightness',
      label: 'Lighting',
      status: 'warn',
      message: 'Photo appears overexposed or too bright; light garments may wash out.',
    });
  } else {
    checks.push({
      id: 'brightness',
      label: 'Lighting',
      status: 'pass',
      message: 'Exposure and brightness are balanced.',
    });
  }

  // 4. Contrast check
  if (stdDevLum < 22) {
    checks.push({
      id: 'contrast',
      label: 'Contrast',
      status: 'warn',
      message: 'Low contrast detected. Ensure the garment stands out clearly from a plain background.',
    });
  } else {
    checks.push({
      id: 'contrast',
      label: 'Contrast',
      status: 'pass',
      message: 'Contrast between garment and background is clear.',
    });
  }

  // 5. Subject area estimation from border background color
  let borderR = 0;
  let borderG = 0;
  let borderB = 0;
  let borderCount = 0;
  for (let x = 0; x < w; x++) {
    for (const y of [0, h - 1]) {
      const idx = (y * w + x) * 3;
      borderR += rgbData[idx] ?? 0;
      borderG += rgbData[idx + 1] ?? 0;
      borderB += rgbData[idx + 2] ?? 0;
      borderCount += 1;
    }
  }
  for (let y = 1; y < h - 1; y++) {
    for (const x of [0, w - 1]) {
      const idx = (y * w + x) * 3;
      borderR += rgbData[idx] ?? 0;
      borderG += rgbData[idx + 1] ?? 0;
      borderB += rgbData[idx + 2] ?? 0;
      borderCount += 1;
    }
  }
  const bgR = borderCount > 0 ? borderR / borderCount : 255;
  const bgG = borderCount > 0 ? borderG / borderCount : 255;
  const bgB = borderCount > 0 ? borderB / borderCount : 255;

  let subjectPixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    const dr = (rgbData[i * 3] ?? 0) - bgR;
    const dg = (rgbData[i * 3 + 1] ?? 0) - bgG;
    const db = (rgbData[i * 3 + 2] ?? 0) - bgB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (dist > 28) {
      subjectPixels += 1;
    }
  }
  const subjectRatio = totalPixels > 0 ? subjectPixels / totalPixels : 0;

  if (subjectRatio < 0.35) {
    checks.push({
      id: 'subject_area',
      label: 'Framing',
      status: 'warn',
      message: `Product fills ~${Math.round(subjectRatio * 100)}% of the frame. Aim for at least 40% so details are clear.`,
    });
  } else {
    checks.push({
      id: 'subject_area',
      label: 'Framing',
      status: 'pass',
      message: `Product fills ~${Math.round(subjectRatio * 100)}% of the frame.`,
    });
  }

  const hardFail = checks.some((c) => c.status === 'fail');

  return {
    valid: !hardFail,
    hardFail,
    width,
    height,
    shortSide,
    recommendedShortSide,
    minShortSide,
    checks,
  };
}
