import type { User } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { getEnv } from '../config/env.js';
import { UserRepository } from '../repositories/user.repository.js';
import { generateSessionRef, signSessionToken, verifySessionToken } from '../utils/crypto.js';
import { unauthorized } from '../utils/errors.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      shopper?: User;
      sessionToken?: string;
    }
  }
}

const defaultUserRepo = new UserRepository();

export function createShopperSessionMiddleware(userRepo: UserRepository = defaultUserRepo) {
  return async function shopperSession(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.store) {
        throw unauthorized('STORE_REQUIRED', 'Store context is required.');
      }

      const env = getEnv();
      const headerToken = req.header('x-session-token');
      const cookieToken =
        typeof req.cookies?.tryon_session === 'string' ? req.cookies.tryon_session : undefined;
      const incomingToken = headerToken || cookieToken;

      let sessionRef: string | null = null;
      let activeToken: string | null = null;

      if (incomingToken) {
        sessionRef = verifySessionToken(incomingToken, req.store.id, env.SESSION_SECRET);
        if (sessionRef) {
          activeToken = incomingToken;
        }
      }

      if (!sessionRef || !activeToken) {
        sessionRef = generateSessionRef();
        activeToken = signSessionToken(sessionRef, req.store.id, env.SESSION_SECRET);
        res.setHeader('x-session-token', activeToken);
        res.cookie('tryon_session', activeToken, {
          httpOnly: true,
          sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
          secure: env.NODE_ENV === 'production',
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }

      const user = await userRepo.findOrCreateBySessionRef(req.store.id, sessionRef);
      req.shopper = user;
      req.sessionToken = activeToken;
      next();
    } catch (err) {
      next(err);
    }
  };
}
