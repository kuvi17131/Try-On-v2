import type { Store } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { getEnv } from '../config/env.js';
import { StoreRepository, parseAllowedOrigins } from '../repositories/store.repository.js';
import { constantTimeEqual, sha256Hex } from '../utils/crypto.js';
import { forbidden, unauthorized } from '../utils/errors.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      store?: Store;
      integrationStore?: Store;
    }
  }
}

const defaultStoreRepo = new StoreRepository();

function matchesOriginEntry(parsedOrigin: URL, entry: string): boolean {
  const normalized = entry.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized.startsWith('http://') || normalized.startsWith('https://')) {
    return parsedOrigin.origin.toLowerCase() === new URL(normalized).origin.toLowerCase();
  }
  return parsedOrigin.hostname.toLowerCase() === normalized;
}

export function isOriginAllowed(
  originHeader: string | undefined,
  allowedList: string[],
  nodeEnv: string,
): boolean {
  if (!originHeader) {
    return true;
  }
  try {
    const parsedOrigin = new URL(originHeader);
    if (
      (nodeEnv === 'development' || nodeEnv === 'test') &&
      (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return allowedList.some((entry) => matchesOriginEntry(parsedOrigin, entry));
  } catch {
    return false;
  }
}

export function createStoreAuthMiddleware(storeRepo: StoreRepository = defaultStoreRepo) {
  return async function storeAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
      const storeKey = req.header('x-store-key');
      if (!storeKey || storeKey.trim().length < 8) {
        throw unauthorized('STORE_KEY_MISSING', 'Missing or invalid x-store-key header.');
      }

      const keyHash = sha256Hex(storeKey.trim());
      const store = await storeRepo.findByApiKeyHash(keyHash);
      if (!store || !constantTimeEqual(keyHash, store.api_key_hash)) {
        throw unauthorized('STORE_KEY_INVALID', 'Invalid store key.');
      }

      const env = getEnv();
      const origin = req.header('origin');
      const allowed = parseAllowedOrigins(store);
      if (!isOriginAllowed(origin, allowed, env.NODE_ENV)) {
        throw forbidden('ORIGIN_NOT_ALLOWED', 'Request origin is not authorized for this store.');
      }

      req.store = store;
      next();
    } catch (err) {
      next(err);
    }
  };
}
