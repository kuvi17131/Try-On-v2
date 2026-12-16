import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { unauthorized } from '../utils/errors.js';

export interface AdminJwtPayload {
  sub: string;
  role: 'admin';
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      adminEmail?: string;
    }
  }
}

export const ADMIN_COOKIE_NAME = 'tryon_admin';

export function signAdminToken(email: string): string {
  const env = getEnv();
  return jwt.sign({ sub: email, role: 'admin' } satisfies AdminJwtPayload, env.SESSION_SECRET, {
    expiresIn: '8h',
  });
}

export function adminAuthMiddleware(req: Request, _res: Response, next: NextFunction): void {
  try {
    const token =
      typeof req.cookies?.[ADMIN_COOKIE_NAME] === 'string'
        ? req.cookies[ADMIN_COOKIE_NAME]
        : undefined;

    if (!token) {
      throw unauthorized('ADMIN_AUTH_REQUIRED', 'Admin authentication is required.');
    }

    const env = getEnv();
    const decoded = jwt.verify(token, env.SESSION_SECRET) as Partial<AdminJwtPayload>;
    if (decoded.role !== 'admin' || typeof decoded.sub !== 'string') {
      throw unauthorized('ADMIN_AUTH_INVALID', 'Invalid admin session.');
    }

    req.adminEmail = decoded.sub;
    next();
  } catch (err) {
    if (err instanceof Error && err.name === 'TokenExpiredError') {
      next(unauthorized('ADMIN_SESSION_EXPIRED', 'Admin session has expired.'));
      return;
    }
    if (err instanceof Error && err.name === 'JsonWebTokenError') {
      next(unauthorized('ADMIN_AUTH_INVALID', 'Invalid admin session.'));
      return;
    }
    next(err);
  }
}
