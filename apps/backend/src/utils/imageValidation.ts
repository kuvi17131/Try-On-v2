import sharp from 'sharp';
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
