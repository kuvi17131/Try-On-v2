import rateLimit from 'express-rate-limit';
import type { Request } from 'express';

const isTest = () => process.env.NODE_ENV === 'test';

export const generalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTest,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please try again later.',
    },
  },
});

export const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTest,
  keyGenerator: (req: Request) => `${req.ip}:${req.shopper?.id ?? 'anon'}`,
  message: {
    error: {
      code: 'UPLOAD_RATE_LIMITED',
      message: 'Too many photo uploads. Please wait before uploading again.',
    },
  },
});

export const generateRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTest,
  keyGenerator: (req: Request) => `${req.ip}:${req.shopper?.id ?? 'anon'}`,
  message: {
    error: {
      code: 'GENERATE_RATE_LIMITED',
      message: 'Too many try-on requests. Please wait a moment and try again.',
    },
  },
});

export const adminLoginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTest,
  message: {
    error: {
      code: 'LOGIN_RATE_LIMITED',
      message: 'Too many login attempts. Please try again in 15 minutes.',
    },
  },
});

export const sizeRecommendationRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTest,
  keyGenerator: (req: Request) => `${req.ip}:${req.shopper?.id ?? 'anon'}`,
  message: {
    error: {
      code: 'SIZE_REC_RATE_LIMITED',
      message: 'Too many size recommendation requests. Please wait a moment.',
    },
  },
});
