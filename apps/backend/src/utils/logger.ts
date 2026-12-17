import pino from 'pino';

const REDACTED_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'x-store-key',
  'x-integration-secret',
  'x-session-token',
  'api_key',
  'apikey',
  'photoroom_api_key',
  'magento_integration_token',
  'session_secret',
  'password',
  'passwordhash',
  'admin_password_hash',
  'signedurl',
  'resulturl',
  'imageurl',
  'token',
  'secret',
]);

function redactString(value: string): string {
  return value
    .replace(/sandbox_[A-Za-z0-9_-]+/g, 'sandbox_[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/https?:\/\/[^\s]*?(token|sig)=[^\s&]+/gi, '[REDACTED_SIGNED_URL]');
}

export function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (Buffer.isBuffer(value)) return `[Buffer(${value.length} bytes)]`;
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactValue(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

const pinoInstance = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      'authorization',
      'cookie',
      'x-api-key',
      'x-store-key',
      'x-integration-secret',
      'token',
      'secret',
      'password',
      'signedUrl',
      'resultUrl',
    ],
    censor: '[REDACTED]',
  },
  base: undefined,
  timestamp: pino.stdTimeFunctions.isoTime,
});

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) =>
    pinoInstance.info(meta ? (redactValue(meta) as Record<string, unknown>) : {}, redactString(message)),
  warn: (message: string, meta?: Record<string, unknown>) =>
    pinoInstance.warn(meta ? (redactValue(meta) as Record<string, unknown>) : {}, redactString(message)),
  error: (message: string, meta?: Record<string, unknown>) =>
    pinoInstance.error(meta ? (redactValue(meta) as Record<string, unknown>) : {}, redactString(message)),
};
