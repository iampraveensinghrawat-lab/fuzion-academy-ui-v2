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
    '/',
    '/c/:path*',
    '/level-test/:path*',
    '/auth/:path*',
    '/api/:path*',
    '/admin/:path*',
    '/super-admin/:path*',
    '/teacher/:path*',
    '/student/:path*',
    '/parent/:path*',
    '/crm/:path*',
  ],
};

const SAAS_ROOT_DOMAIN = 'shineyourskill.com';
const OWNER_SUBDOMAIN_HOST = `owner.${SAAS_ROOT_DOMAIN}`;
const RESERVED_SUBDOMAINS = new Set(['www', 'app', 'api', 'admin', 'owner', 'mail', 'smtp', 'cdn']);
const SUBDOMAIN_SLUG_ALIASES: Record<string, string> = {
  fuzion: 'fuzion-academy',
  wisdom: 'wisdom-academy',
};

function getNormalizedHost(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-host')?.split(',')[0] ||
    req.headers.get('host') ||
    req.nextUrl.host ||
    ''
  )
    .trim()
    .toLowerCase()
    .split(':')[0];
}

function resolveSubdomainSlug(req: NextRequest): string | null {
  const rawHost = getNormalizedHost(req);

  if (!rawHost.endsWith(`.${SAAS_ROOT_DOMAIN}`)) {
    return null;
  }

  const sub = rawHost.slice(0, -(SAAS_ROOT_DOMAIN.length + 1));
  if (!sub || sub.includes('.') || RESERVED_SUBDOMAINS.has(sub)) {
    return null;
  }
  if (!/^[a-z0-9-]+$/.test(sub)) {
    return null;
  }

  return SUBDOMAIN_SLUG_ALIASES[sub] || sub;
}

const SESSION_COOKIE_NAME = 'fa_session';
const CRM_SESSION_COOKIE_NAME = 'fa_crm_session';
const SUPER_ADMIN_COOKIE_NAME = 'fa_super_admin_session';
const VALID_ROLES = new Set(['student', 'teacher', 'admin', 'parent']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

interface EdgeSessionPayload {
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

interface EdgeSuperAdminPayload {
  email: string;
  role: 'super_admin';
  jti: string;
  exp: number;
}

const AUTH_EXEMPT_SESSION_CHECK = [
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/signup',
  '/api/auth/google/',
  '/api/online-classes/webhooks/',
  '/api/super-admin/',
  '/api/academies/',
];

interface EdgeCrmSessionPayload {
  id: string;
  email: string;
  role: 'counselor';
  academyId?: string;
  jti: string;
  exp: number;
}

const ACADEMY_ACCESS_EXEMPT_API_PATHS = [
  '/api/super-admin/',
  '/api/academies/',
  '/api/auth/logout',
  '/api/auth/login',
  '/api/auth/google/',
  '/api/auth/me',
  '/api/crm/auth',
  '/api/public/',
  '/api/online-classes/webhooks/',
];

type EdgeAcademyBlockReason =
  | 'paused'
  | 'portal_disabled'
  | 'subscription_expired'
  | 'archived';

interface EdgeAcademyFeatures {
  portal_access_enabled: boolean;
  ai_speaking_coach_enabled: boolean;
  games_library_enabled: boolean;
  parent_portal_enabled: boolean;
  online_classes_enabled: boolean;
  admissions_test_enabled: boolean;
  whatsapp_alerts_enabled: boolean;
  ai_crm_enabled: boolean;
  fee_collection_enabled: boolean;
  recorded_lectures_enabled: boolean;
  shared_pdf_library_enabled: boolean;
  pdf_uploader_enabled: boolean;
  html_game_uploader_enabled: boolean;
}

type EdgeAcademyAccessResult =
  | { status: 'allowed'; slug: string; features?: EdgeAcademyFeatures }
  | { status: 'blocked'; reason: EdgeAcademyBlockReason; slug: string; features?: EdgeAcademyFeatures }
  | { status: 'not_found' }
  | { status: 'error' };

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
  __fuzionEdgeSessionCache?: Map<string, { valid: boolean; expiresAt: number }>;
  __fuzionEdgeAcademyCache?: Map<string, { value: EdgeAcademyAccessResult; expiresAt: number }>;
};

const EDGE_VERIFY_CACHE_TTL_MS = 10_000;
const EDGE_VERIFY_CACHE_MAX = 1000;
const EDGE_ACADEMY_CACHE_TTL_MS = 5_000;
const EDGE_ACADEMY_CACHE_MAX = 500;
const EDGE_MS_PER_DAY = 86_400_000;

function getEdgeSessionCache(): Map<string, { valid: boolean; expiresAt: number }> {
  if (!globalForEdgeSession.__fuzionEdgeSessionCache) {
    globalForEdgeSession.__fuzionEdgeSessionCache = new Map();
  }
  return globalForEdgeSession.__fuzionEdgeSessionCache;
}

function setEdgeCacheEntry(key: string, valid: boolean): void {
  const cache = getEdgeSessionCache();
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= EDGE_VERIFY_CACHE_MAX) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, { valid, expiresAt: Date.now() + EDGE_VERIFY_CACHE_TTL_MS });
}

function getEdgeCacheEntry(key: string): boolean | null {
  const cache = getEdgeSessionCache();
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.valid;
}

function clearEdgeSessionCache(): void {
  if (globalForEdgeSession.__fuzionEdgeSessionCache) {
    globalForEdgeSession.__fuzionEdgeSessionCache.clear();
  }
  if (globalForEdgeSession.__fuzionEdgeAcademyCache) {
    globalForEdgeSession.__fuzionEdgeAcademyCache.clear();
  }
}

function getEdgeAcademyCache(): Map<
  string,
  { value: EdgeAcademyAccessResult; expiresAt: number }
> {
  if (!globalForEdgeSession.__fuzionEdgeAcademyCache) {
    globalForEdgeSession.__fuzionEdgeAcademyCache = new Map();
  }
  return globalForEdgeSession.__fuzionEdgeAcademyCache;
}

function getEdgeAcademyCacheEntry(key: string): EdgeAcademyAccessResult | null {
  const cache = getEdgeAcademyCache();
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setEdgeAcademyCacheEntry(key: string, value: EdgeAcademyAccessResult): void {
  const cache = getEdgeAcademyCache();
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= EDGE_ACADEMY_CACHE_MAX) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, { value, expiresAt: Date.now() + EDGE_ACADEMY_CACHE_TTL_MS });
}

async function fetchAcademyAccessEdge(lookup: {
  academyId?: string;
  slug?: string;
}): Promise<EdgeAcademyAccessResult> {
  const cleanId = lookup.academyId?.trim() || '';
  const cleanSlug = lookup.slug?.trim().toLowerCase() || '';
  if (!cleanId && !cleanSlug) {
    return { status: 'error' };
  }

  const cacheKey = cleanId ? `id:${cleanId}` : `slug:${cleanSlug}`;
  const cached = getEdgeAcademyCacheEntry(cacheKey);
  if (cached) {
    return cached;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return { status: 'error' };
  }

  const filter = cleanId
    ? `id=eq.${encodeURIComponent(cleanId)}`
    : `slug=eq.${encodeURIComponent(cleanSlug)}`;

  const acadRes = await fetchSupabaseEdgeJson<
    Array<{
      id?: string;
      slug?: string;
      name?: string;
      status?: string | null;
      deleted_at?: string | null;
      subscription_ends_at?: string | null;
      grace_period_days?: number | null;
    }>
  >(
    `${supabaseUrl}/rest/v1/academies?${filter}&select=id,slug,name,status,deleted_at,subscription_ends_at,grace_period_days&limit=1`,
    serviceRoleKey
  );

  if (!acadRes.ok) {
    return { status: 'error' };
  }

  const rows = Array.isArray(acadRes.data) ? acadRes.data : [];
  if (rows.length === 0 || !rows[0]?.id) {
    const result: EdgeAcademyAccessResult = { status: 'not_found' };
    setEdgeAcademyCacheEntry(cacheKey, result);
    return result;
  }

  const academyRow = rows[0];
  const resolvedId = String(academyRow.id);
  const resolvedSlug = String(academyRow.slug || cleanSlug || '');

  let features: EdgeAcademyFeatures | undefined;
  let flagsRes = await fetchSupabaseEdgeJson<Array<Record<string, unknown>>>(
    `${supabaseUrl}/rest/v1/academy_feature_flags?academy_id=eq.${encodeURIComponent(resolvedId)}&select=portal_access_enabled,ai_speaking_coach_enabled,games_library_enabled,parent_portal_enabled,online_classes_enabled,admissions_test_enabled,whatsapp_alerts_enabled,ai_crm_enabled,fee_collection_enabled,recorded_lectures_enabled,shared_pdf_library_enabled,pdf_uploader_enabled,html_game_uploader_enabled&limit=1`,
    serviceRoleKey
  );
  if (!flagsRes.ok) {
    flagsRes = await fetchSupabaseEdgeJson<Array<Record<string, unknown>>>(
      `${supabaseUrl}/rest/v1/academy_feature_flags?academy_id=eq.${encodeURIComponent(resolvedId)}&select=portal_access_enabled,ai_speaking_coach_enabled,games_library_enabled,parent_portal_enabled,online_classes_enabled,admissions_test_enabled,whatsapp_alerts_enabled,ai_crm_enabled,fee_collection_enabled,recorded_lectures_enabled,shared_pdf_library_enabled,pdf_uploader_enabled&limit=1`,
      serviceRoleKey
    );
  }
  if (!flagsRes.ok) {
    flagsRes = await fetchSupabaseEdgeJson<Array<Record<string, unknown>>>(
      `${supabaseUrl}/rest/v1/academy_feature_flags?academy_id=eq.${encodeURIComponent(resolvedId)}&select=portal_access_enabled,ai_speaking_coach_enabled,games_library_enabled,parent_portal_enabled,online_classes_enabled,admissions_test_enabled,whatsapp_alerts_enabled,ai_crm_enabled,fee_collection_enabled,recorded_lectures_enabled,shared_pdf_library_enabled&limit=1`,
      serviceRoleKey
    );
  }
  if (!flagsRes.ok) {
    flagsRes = await fetchSupabaseEdgeJson<Array<Record<string, unknown>>>(
      `${supabaseUrl}/rest/v1/academy_feature_flags?academy_id=eq.${encodeURIComponent(resolvedId)}&select=portal_access_enabled,ai_speaking_coach_enabled,games_library_enabled,parent_portal_enabled,online_classes_enabled,admissions_test_enabled,whatsapp_alerts_enabled,ai_crm_enabled,fee_collection_enabled,recorded_lectures_enabled&limit=1`,
      serviceRoleKey
    );
  }

  if (flagsRes.ok && Array.isArray(flagsRes.data) && flagsRes.data.length > 0) {
    const flagRow = flagsRes.data[0];
    features = {
      portal_access_enabled: flagRow.portal_access_enabled !== false,
      ai_speaking_coach_enabled: flagRow.ai_speaking_coach_enabled !== false,
      games_library_enabled: flagRow.games_library_enabled !== false,
      parent_portal_enabled: flagRow.parent_portal_enabled !== false,
      online_classes_enabled: flagRow.online_classes_enabled !== false,
      admissions_test_enabled: flagRow.admissions_test_enabled !== false,
      whatsapp_alerts_enabled: flagRow.whatsapp_alerts_enabled !== false,
      ai_crm_enabled: flagRow.ai_crm_enabled !== false,
      fee_collection_enabled: flagRow.fee_collection_enabled !== false,
      recorded_lectures_enabled: flagRow.recorded_lectures_enabled === true,
      shared_pdf_library_enabled: flagRow.shared_pdf_library_enabled !== false,
      pdf_uploader_enabled: flagRow.pdf_uploader_enabled !== false,
      html_game_uploader_enabled: flagRow.html_game_uploader_enabled === true,
    };
  }

  let blockReason: EdgeAcademyBlockReason | null = null;
  if (typeof academyRow.deleted_at === 'string' && academyRow.deleted_at.trim() !== '') {
    blockReason = 'archived';
  } else if ((academyRow.status || '').trim().toLowerCase() === 'paused') {
    blockReason = 'paused';
  } else if (features?.portal_access_enabled === false) {
    blockReason = 'portal_disabled';
  } else if (
    typeof academyRow.subscription_ends_at === 'string' &&
    academyRow.subscription_ends_at.trim() !== ''
  ) {
    const endMs = Date.parse(academyRow.subscription_ends_at.trim());
    if (!Number.isNaN(endMs)) {
      const graceDays =
        typeof academyRow.grace_period_days === 'number' &&
        Number.isFinite(academyRow.grace_period_days) &&
        academyRow.grace_period_days >= 0
          ? academyRow.grace_period_days
          : 5;
      if (Date.now() > endMs + graceDays * EDGE_MS_PER_DAY) {
        blockReason = 'subscription_expired';
      }
    }
  }

  const result: EdgeAcademyAccessResult = blockReason
    ? { status: 'blocked', reason: blockReason, slug: resolvedSlug, features }
    : { status: 'allowed', slug: resolvedSlug, features };

  setEdgeAcademyCacheEntry(cacheKey, result);
  if (resolvedId) {
    setEdgeAcademyCacheEntry(`id:${resolvedId}`, result);
  }
  if (resolvedSlug) {
    setEdgeAcademyCacheEntry(`slug:${resolvedSlug.toLowerCase()}`, result);
  }
  return result;
}

function redirectToPortalPaused(
  req: NextRequest,
  slug: string,
  reason: string,
  service?: string
): NextResponse {
  const pausedUrl = new URL('/portal-paused', req.url);
  if (slug) {
    pausedUrl.searchParams.set('academy', slug);
  }
  pausedUrl.searchParams.set('reason', reason);
  if (service) {
    pausedUrl.searchParams.set('service', service);
  }
  return NextResponse.redirect(pausedUrl);
}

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

async function fetchSupabaseEdgeJson<T>(url: string, serviceRoleKey: string): Promise<{ ok: true; data: T } | { ok: false }> {
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(4000),
        cache: 'no-store',
      });
      if (!res.ok) {
        if (res.status >= 500 && attempt === 0) continue;
        return { ok: false };
      }
      const data = (await res.json()) as T;
      return { ok: true, data };
    } catch {
      if (attempt === 0) continue;
      return { ok: false };
    }
  }
  return { ok: false };
}

async function checkTokenRevokedEdge(jti?: string): Promise<'active' | 'revoked' | 'error'> {
  if (!jti) return 'revoked';
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return process.env.NODE_ENV === 'production' ? 'error' : 'active';
  }

  const nowIso = encodeURIComponent(new Date().toISOString());
  const res = await fetchSupabaseEdgeJson<unknown[]>(
    `${supabaseUrl}/rest/v1/revoked_sessions?jti=eq.${encodeURIComponent(jti)}&expires_at=gt.${nowIso}&select=jti&limit=1`,
    serviceRoleKey
  );
  if (!res.ok) {
    return 'error';
  }
  return Array.isArray(res.data) && res.data.length > 0 ? 'revoked' : 'active';
}

async function checkUserSessionActiveEdge(
  userId: string,
  email: string,
  tokenSv: number
): Promise<'active' | 'inactive' | 'error'> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return process.env.NODE_ENV !== 'production' ? 'active' : 'error';
  }

  const cleanUserId = userId.trim();
  const cleanEmail = email.trim().toLowerCase();
  const primaryFilter = UUID_RE.test(cleanUserId)
    ? `id=eq.${encodeURIComponent(cleanUserId)}`
    : `email=eq.${encodeURIComponent(cleanEmail)}`;

  const res = await fetchSupabaseEdgeJson<Array<{ status?: string; session_version?: number }>>(
    `${supabaseUrl}/rest/v1/user_accounts?${primaryFilter}&select=status,session_version&limit=1`,
    serviceRoleKey
  );
  if (!res.ok) {
    return 'error';
  }

  let rows = Array.isArray(res.data) ? res.data : [];
  if (rows.length === 0 && UUID_RE.test(cleanUserId) && cleanEmail) {
    const fallbackRes = await fetchSupabaseEdgeJson<Array<{ status?: string; session_version?: number }>>(
      `${supabaseUrl}/rest/v1/user_accounts?email=eq.${encodeURIComponent(cleanEmail)}&select=status,session_version&limit=1`,
      serviceRoleKey
    );
    if (!fallbackRes.ok) {
      return 'error';
    }
    rows = Array.isArray(fallbackRes.data) ? fallbackRes.data : [];
  }

  if (rows.length === 0) {
    return 'inactive';
  }

  const row = rows[0];
  if ((row.status || '').trim().toLowerCase() !== 'active') {
    return 'inactive';
  }

  const currentSv =
    typeof row.session_version === 'number' && Number.isFinite(row.session_version)
      ? row.session_version
      : 1;
  const effectiveTokenSv = tokenSv <= 0 ? 1 : tokenSv;
  return effectiveTokenSv >= currentSv ? 'active' : 'inactive';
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
  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim().toLowerCase();
  if (forwardedHost) allowedHosts.add(forwardedHost);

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
      const hostLower = parsed.host.toLowerCase();
      const hostnameLower = hostLower.split(':')[0];
      if (
        hostnameLower === SAAS_ROOT_DOMAIN ||
        hostnameLower.endsWith(`.${SAAS_ROOT_DOMAIN}`)
      ) {
        return true;
      }
      return allowedHosts.has(hostLower);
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
    Boolean(req.cookies.get(CRM_SESSION_COOKIE_NAME)?.value) ||
    Boolean(req.cookies.get(SUPER_ADMIN_COOKIE_NAME)?.value);

  if (hasSessionCookie) {
    if (fetchSite === 'same-origin') {
      return true;
    }
    return process.env.NODE_ENV !== 'production' && fetchSite !== 'same-site';
  }

  return true;
}

type EdgeVerifyResult<T> =
  | { status: 'valid'; payload: T }
  | { status: 'invalid' }
  | { status: 'error'; payload: T };

async function verifySessionTokenEdge(
  token?: string
): Promise<EdgeVerifyResult<EdgeSessionPayload>> {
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
    return { status: 'invalid' };
  }

  const payload = parsed as EdgeSessionPayload;
  const tokenSv = typeof parsed.sv === 'number' && Number.isFinite(parsed.sv) ? parsed.sv : 0;
  const cacheKey = `app:${parsed.jti}:${parsed.userId}:${tokenSv}`;
  const cached = getEdgeCacheEntry(cacheKey);
  if (cached === true) {
    return { status: 'valid', payload };
  }

  const [revokedCheck, activeCheck] = await Promise.all([
    checkTokenRevokedEdge(parsed.jti),
    checkUserSessionActiveEdge(parsed.userId, parsed.email, tokenSv),
  ]);

  if (revokedCheck === 'revoked' || activeCheck === 'inactive') {
    return { status: 'invalid' };
  }
  if (revokedCheck === 'error' || activeCheck === 'error') {
    return { status: 'error', payload };
  }

  setEdgeCacheEntry(cacheKey, true);
  return { status: 'valid', payload };
}

async function verifyCrmSessionTokenEdge(
  token?: string
): Promise<EdgeVerifyResult<EdgeCrmSessionPayload>> {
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
    return { status: 'invalid' };
  }

  const payload = parsed as EdgeCrmSessionPayload;
  const cacheKey = `crm:${parsed.jti}:${parsed.id}`;
  const cached = getEdgeCacheEntry(cacheKey);
  if (cached === true) {
    return { status: 'valid', payload };
  }

  const revokedCheck = await checkTokenRevokedEdge(parsed.jti);
  if (revokedCheck === 'revoked') {
    return { status: 'invalid' };
  }
  if (revokedCheck === 'error') {
    return { status: 'error', payload };
  }

  setEdgeCacheEntry(cacheKey, true);
  return { status: 'valid', payload };
}

async function verifySuperAdminTokenEdge(
  token?: string
): Promise<EdgeVerifyResult<EdgeSuperAdminPayload>> {
  const secretOverride = process.env.SUPER_ADMIN_SESSION_SECRET?.trim();
  const parsed = await (async () => {
    if (!token || !secretOverride) {
      return verifyHmacJsonTokenEdge<Partial<EdgeSuperAdminPayload>>(token);
    }
    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const sigBytes = base64UrlToUint8Array(parts[1]);
    const payloadBytes = base64UrlToUint8Array(parts[0]);
    if (!sigBytes || !payloadBytes) return null;
    try {
      const encoder = new TextEncoder();
      const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secretOverride),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['verify']
      );
      const valid = await crypto.subtle.verify(
        'HMAC',
        key,
        sigBytes.buffer as ArrayBuffer,
        encoder.encode(parts[0])
      );
      if (!valid) return null;
      return JSON.parse(new TextDecoder().decode(payloadBytes)) as Partial<EdgeSuperAdminPayload>;
    } catch {
      return null;
    }
  })();

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    parsed.role !== 'super_admin' ||
    typeof parsed.email !== 'string' ||
    !parsed.email ||
    typeof parsed.jti !== 'string' ||
    parsed.jti.length < 8 ||
    typeof parsed.exp !== 'number' ||
    !Number.isFinite(parsed.exp) ||
    parsed.exp <= Date.now()
  ) {
    return { status: 'invalid' };
  }

  const payload = parsed as EdgeSuperAdminPayload;
  const cacheKey = `sa:${parsed.jti}:${parsed.email}`;
  const cached = getEdgeCacheEntry(cacheKey);
  if (cached === true) {
    return { status: 'valid', payload };
  }

  const revokedCheck = await checkTokenRevokedEdge(parsed.jti);
  if (revokedCheck === 'revoked') {
    return { status: 'invalid' };
  }
  if (revokedCheck === 'error') {
    return { status: 'error', payload };
  }

  setEdgeCacheEntry(cacheKey, true);
  return { status: 'valid', payload };
}

export async function proxy(req: NextRequest) {
  const pathname = req.nextUrl.pathname;
  const methodUpper = req.method.toUpperCase();

  // Private SaaS Owner subdomain: owner.shineyourskill.com -> /super-admin
  if (getNormalizedHost(req) === OWNER_SUBDOMAIN_HOST && pathname === '/') {
    const saToken = req.cookies.get(SUPER_ADMIN_COOKIE_NAME)?.value;
    const saCheck = await verifySuperAdminTokenEdge(saToken);
    const dest = saCheck.status === 'invalid' ? '/super-admin/login' : '/super-admin';
    return NextResponse.redirect(new URL(dest, req.url));
  }

  // Tenant subdomain routing on *.shineyourskill.com (keeps /c/[slug] working too)
  const subdomainSlug = resolveSubdomainSlug(req);
  const queryAcademySlug = req.nextUrl.searchParams.get('academy')?.trim().toLowerCase() || '';

  if (
    pathname.startsWith('/api/auth/logout') ||
    pathname.startsWith('/api/auth/reset-password') ||
    pathname.startsWith('/api/super-admin/auth') ||
    (MUTATING_METHODS.has(methodUpper) &&
      (pathname.startsWith('/api/users') ||
        pathname.startsWith('/api/crm/auth') ||
        pathname.startsWith('/api/crm/counselors') ||
        pathname.startsWith('/api/super-admin/academies') ||
        pathname.startsWith('/api/super-admin/payments')))
  ) {
    clearEdgeSessionCache();
  }

  if (subdomainSlug && pathname === '/') {
    const access = await fetchAcademyAccessEdge({ slug: subdomainSlug });
    if (access.status === 'blocked') {
      return redirectToPortalPaused(req, access.slug || subdomainSlug, access.reason);
    }
    return NextResponse.rewrite(new URL(`/c/${subdomainSlug}`, req.url));
  }

  // Public tenant entry: /c/<slug>
  if (pathname === '/c' || pathname.startsWith('/c/')) {
    const pathParts = pathname.split('/');
    const cSlug = pathParts[2]?.trim().toLowerCase() || '';
    if (cSlug) {
      const access = await fetchAcademyAccessEdge({ slug: cSlug });
      if (access.status === 'blocked') {
        return redirectToPortalPaused(req, access.slug || cSlug, access.reason);
      }
    }
    return NextResponse.next();
  }

  // Public tenant entry: /level-test
  if (pathname === '/level-test' || pathname.startsWith('/level-test/')) {
    const targetSlug = queryAcademySlug || subdomainSlug || '';
    if (targetSlug) {
      const access = await fetchAcademyAccessEdge({ slug: targetSlug });
      if (access.status === 'blocked') {
        return redirectToPortalPaused(req, access.slug || targetSlug, access.reason);
      }
      if (access.status === 'allowed' && access.features?.admissions_test_enabled === false) {
        return redirectToPortalPaused(
          req,
          access.slug || targetSlug,
          'service_disabled',
          'admissions_test'
        );
      }
    }
    return NextResponse.next();
  }

  // Public tenant entry: /auth/*
  if (pathname === '/auth' || pathname.startsWith('/auth/')) {
    const targetSlug = queryAcademySlug || subdomainSlug || '';
    if (targetSlug) {
      const access = await fetchAcademyAccessEdge({ slug: targetSlug });
      if (access.status === 'blocked') {
        return redirectToPortalPaused(req, access.slug || targetSlug, access.reason);
      }
    }
    if (subdomainSlug && !req.nextUrl.searchParams.has('academy')) {
      const target = req.nextUrl.clone();
      target.searchParams.set('academy', subdomainSlug);
      return NextResponse.rewrite(target);
    }
    return NextResponse.next();
  }

  // Root on apex/other hosts passes through
  if (pathname === '/') {
    return NextResponse.next();
  }

  // Dedicated isolated Super Admin (SaaS Owner) portal — never shares Academy Admin cookie
  if (pathname.startsWith('/super-admin')) {
    if (pathname === '/super-admin/login' || pathname.startsWith('/super-admin/login/')) {
      return NextResponse.next();
    }
    const saToken = req.cookies.get(SUPER_ADMIN_COOKIE_NAME)?.value;
    const saCheck = await verifySuperAdminTokenEdge(saToken);
    if (saCheck.status === 'invalid') {
      return NextResponse.redirect(new URL('/super-admin/login', req.url));
    }
    return NextResponse.next();
  }

  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/teacher') ||
    pathname.startsWith('/student') ||
    pathname.startsWith('/parent') ||
    pathname.startsWith('/crm')
  ) {
    const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    const sessionCheck = await verifySessionTokenEdge(token);
    const session = sessionCheck.status === 'invalid' ? null : sessionCheck.payload;

    let crmSession: EdgeCrmSessionPayload | null = null;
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
      const crmCheck = await verifyCrmSessionTokenEdge(crmToken);
      crmSession = crmCheck.status === 'invalid' ? null : crmCheck.payload;
      const hasAdminAccess = session?.role === 'admin';
      if (!crmSession && !hasAdminAccess) {
        return NextResponse.redirect(new URL('/auth/crm/login', req.url));
      }
    }

    if (!session?.impersonatedBy) {
      const targetAcademyId = pathname.startsWith('/crm')
        ? crmSession?.academyId || session?.academyId
        : session?.academyId;
      if (targetAcademyId) {
        const access = await fetchAcademyAccessEdge({ academyId: targetAcademyId });
        if (access.status === 'blocked') {
          return redirectToPortalPaused(
            req,
            access.slug || session?.academySlug || '',
            access.reason
          );
        }
        if (access.status === 'allowed' && access.features) {
          if (
            pathname.startsWith('/parent') &&
            access.features.parent_portal_enabled === false
          ) {
            return redirectToPortalPaused(
              req,
              access.slug || session?.academySlug || '',
              'service_disabled',
              'parent_portal'
            );
          }
          if (
            pathname.startsWith('/crm') &&
            access.features.ai_crm_enabled === false
          ) {
            return redirectToPortalPaused(
              req,
              access.slug || session?.academySlug || '',
              'service_disabled',
              'ai_crm'
            );
          }
        }
      }
    }

    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    if (
      MUTATING_METHODS.has(methodUpper) &&
      !pathname.startsWith('/api/online-classes/webhooks/') &&
      !isAllowedMutationOrigin(req)
    ) {
      return NextResponse.json(
        { error: 'Forbidden: cross-site request origin blocked' },
        { status: 403 }
      );
    }

    let verifiedApiSession: EdgeSessionPayload | null = null;
    let verifiedApiCrmSession: EdgeCrmSessionPayload | null = null;

    const rawSessionToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (
      rawSessionToken &&
      !AUTH_EXEMPT_SESSION_CHECK.some((exemptPath) => pathname.startsWith(exemptPath))
    ) {
      const sessionCheck = await verifySessionTokenEdge(rawSessionToken);
      if (sessionCheck.status === 'invalid') {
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
      if (sessionCheck.status === 'error') {
        return NextResponse.json(
          { error: 'Temporary session verification timeout. Please retry.' },
          { status: 503 }
        );
      }
      verifiedApiSession = sessionCheck.payload;
    }

    const rawCrmToken = req.cookies.get(CRM_SESSION_COOKIE_NAME)?.value;
    const isCrmLoginOrLogout =
      pathname === '/api/crm/auth' &&
      (methodUpper === 'POST' || methodUpper === 'DELETE');

    if (
      rawCrmToken &&
      !isCrmLoginOrLogout &&
      (pathname.startsWith('/api/crm/') || pathname.startsWith('/api/enquiries'))
    ) {
      const crmCheck = await verifyCrmSessionTokenEdge(rawCrmToken);
      if (crmCheck.status === 'invalid') {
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
      if (crmCheck.status === 'error') {
        return NextResponse.json(
          { error: 'Temporary CRM session verification timeout. Please retry.' },
          { status: 503 }
        );
      }
      verifiedApiCrmSession = crmCheck.payload;
    }

    const isAcademyExemptApi = ACADEMY_ACCESS_EXEMPT_API_PATHS.some((exemptPath) =>
      pathname.startsWith(exemptPath)
    );
    if (
      !isAcademyExemptApi &&
      (verifiedApiSession || verifiedApiCrmSession) &&
      !verifiedApiSession?.impersonatedBy
    ) {
      const apiAcademyId =
        verifiedApiCrmSession?.academyId || verifiedApiSession?.academyId;
      if (apiAcademyId) {
        const access = await fetchAcademyAccessEdge({ academyId: apiAcademyId });
        if (access.status === 'blocked') {
          return NextResponse.json(
            {
              error: 'This coaching center portal is currently paused or unavailable.',
              code: 'ACADEMY_PAUSED',
              reason: access.reason,
            },
            { status: 403 }
          );
        }
        if (access.status === 'allowed' && access.features) {
          let disabledService: string | null = null;
          if (
            (pathname.startsWith('/api/games') || pathname.startsWith('/api/game-runner')) &&
            access.features.games_library_enabled === false
          ) {
            disabledService = 'games_library';
          } else if (
            pathname.startsWith('/api/online-classes/') &&
            !pathname.startsWith('/api/online-classes/webhooks/') &&
            access.features.online_classes_enabled === false
          ) {
            disabledService = 'online_classes';
          } else if (
            pathname.startsWith('/api/lectures') &&
            access.features.recorded_lectures_enabled === false
          ) {
            disabledService = 'recorded_lectures';
          } else if (
            pathname.startsWith('/api/fees/') &&
            access.features.fee_collection_enabled === false
          ) {
            disabledService = 'fee_collection';
          } else if (
            (pathname.startsWith('/api/crm/') || pathname.startsWith('/api/enquiries')) &&
            access.features.ai_crm_enabled === false
          ) {
            disabledService = 'ai_crm';
          } else if (
            pathname.startsWith('/api/speaking-evaluate') &&
            access.features.ai_speaking_coach_enabled === false
          ) {
            disabledService = 'ai_speaking_coach';
          } else if (
            pathname.startsWith('/api/parent/') &&
            access.features.parent_portal_enabled === false
          ) {
            disabledService = 'parent_portal';
          }

          if (disabledService) {
            return NextResponse.json(
              {
                error: 'This service is currently disabled for your coaching center.',
                code: 'SERVICE_DISABLED',
                service: disabledService,
              },
              { status: 403 }
            );
          }
        }
      }
    }
  }

  // Determine endpoint tier
  let tier: EndpointTier = 'public';
  const hasAppSessionCookie = Boolean(req.cookies.get(SESSION_COOKIE_NAME)?.value);

  if (
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/crm/auth') ||
    pathname.startsWith('/api/super-admin/auth') ||
    (methodUpper === 'POST' &&
      !hasAppSessionCookie &&
      (pathname === '/api/users' || pathname === '/api/students'))
  ) {
    tier = 'auth';
  } else if (
    pathname.startsWith('/api/admin/') ||
    pathname.startsWith('/api/fees/') ||
    pathname.startsWith('/api/lectures') ||
    pathname.startsWith('/api/super-admin/') ||
    pathname.startsWith('/api/quizzes') ||
    pathname.startsWith('/api/homework') ||
    pathname.startsWith('/api/speaking-evaluate') ||
    pathname.startsWith('/api/parent/') ||
    pathname.startsWith('/api/student-activity') ||
    pathname.startsWith('/api/online-classes/') ||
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
