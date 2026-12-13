import { NextRequest, NextResponse } from 'next/server';
import {
  getClientIp,
  checkIpRateLimit,
  checkSharedRateLimit,
  createRateLimitResponse,
  EndpointTier,
  RATE_LIMIT_CONFIG,
} from '@/lib/security/rateLimit';

export const config = {
  matcher: [
    '/api/:path*',
    '/admin/:path*',
    '/teacher/:path*',
    '/student/:path*',
    '/parent/:path*',
    '/crm/:path*',
  ],
};

const SESSION_COOKIE_NAME = 'fa_session';
const CRM_SESSION_COOKIE_NAME = 'fa_crm_session';
const VALID_ROLES = new Set(['student', 'teacher', 'admin', 'parent']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

interface EdgeSessionPayload {
  userId: string;
  email: string;
  role: 'student' | 'teacher' | 'admin' | 'parent';
  exp: number;
  sv?: number;
  jti?: string;
}

const AUTH_EXEMPT_SESSION_CHECK = [
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/signup',
];

interface EdgeCrmSessionPayload {
  id: string;
  email: string;
  role: 'counselor';
  jti: string;
  exp: number;
}

function base64UrlToUint8Array(base64Url: string): Uint8Array | null {
  try {
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

const globalForEdgeSession = globalThis as unknown as {
  __fuzionEdgeEphemeralSecret?: string;
};

function getEdgeSessionSecret(): string | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  if (!globalForEdgeSession.__fuzionEdgeEphemeralSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    globalForEdgeSession.__fuzionEdgeEphemeralSecret = Array.from(bytes, (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
  }
  return globalForEdgeSession.__fuzionEdgeEphemeralSecret;
}

async function verifyHmacJsonTokenEdge<T extends Record<string, unknown>>(
  token?: string
): Promise<T | null> {
  if (!token || typeof token !== 'string') {
    return null;
  }

  const secret = getEdgeSessionSecret();
  if (!secret) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }

  const [encodedPayload, providedSig] = parts;
  const sigBytes = base64UrlToUint8Array(providedSig);
  const payloadBytes = base64UrlToUint8Array(encodedPayload);
  if (!sigBytes || !payloadBytes) {
    return null;
  }

  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const isValid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes.buffer as ArrayBuffer,
      encoder.encode(encodedPayload)
    );

    if (!isValid) {
      return null;
    }

    return JSON.parse(new TextDecoder().decode(payloadBytes)) as T;
  } catch {
    return null;
  }
}

async function isTokenRevokedEdge(jti?: string): Promise<boolean> {
  if (!jti) return true;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return process.env.NODE_ENV === 'production';
  }

  try {
    const nowIso = encodeURIComponent(new Date().toISOString());
    const res = await fetch(
      `${supabaseUrl}/rest/v1/revoked_sessions?jti=eq.${encodeURIComponent(jti)}&expires_at=gt.${nowIso}&select=jti&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        signal: AbortSignal.timeout(1200),
        cache: 'no-store',
      }
    );
    if (!res.ok) {
      return process.env.NODE_ENV === 'production';
    }
    const rows = (await res.json()) as unknown[];
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return process.env.NODE_ENV === 'production';
  }
}

async function isUserSessionActiveEdge(
  userId: string,
  email: string,
  tokenSv: number
): Promise<boolean> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return process.env.NODE_ENV !== 'production';
  }

  try {
    const filterParam = UUID_RE.test(userId.trim())
      ? `id=eq.${encodeURIComponent(userId.trim())}`
      : `email=eq.${encodeURIComponent(email.trim().toLowerCase())}`;
    const res = await fetch(
      `${supabaseUrl}/rest/v1/user_accounts?${filterParam}&select=status,session_version&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        signal: AbortSignal.timeout(1200),
        cache: 'no-store',
      }
    );
    if (!res.ok) {
      return process.env.NODE_ENV !== 'production';
    }
    const rows = (await res.json()) as Array<{ status?: string; session_version?: number }>;
    if (!Array.isArray(rows) || rows.length === 0) {
      return false;
    }
    const row = rows[0];
    if ((row.status || '').trim().toLowerCase() !== 'active') {
      return false;
    }
    const currentSv = typeof row.session_version === 'number' && Number.isFinite(row.session_version)
      ? row.session_version
      : 1;
    return tokenSv >= currentSv;
  } catch {
    return process.env.NODE_ENV !== 'production';
  }
}

function isAllowedMutationOrigin(req: NextRequest): boolean {
  const fetchSite = (req.headers.get('sec-fetch-site') || '').trim().toLowerCase();
  if (fetchSite === 'cross-site') {
    return false;
  }

  const allowedHosts = new Set<string>();
  if (req.nextUrl.host) allowedHosts.add(req.nextUrl.host.toLowerCase());
  const reqHostHeader = req.headers.get('host')?.trim();
  if (reqHostHeader) allowedHosts.add(reqHostHeader.toLowerCase());

  if (process.env.NEXT_PUBLIC_SITE_URL) {
    try {
      allowedHosts.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).host.toLowerCase());
    } catch {
      // ignore malformed URL
    }
  }
  if (process.env.VERCEL_URL) {
    const raw = process.env.VERCEL_URL.trim().replace(/^https?:\/\//i, '').split('/')[0];
    if (raw) allowedHosts.add(raw.toLowerCase());
  }
  if (process.env.NODE_ENV !== 'production') {
    allowedHosts.add('localhost:3000');
    allowedHosts.add('127.0.0.1:3000');
    allowedHosts.add('localhost');
    allowedHosts.add('127.0.0.1');
  }

  const isAllowedUrl = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl);
      if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
        return false;
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return false;
      }
      return allowedHosts.has(parsed.host.toLowerCase());
    } catch {
      return false;
    }
  };

  const origin = req.headers.get('origin')?.trim();
  if (origin) {
    return isAllowedUrl(origin);
  }

  const referer = req.headers.get('referer')?.trim();
  if (referer) {
    return isAllowedUrl(referer);
  }

  const hasSessionCookie =
    Boolean(req.cookies.get(SESSION_COOKIE_NAME)?.value) ||
    Boolean(req.cookies.get(CRM_SESSION_COOKIE_NAME)?.value);

  if (hasSessionCookie) {
    if (fetchSite === 'same-origin') {
      return true;
    }
    return process.env.NODE_ENV !== 'production' && fetchSite !== 'same-site';
  }

  return true;
}

async function verifySessionTokenEdge(token?: string): Promise<EdgeSessionPayload | null> {
  const parsed = await verifyHmacJsonTokenEdge<Partial<EdgeSessionPayload>>(token);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.userId !== 'string' ||
    !parsed.userId ||
    typeof parsed.email !== 'string' ||
    typeof parsed.role !== 'string' ||
    !VALID_ROLES.has(parsed.role) ||
    typeof parsed.jti !== 'string' ||
    parsed.jti.length < 8 ||
    typeof parsed.exp !== 'number' ||
    !Number.isFinite(parsed.exp) ||
    parsed.exp <= Date.now()
  ) {
    return null;
  }

  const tokenSv = typeof parsed.sv === 'number' && Number.isFinite(parsed.sv) ? parsed.sv : 0;
  const [revoked, userActive] = await Promise.all([
    isTokenRevokedEdge(parsed.jti),
    isUserSessionActiveEdge(parsed.userId, parsed.email, tokenSv),
  ]);

  if (revoked || !userActive) {
    return null;
  }
  return parsed as EdgeSessionPayload;
}

async function verifyCrmSessionTokenEdge(token?: string): Promise<EdgeCrmSessionPayload | null> {
  const parsed = await verifyHmacJsonTokenEdge<Partial<EdgeCrmSessionPayload>>(token);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.id !== 'string' ||
    !parsed.id ||
    typeof parsed.email !== 'string' ||
    !parsed.email ||
    parsed.role !== 'counselor' ||
    typeof parsed.jti !== 'string' ||
    parsed.jti.length < 8 ||
    typeof parsed.exp !== 'number' ||
    !Number.isFinite(parsed.exp) ||
    parsed.exp <= Date.now()
  ) {
    return null;
  }

  const revoked = await isTokenRevokedEdge(parsed.jti);
  if (revoked) {
    return null;
  }
  return parsed as EdgeCrmSessionPayload;
}

export async function middleware(req: NextRequest) {
  const pathname = req.nextUrl.pathname;

  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/teacher') ||
    pathname.startsWith('/student') ||
    pathname.startsWith('/parent') ||
    pathname.startsWith('/crm')
  ) {
    const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    const session = await verifySessionTokenEdge(token);

    if (pathname.startsWith('/admin')) {
      if (!session || session.role !== 'admin') {
        return NextResponse.redirect(new URL('/auth/admin/login', req.url));
      }
    } else if (pathname.startsWith('/teacher')) {
      if (!session || session.role !== 'teacher') {
        return NextResponse.redirect(new URL('/auth/teacher/login', req.url));
      }
    } else if (pathname.startsWith('/student')) {
      if (!session || session.role !== 'student') {
        return NextResponse.redirect(new URL('/auth/student/login', req.url));
      }
    } else if (pathname.startsWith('/parent')) {
      if (!session || session.role !== 'parent') {
        return NextResponse.redirect(new URL('/auth/parent/login', req.url));
      }
    } else if (pathname.startsWith('/crm')) {
      const crmToken = req.cookies.get(CRM_SESSION_COOKIE_NAME)?.value;
      const crmSession = await verifyCrmSessionTokenEdge(crmToken);
      const hasAdminAccess = session?.role === 'admin';
      if (!crmSession && !hasAdminAccess) {
        return NextResponse.redirect(new URL('/auth/crm/login', req.url));
      }
    }

    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    if (MUTATING_METHODS.has(req.method.toUpperCase()) && !isAllowedMutationOrigin(req)) {
      return NextResponse.json(
        { error: 'Forbidden: cross-site request origin blocked' },
        { status: 403 }
      );
    }

    const rawSessionToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (
      rawSessionToken &&
      !AUTH_EXEMPT_SESSION_CHECK.some((exemptPath) => pathname.startsWith(exemptPath))
    ) {
      const validSession = await verifySessionTokenEdge(rawSessionToken);
      if (!validSession) {
        const res = NextResponse.json(
          { error: 'Session expired or revoked. Please sign in again.' },
          { status: 401 }
        );
        res.cookies.set(SESSION_COOKIE_NAME, '', {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          secure: process.env.NODE_ENV === 'production',
          maxAge: 0,
        });
        return res;
      }
    }

    const rawCrmToken = req.cookies.get(CRM_SESSION_COOKIE_NAME)?.value;
    const isCrmLoginOrLogout =
      pathname === '/api/crm/auth' &&
      (req.method.toUpperCase() === 'POST' || req.method.toUpperCase() === 'DELETE');

    if (
      rawCrmToken &&
      !isCrmLoginOrLogout &&
      (pathname.startsWith('/api/crm/') || pathname.startsWith('/api/enquiries'))
    ) {
      const validCrmSession = await verifyCrmSessionTokenEdge(rawCrmToken);
      if (!validCrmSession) {
        const res = NextResponse.json(
          { error: 'CRM session expired or revoked. Please sign in again.' },
          { status: 401 }
        );
        res.cookies.set(CRM_SESSION_COOKIE_NAME, '', {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          secure: process.env.NODE_ENV === 'production',
          maxAge: 0,
        });
        return res;
      }
    }
  }

  // Determine endpoint tier
  let tier: EndpointTier = 'public';
  const methodUpper = req.method.toUpperCase();
  const hasAppSessionCookie = Boolean(req.cookies.get(SESSION_COOKIE_NAME)?.value);

  if (
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/crm/auth') ||
    (methodUpper === 'POST' &&
      !hasAppSessionCookie &&
      (pathname === '/api/users' || pathname === '/api/students'))
  ) {
    tier = 'auth';
  } else if (
    pathname.startsWith('/api/quizzes') ||
    pathname.startsWith('/api/homework') ||
    pathname.startsWith('/api/speaking-evaluate') ||
    pathname.startsWith('/api/parent/') ||
    pathname.startsWith('/api/student-activity') ||
    (pathname === '/api/enquiries' && methodUpper === 'POST' && !hasAppSessionCookie) ||
    pathname.endsWith('-upload')
  ) {
    tier = 'user';
  } else {
    tier = 'public';
  }

  const clientIp = getClientIp(req);
  const tierCfg = RATE_LIMIT_CONFIG[tier];
  const windowSec = Math.max(1, Math.ceil(tierCfg.windowMs / 1000));
  const sharedResult = await checkSharedRateLimit(`ip:${tier}:${clientIp}`, tierCfg.max, windowSec);

  if (sharedResult.ok) {
    if (!sharedResult.allowed) {
      return createRateLimitResponse(
        `Too many requests to ${tier} endpoints. Please wait ${sharedResult.retryAfterSeconds}s before retrying.`,
        tierCfg.max,
        0,
        sharedResult.retryAfterSeconds,
        sharedResult.retryAfterSeconds
      );
    }
    const res = NextResponse.next();
    res.headers.set('X-RateLimit-Limit', String(tierCfg.max));
    res.headers.set('X-RateLimit-Remaining', String(Math.max(0, tierCfg.max - sharedResult.currentHits)));
    res.headers.set('X-RateLimit-Reset', String(sharedResult.retryAfterSeconds));
    return res;
  }

  const result = checkIpRateLimit(clientIp, tier);

  if (!result.allowed) {
    return createRateLimitResponse(
      `Too many requests to ${tier} endpoints. Please wait ${result.retryAfterSeconds}s before retrying.`,
      result.limit,
      result.remaining,
      result.resetSeconds,
      result.retryAfterSeconds
    );
  }

  const res = NextResponse.next();
  res.headers.set('X-RateLimit-Limit', String(result.limit));
  res.headers.set('X-RateLimit-Remaining', String(result.remaining));
  res.headers.set('X-RateLimit-Reset', String(result.resetSeconds));

  return res;
}
