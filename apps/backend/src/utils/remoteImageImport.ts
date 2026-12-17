import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import sharp from 'sharp';
import type { GarmentQualityCheckItem } from '@tryon/shared-types';
import { getEnv } from '../config/env.js';
import { MAX_REMOTE_GARMENT_BYTES, REMOTE_FETCH_TIMEOUT_MS } from '../shared/constants.js';
import { AppError, badRequest, forbidden } from './errors.js';
import { analyzeGarmentImageQuality, validateGarmentBuffer } from './imageValidation.js';

export function isPrivateIp(ip: string): boolean {
  if (ip === '::1' || ip === '0:0:0:0:0:0:0:1') return true;
  const lower = ip.toLowerCase();
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
  const [a, b] = parts as [number, number, number, number];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export function getAllowedImageHosts(): string[] {
  return getEnv()
    .INTEGRATION_IMAGE_HOSTS.split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

export async function assertSafeIntegrationImageUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw badRequest('INVALID_GARMENT_URL', 'Garment image URL is invalid.');
  }

  if (parsed.protocol !== 'https:') {
    throw badRequest('UNSAFE_GARMENT_URL', 'Garment image URL must use HTTPS.');
  }

  const allowedHosts = getAllowedImageHosts();
  if (allowedHosts.length === 0 || !allowedHosts.includes(parsed.hostname.toLowerCase())) {
    throw forbidden(
      'UNSAFE_GARMENT_URL',
      `Image host "${parsed.hostname}" is not in INTEGRATION_IMAGE_HOSTS.`,
    );
  }

  if (isIP(parsed.hostname)) {
    if (isPrivateIp(parsed.hostname)) {
      throw forbidden('UNSAFE_GARMENT_URL', 'Private IP addresses are not permitted.');
    }
    return parsed;
  }

  const resolved = await lookup(parsed.hostname, { all: true });
  if (resolved.length === 0 || resolved.some((entry) => isPrivateIp(entry.address))) {
    throw forbidden('UNSAFE_GARMENT_URL', 'Garment host resolved to a restricted address.');
  }

  return parsed;
}

export interface ImportedGarmentImage {
  skipped: boolean;
  buffer?: Buffer;
  etag: string | null;
  sha256: string;
  warnings: GarmentQualityCheckItem[];
}

/**
 * Fetches, validates, normalizes (EXIF + max 2048px), and quality-checks a remote garment image.
 * Re-validates redirects and skips download/re-processing when URL + ETag/SHA-256 are unchanged.
 */
export async function importIntegrationGarmentImage(params: {
  url: string;
  existingUrl?: string | null;
  existingEtag?: string | null;
  existingSha256?: string | null;
}): Promise<ImportedGarmentImage> {
  let currentUrl = await assertSafeIntegrationImageUrl(params.url);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REMOTE_FETCH_TIMEOUT_MS);

  try {
    let response: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      const headers: Record<string, string> = {};
      if (params.existingUrl === currentUrl.toString() && params.existingEtag) {
        headers['If-None-Match'] = params.existingEtag;
      }

      response = await fetch(currentUrl, {
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new AppError(502, 'GARMENT_FETCH_FAILED', 'Redirect missing Location header.');
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await assertSafeIntegrationImageUrl(nextUrl);
        continue;
      }
      break;
    }

    if (!response) {
      throw new AppError(502, 'GARMENT_FETCH_FAILED', 'Failed to fetch official garment image.');
    }

    if (response.status === 304 && params.existingSha256) {
      return {
        skipped: true,
        etag: params.existingEtag ?? null,
        sha256: params.existingSha256,
        warnings: [],
      };
    }

    if (!response.ok) {
      throw new AppError(
        502,
        'GARMENT_FETCH_FAILED',
        `Failed to fetch garment image (HTTP ${response.status}).`,
      );
    }

    const contentLength = Number(response.headers.get('content-length') ?? '0');
    if (contentLength > MAX_REMOTE_GARMENT_BYTES) {
      throw new AppError(502, 'GARMENT_TOO_LARGE', 'Official garment image exceeds 10 MB limit.');
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_REMOTE_GARMENT_BYTES) {
      throw new AppError(502, 'GARMENT_TOO_LARGE', 'Official garment image exceeds 10 MB limit.');
    }

    const rawBuffer = Buffer.from(arrayBuffer);
    const sha256 = createHash('sha256').update(rawBuffer).digest('hex');
    const etag = response.headers.get('etag');

    if (
      params.existingUrl === params.url &&
      ((etag && params.existingEtag === etag) || params.existingSha256 === sha256)
    ) {
      return {
        skipped: true,
        etag: etag ?? params.existingEtag ?? null,
        sha256,
        warnings: [],
      };
    }

    const validBuffer = await validateGarmentBuffer(rawBuffer);
    const qualityReport = await analyzeGarmentImageQuality(validBuffer);
    if (qualityReport.hardFail) {
      const failCheck = qualityReport.checks.find((c) => c.status === 'fail');
      throw badRequest(
        'GARMENT_RESOLUTION_TOO_LOW',
        failCheck?.message || 'Imported garment image is below minimum resolution.',
      );
    }

    const normalizedBuffer = await sharp(validBuffer)
      .rotate()
      .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 90, mozjpeg: true })
      .toBuffer();

    const warnings = qualityReport.checks.filter((c) => c.status === 'warn');

    return {
      skipped: false,
      buffer: normalizedBuffer,
      etag,
      sha256,
      warnings,
    };
  } finally {
    clearTimeout(timeout);
  }
}
