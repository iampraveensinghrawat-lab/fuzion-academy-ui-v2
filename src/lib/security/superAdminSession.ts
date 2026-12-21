import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { isJtiRevokedInMemory, revokeJtiPersistent } from '@/lib/security/session';

export const SUPER_ADMIN_COOKIE_NAME = 'fa_super_admin_session';
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface SuperAdminSessionPayload {
  email: string;
  role: 'super_admin';
  jti: string;
  exp: number;
}

const globalForSuperAdmin = globalThis as unknown as {
  __fuzionSuperAdminEphemeralSecret?: string;
};

function getSigningSecret(): string | null {
  const configured =
    process.env.SUPER_ADMIN_SESSION_SECRET?.trim() || process.env.SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  if (!globalForSuperAdmin.__fuzionSuperAdminEphemeralSecret) {
    globalForSuperAdmin.__fuzionSuperAdminEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForSuperAdmin.__fuzionSuperAdminEphemeralSecret;
}

function sha256Equal(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function isSuperAdminConfigured(): boolean {
  return Boolean(
    process.env.SUPER_ADMIN_EMAIL?.trim() && process.env.SUPER_ADMIN_PASSWORD?.trim()
  );
}

export function verifySuperAdminCredentials(
  email: string,
  password: string
): { ok: true; email: string } | { ok: false; reason: 'not_configured' | 'invalid' } {
  const configuredEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase() || '';
  const configuredPassword = process.env.SUPER_ADMIN_PASSWORD || '';

  if (!configuredEmail || !configuredPassword) {
    return { ok: false, reason: 'not_configured' };
  }

  const emailMatch = sha256Equal(email.trim().toLowerCase(), configuredEmail);
  const passwordMatch = sha256Equal(password, configuredPassword);

  if (!emailMatch || !passwordMatch) {
    return { ok: false, reason: 'invalid' };
  }

  return { ok: true, email: configuredEmail };
}

export function createSuperAdminToken(email: string): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET is missing in production; cannot sign Super Admin session.');
  }

  const payload: SuperAdminSessionPayload = {
    email: email.trim().toLowerCase(),
    role: 'super_admin',
    jti: crypto.randomBytes(16).toString('hex'),
    exp: Date.now() + DEFAULT_TTL_MS,
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  return `${encoded}.${signature}`;
}

export function verifySuperAdminToken(token?: string | null): SuperAdminSessionPayload | null {
  if (!token || typeof token !== 'string') return null;

  const secret = getSigningSecret();
  if (!secret) return null;

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(providedSig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<SuperAdminSessionPayload>;

    if (
      !parsed ||
      parsed.role !== 'super_admin' ||
      typeof parsed.email !== 'string' ||
      !parsed.email ||
      typeof parsed.jti !== 'string' ||
      parsed.jti.length < 8 ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }

    if (isJtiRevokedInMemory(parsed.jti)) {
      return null;
    }

    return parsed as SuperAdminSessionPayload;
  } catch {
    return null;
  }
}

export function getSuperAdminSessionFromRequest(
  req: NextRequest
): SuperAdminSessionPayload | null {
  const token = req.cookies.get(SUPER_ADMIN_COOKIE_NAME)?.value;
  return verifySuperAdminToken(token);
}

export async function revokeSuperAdminTokenPersistent(token?: string | null): Promise<void> {
  const payload = verifySuperAdminToken(token);
  if (!payload) return;
  await revokeJtiPersistent(payload.jti, payload.exp);
}
