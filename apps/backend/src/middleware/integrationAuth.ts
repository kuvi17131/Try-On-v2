import type { NextFunction, Request, Response } from 'express';
import { StoreRepository } from '../repositories/store.repository.js';
import { constantTimeEqual, sha256Hex } from '../utils/crypto.js';
import { unauthorized } from '../utils/errors.js';

const defaultStoreRepo = new StoreRepository();

function extractSecret(req: Request): string | null {
  const headerSecret = req.header('x-integration-secret');
  if (headerSecret && headerSecret.trim().length >= 16) {
    return headerSecret.trim();
  }
  const auth = req.header('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    if (token.length >= 16) {
      return token;
    }
  }
  return null;
}

export function createIntegrationAuthMiddleware(storeRepo: StoreRepository = defaultStoreRepo) {
  return async function integrationAuth(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const secret = extractSecret(req);
      if (!secret) {
        throw unauthorized(
          'INVALID_INTEGRATION_SECRET',
          'Missing or invalid integration API secret.',
        );
      }

      const secretHash = sha256Hex(secret);
      const store = await storeRepo.findByIntegrationSecretHash(secretHash);
      if (
        !store ||
        !store.integration_secret_hash ||
        !constantTimeEqual(secretHash, store.integration_secret_hash)
      ) {
        throw unauthorized(
          'INVALID_INTEGRATION_SECRET',
          'Invalid integration API secret.',
        );
      }

      req.integrationStore = store;
      next();
    } catch (err) {
      next(err);
    }
  };
}
