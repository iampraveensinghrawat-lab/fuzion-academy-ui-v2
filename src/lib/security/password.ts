import crypto from 'crypto';

const SCRYPT_PREFIX = 'scrypt';

/**
 * Hash a plaintext password with a random 16-byte salt using Node scrypt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${SCRYPT_PREFIX}$${salt}$${derived}`;
}

/**
 * Constant-time verification of a plaintext password against a stored scrypt hash.
 */
export function verifyPasswordHash(password: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) return false;

  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex || !/^[0-9a-f]{128}$/i.test(expectedHex)) return false;

  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (expectedBuf.length !== 64) return false;
    const actualBuf = crypto.scryptSync(password, salt, 64);
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}
