import sharp from 'sharp';
import { getEnv } from '../config/env.js';
import { logger, redactValue } from '../utils/logger.js';
import {
  type GenerateTryOnInput,
  type GenerateTryOnOutput,
  type TryOnProvider,
  TryOnProviderError,
} from './tryon-provider.interface.js';

const DEFAULT_TIMEOUT_MS = 90_000;

function truncateAndSanitize(raw: string): string {
  const redacted = redactValue(raw);
  const str = typeof redacted === 'string' ? redacted : JSON.stringify(redacted);
  return str.slice(0, 500);
}

export class PhotoroomProvider implements TryOnProvider {
  public readonly name = 'photoroom';

  constructor(private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS) {}

  async generateTryOn(input: GenerateTryOnInput): Promise<GenerateTryOnOutput> {
    const env = getEnv();

    const form = new FormData();
    form.append(
      'imageFile',
      new Blob([new Uint8Array(input.garmentImage)], { type: 'image/jpeg' }),
      'garment.jpg',
    );
    form.append(
      'virtualModel.model.custom.imageFile',
      new Blob([new Uint8Array(input.personImage)], { type: 'image/jpeg' }),
      'person.jpg',
    );
    form.append('removeBackground', 'false');
    form.append('virtualModel.mode', 'ai.auto');
    form.append('virtualModel.scene.preset.name', 'studio');
    form.append('virtualModel.pose', 'standing');

    if (input.fitPrompt) {
      form.append('virtualModel.prompt', input.fitPrompt);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let response: Response;
    try {
      response = await fetch(env.PHOTOROOM_API_URL, {
        method: 'POST',
        headers: {
          'x-api-key': env.PHOTOROOM_API_KEY,
        },
        body: form,
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new TryOnProviderError({
          code: 'PROVIDER_TIMEOUT',
          safeMessage: 'Virtual try-on generation timed out. Please try again.',
          httpStatus: null,
          cause: err,
        });
      }
      throw new TryOnProviderError({
        code: 'PROVIDER_NETWORK_ERROR',
        safeMessage: 'Could not reach the virtual try-on service. Please try again later.',
        httpStatus: null,
        cause: err,
      });
    } finally {
      clearTimeout(timer);
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    const arrayBuffer = await response.arrayBuffer();
    const bodyBuffer = Buffer.from(arrayBuffer);

    if (!response.ok) {
      const sanitizedBody = truncateAndSanitize(bodyBuffer.toString('utf8'));
      logger.warn('Photoroom API returned non-2xx', {
        status: response.status,
        contentType,
        body: sanitizedBody,
      });

      if (response.status === 401 || response.status === 403) {
        throw new TryOnProviderError({
          code: 'PROVIDER_AUTH_ERROR',
          safeMessage:
            'Virtual try-on service authentication or feature access failed. Please contact the store administrator.',
          httpStatus: response.status,
          sanitizedBody,
        });
      }
      if (response.status === 429) {
        throw new TryOnProviderError({
          code: 'PROVIDER_RATE_LIMITED',
          safeMessage: 'Virtual try-on service is temporarily busy. Please try again shortly.',
          httpStatus: response.status,
          sanitizedBody,
        });
      }
      if (response.status === 400 || response.status === 422) {
        throw new TryOnProviderError({
          code: 'PROVIDER_BAD_INPUT',
          safeMessage:
            'The photo could not be processed for virtual try-on. Try a clearer front-facing photo.',
          httpStatus: response.status,
          sanitizedBody,
        });
      }
      if (response.status >= 500) {
        throw new TryOnProviderError({
          code: 'PROVIDER_UNAVAILABLE',
          safeMessage: 'Virtual try-on service is temporarily unavailable. Please try again later.',
          httpStatus: response.status,
          sanitizedBody,
        });
      }

      throw new TryOnProviderError({
        code: 'PROVIDER_ERROR',
        safeMessage: 'Virtual try-on generation failed. Please try again.',
        httpStatus: response.status,
        sanitizedBody,
      });
    }

    if (!contentType.startsWith('image/') || bodyBuffer.length === 0) {
      const sanitizedBody = truncateAndSanitize(bodyBuffer.toString('utf8'));
      logger.warn('Photoroom 2xx response was not an image', {
        status: response.status,
        contentType,
        bodyLength: bodyBuffer.length,
        body: sanitizedBody,
      });
      throw new TryOnProviderError({
        code: 'PROVIDER_INVALID_RESPONSE',
        safeMessage: 'Virtual try-on service returned an invalid image response.',
        httpStatus: response.status,
        sanitizedBody,
      });
    }

    try {
      const meta = await sharp(bodyBuffer, { failOn: 'error' }).metadata();
      if (!meta.width || !meta.height) {
        throw new Error('Missing image dimensions');
      }
    } catch (err) {
      logger.warn('Photoroom 2xx image failed Sharp validation', {
        status: response.status,
        contentType,
        bodyLength: bodyBuffer.length,
      });
      throw new TryOnProviderError({
        code: 'PROVIDER_INVALID_RESPONSE',
        safeMessage: 'Virtual try-on service returned a corrupted image.',
        httpStatus: response.status,
        cause: err,
      });
    }

    return {
      image: bodyBuffer,
      contentType,
    };
  }
}

let providerInstance: TryOnProvider = new PhotoroomProvider();

export function getTryOnProvider(): TryOnProvider {
  return providerInstance;
}

export function setTryOnProviderForTesting(mock: TryOnProvider): void {
  providerInstance = mock;
}
