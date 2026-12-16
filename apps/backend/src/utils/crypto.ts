import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export function signSessionToken(sessionRef: string, storeId: string, secret: string): string {
  const payload = Buffer.from(JSON.stringify({ s: sessionRef, st: storeId }), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string,
  expectedStoreId: string,
  secret: string,
): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');
  if (!constantTimeEqual(sig, expectedSig)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      s?: unknown;
      st?: unknown;
    };
    if (
      typeof decoded.s === 'string' &&
      decoded.s.length > 0 &&
      decoded.st === expectedStoreId
    ) {
      return decoded.s;
    }
    return null;
  } catch {
    return null;
  }
}

export function generateSessionRef(): string {
  return randomUUID();
}
