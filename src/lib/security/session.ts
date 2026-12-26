import crypto from 'crypto';

export const SESSION_COOKIE_NAME = 'fa_session';
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface SessionPayload {
  userId: string;
  email: string;
  role: 'student' | 'teacher' | 'admin' | 'parent';
  academyId?: string;
  academySlug?: string;
  impersonatedBy?: string;
  exp: number;
  sv?: number;
  jti?: string;
}

const VALID_ROLES = new Set<SessionPayload['role']>([
  'student',
  'teacher',
  'admin',
  'parent',
]);

const MAX_REVOKED_ENTRIES = 10000;

const globalForSession = globalThis as unknown as {
  __fuzionEphemeralSessionSecret?: string;
  __fuzionRevokedTokens?: Map<string, number>;
  __fuzionUserSessionVersions?: Map<string, number>;
};

function getRevokedTokensMap(): Map<string, number> {
  if (!globalForSession.__fuzionRevokedTokens) {
    globalForSession.__fuzionRevokedTokens = new Map<string, number>();
  }
  return globalForSession.__fuzionRevokedTokens;
}

function getUserSessionVersionsMap(): Map<string, number> {
  if (!globalForSession.__fuzionUserSessionVersions) {
    globalForSession.__fuzionUserSessionVersions = new Map<string, number>();
  }
  return globalForSession.__fuzionUserSessionVersions;
}

function setBoundedMapEntry<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

function pruneExpiredRevokedTokens(now: number): void {
  const revoked = getRevokedTokensMap();
  for (const [jti, exp] of revoked.entries()) {
    if (exp <= now) {
      revoked.delete(jti);
    }
  }
}

function getMinSessionVersion(userId?: string, email?: string): number {
  const versions = getUserSessionVersionsMap();
  let minVersion = 0;
  if (userId) {
    const v = versions.get(`id:${userId.trim()}`);
    if (typeof v === 'number' && v > minVersion) minVersion = v;
  }
  if (email) {
    const v = versions.get(`email:${email.trim().toLowerCase()}`);
    if (typeof v === 'number' && v > minVersion) minVersion = v;
  }
  return minVersion;
}

export function setUserSessionVersion(
  identifier: { userId?: string; email?: string },
  version: number
): void {
  if (!Number.isFinite(version) || version < 0) return;
  const versions = getUserSessionVersionsMap();
  if (identifier.userId?.trim()) {
    const key = `id:${identifier.userId.trim()}`;
    const current = versions.get(key) ?? 0;
    if (version > current) {
      setBoundedMapEntry(versions, key, version, MAX_REVOKED_ENTRIES);
    }
  }
  if (identifier.email?.trim()) {
    const key = `email:${identifier.email.trim().toLowerCase()}`;
    const current = versions.get(key) ?? 0;
    if (version > current) {
      setBoundedMapEntry(versions, key, version, MAX_REVOKED_ENTRIES);
    }
  }
}

export function revokeUserSessions(
  identifier: { userId?: string; email?: string },
  newVersion?: number
): number {
  const current = getMinSessionVersion(identifier.userId, identifier.email);
  const nextVersion =
    typeof newVersion === 'number' && Number.isFinite(newVersion)
      ? Math.max(current + 1, newVersion)
      : current + 1;
  setUserSessionVersion(identifier, nextVersion);
  return nextVersion;
}

export function isJtiRevokedInMemory(jti?: string): boolean {
  if (!jti) return false;
  const revokedExp = getRevokedTokensMap().get(jti);
  return revokedExp !== undefined && revokedExp > Date.now();
}

export async function revokeJtiPersistent(jti: string, exp: number): Promise<void> {
  if (!jti || !Number.isFinite(exp)) return;
  const now = Date.now();
  pruneExpiredRevokedTokens(now);
  setBoundedMapEntry(getRevokedTokensMap(), jti, exp, MAX_REVOKED_ENTRIES);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) return;

  try {
    await fetch(`${supabaseUrl}/rest/v1/revoked_sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        jti,
        expires_at: new Date(exp).toISOString(),
      }),
      signal: AbortSignal.timeout(1500),
      cache: 'no-store',
    });
  } catch {
    // Non-fatal: in-memory revocation still succeeded on this isolate
  }
}

export function revokeSessionToken(token?: string | null): void {
  const payload = verifySessionToken(token);
  if (!payload?.jti) return;
  const now = Date.now();
  pruneExpiredRevokedTokens(now);
  setBoundedMapEntry(getRevokedTokensMap(), payload.jti, payload.exp, MAX_REVOKED_ENTRIES);
}

/**
 * Revokes a session token both in local process memory and persistently in Postgres
 * `public.revoked_sessions` so other serverless isolates and Edge middleware reject it.
 */
export async function revokeSessionTokenPersistent(token?: string | null): Promise<void> {
  const payload = verifySessionToken(token);
  if (!payload?.jti) return;
  await revokeJtiPersistent(payload.jti, payload.exp);
}

function getSessionSecret(): string | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  if (!globalForSession.__fuzionEphemeralSessionSecret) {
    globalForSession.__fuzionEphemeralSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForSession.__fuzionEphemeralSessionSecret;
}

export function signSessionToken(
  payload: Omit<SessionPayload, 'exp' | 'jti'>,
  ttlMs: number = DEFAULT_TTL_MS
): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET environment variable is required in production');
  }

  const minVersion = getMinSessionVersion(payload.userId, payload.email);
  const baseSv =
    typeof payload.sv === 'number' && Number.isFinite(payload.sv) && payload.sv > 0
      ? payload.sv
      : 1;
  const sv = Math.max(baseSv, minVersion, 1);

  const fullPayload: SessionPayload = {
    userId: payload.userId,
    email: payload.email,
    role: payload.role,
    ...(payload.academyId ? { academyId: payload.academyId } : {}),
    ...(payload.academySlug ? { academySlug: payload.academySlug } : {}),
    ...(payload.impersonatedBy ? { impersonatedBy: payload.impersonatedBy } : {}),
    sv,
    jti: crypto.randomBytes(12).toString('hex'),
    exp: Date.now() + ttlMs,
  };

  const encodedPayload = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || typeof token !== 'string') {
    return null;
  }

  const secret = getSessionSecret();
  if (!secret) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }

  const [encodedPayload, providedSig] = parts;

  try {
    const expectedSigBuf = crypto
      .createHmac('sha256', secret)
      .update(encodedPayload)
      .digest();
    const providedSigBuf = Buffer.from(providedSig, 'base64url');

    if (
      providedSigBuf.length !== expectedSigBuf.length ||
      !crypto.timingSafeEqual(providedSigBuf, expectedSigBuf)
    ) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;

    const now = Date.now();
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.role !== 'string' ||
      !VALID_ROLES.has(parsed.role as SessionPayload['role']) ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp <= now
    ) {
      return null;
    }

    if (typeof parsed.jti === 'string' && parsed.jti) {
      const revokedExp = getRevokedTokensMap().get(parsed.jti);
      if (revokedExp !== undefined && revokedExp > now) {
        return null;
      }
    }

    const tokenSv = typeof parsed.sv === 'number' && Number.isFinite(parsed.sv) ? parsed.sv : 0;
    const minVersion = getMinSessionVersion(parsed.userId, parsed.email);
    if (tokenSv < minVersion) {
      return null;
    }

    return {
      userId: parsed.userId,
      email: parsed.email,
      role: parsed.role as SessionPayload['role'],
      ...(typeof parsed.academyId === 'string' && parsed.academyId
        ? { academyId: parsed.academyId }
        : {}),
      ...(typeof parsed.academySlug === 'string' && parsed.academySlug
        ? { academySlug: parsed.academySlug }
        : {}),
      ...(typeof parsed.impersonatedBy === 'string' && parsed.impersonatedBy
        ? { impersonatedBy: parsed.impersonatedBy }
        : {}),
      exp: parsed.exp,
      sv: tokenSv,
      jti: typeof parsed.jti === 'string' ? parsed.jti : undefined,
    };
  } catch {
    return null;
  }
}

export function extractSessionCookieFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.get('cookie');
  if (!cookieHeader) {
    return null;
  }

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex === -1) continue;

    const name = pair.slice(0, eqIndex).trim();
    if (name !== SESSION_COOKIE_NAME) continue;

    const rawValue = pair.slice(eqIndex + 1).trim();
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }

  return null;
}

export function getSessionFromRequest(req: Request): SessionPayload | null {
  const rawToken = extractSessionCookieFromRequest(req);
  return verifySessionToken(rawToken);
}
