import crypto from 'crypto';

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface PasswordResetPayload {
  email: string;
  role: 'student' | 'teacher' | 'admin' | 'parent';
  pwTag: string;
  exp: number;
}

const globalForResetSecret = globalThis as unknown as {
  __fuzionEphemeralSessionSecret?: string;
};

function getResetSecret(): string | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  if (!globalForResetSecret.__fuzionEphemeralSessionSecret) {
    globalForResetSecret.__fuzionEphemeralSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForResetSecret.__fuzionEphemeralSessionSecret;
}

export function computePasswordTag(passwordHash?: string, sessionVersion?: number): string {
  const material = `${passwordHash || 'unset'}:v${sessionVersion ?? 0}`;
  const secret = getResetSecret();
  if (secret) {
    return crypto
      .createHmac('sha256', secret)
      .update(material, 'utf8')
      .digest('hex')
      .slice(0, 16);
  }
  return crypto
    .createHash('sha256')
    .update(material, 'utf8')
    .digest('hex')
    .slice(0, 16);
}

/**
 * Creates an HMAC-SHA256 signed password reset token bound to the user's current
 * password hash fingerprint (pwTag). Works across all serverless instances with zero
 * storage race/CDN lag and automatically becomes invalid once the password is changed.
 */
export function signPasswordResetToken(params: {
  email: string;
  role: PasswordResetPayload['role'];
  pwTag: string;
}): string {
  const secret = getResetSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET environment variable is required in production');
  }

  const payload: PasswordResetPayload = {
    email: params.email.trim().toLowerCase(),
    role: params.role,
    pwTag: params.pwTag,
    exp: Date.now() + RESET_TOKEN_TTL_MS,
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  return `${encoded}.${sig}`;
}

export function verifyPasswordResetToken(token?: string | null): PasswordResetPayload | null {
  if (!token || typeof token !== 'string') return null;
  const secret = getResetSecret();
  if (!secret) return null;

  const parts = token.trim().split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [encoded, providedSig] = parts;

  try {
    const expectedBuf = crypto
      .createHmac('sha256', secret)
      .update(encoded)
      .digest();
    const providedBuf = Buffer.from(providedSig, 'base64url');
    if (expectedBuf.length !== providedBuf.length) return null;
    if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) return null;

    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<PasswordResetPayload>;

    const validRoles = new Set(['student', 'teacher', 'admin', 'parent']);
    if (
      !parsed ||
      typeof parsed.email !== 'string' ||
      typeof parsed.role !== 'string' ||
      !validRoles.has(parsed.role) ||
      typeof parsed.pwTag !== 'string' ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }

    return parsed as PasswordResetPayload;
  } catch {
    return null;
  }
}
