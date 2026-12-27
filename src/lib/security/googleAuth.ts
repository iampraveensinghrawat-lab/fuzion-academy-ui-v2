import crypto from 'node:crypto';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import type { SyncedUserRecord } from '@/lib/serverSyncRegistry';

export type GoogleAuthRole = 'student' | 'teacher' | 'parent';
export type GoogleAuthIntent = 'login' | 'signup';

export const GOOGLE_OAUTH_STATE_COOKIE = 'fa_google_oauth_state';
export const GOOGLE_SIGNUP_COOKIE = 'fa_google_signup';
export const ALLOWED_GOOGLE_ROLES = new Set<GoogleAuthRole>(['student', 'teacher', 'parent']);

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const SIGNUP_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const SESSION_HANDOFF_TTL_MS = 60 * 1000; // 60 seconds
const STRICT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SAAS_PRIMARY_ORIGIN = 'https://shineyourskill.com';

export interface GoogleOAuthStatePayload {
  role: GoogleAuthRole;
  intent: GoogleAuthIntent;
  nonce: string;
  academySlug?: string;
  returnOrigin?: string;
  exp: number;
}

export interface GoogleSessionHandoffPayload {
  sessionToken: string;
  role: GoogleAuthRole;
  academySlug: string;
  purpose: 'google_session_handoff';
  exp: number;
}

export interface GoogleSignupTokenPayload {
  email: string;
  name: string;
  picture?: string;
  role: GoogleAuthRole;
  academySlug?: string;
  purpose: 'google_signup_verified';
  exp: number;
}

const globalForGoogleAuth = globalThis as unknown as {
  __fuzionGoogleAuthEphemeralSecret?: string;
};

function getSigningSecret(): string | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  if (!globalForGoogleAuth.__fuzionGoogleAuthEphemeralSecret) {
    globalForGoogleAuth.__fuzionGoogleAuthEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForGoogleAuth.__fuzionGoogleAuthEphemeralSecret;
}

function signPayload(domain: string, payload: Record<string, unknown>): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET environment variable is required in production.');
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', `${domain}:${secret}`)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedPayload<T>(domain: string, token?: unknown): T | null {
  if (typeof token !== 'string' || !token) return null;
  const secret = getSigningSecret();
  if (!secret) return null;

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [encoded, providedSig] = parts;

  try {
    const expected = crypto
      .createHmac('sha256', `${domain}:${secret}`)
      .update(encoded)
      .digest();
    const provided = Buffer.from(providedSig, 'base64url');
    if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
      return null;
    }
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function resolveAuthOrigin(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  try {
    const reqUrl = new URL(req.url);
    if (
      process.env.NODE_ENV !== 'production' ||
      reqUrl.hostname === 'localhost' ||
      reqUrl.hostname === '127.0.0.1'
    ) {
      return reqUrl.origin;
    }
    const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    if (forwardedHost) {
      const proto = forwardedProto === 'http' ? 'http' : 'https';
      return `${proto}://${forwardedHost}`;
    }
    return configured ? configured.replace(/\/+$/, '') : reqUrl.origin;
  } catch {
    return (configured || SAAS_PRIMARY_ORIGIN).replace(/\/+$/, '');
  }
}

export function isShineYourSkillOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    return (
      parsed.protocol === 'https:' &&
      (host === 'shineyourskill.com' || host.endsWith('.shineyourskill.com'))
    );
  } catch {
    return false;
  }
}

function isAllowedReturnOrigin(origin: string): boolean {
  if (!origin || typeof origin !== 'string') return false;
  const trimmed = origin.trim().replace(/\/+$/, '');
  return (
    isShineYourSkillOrigin(trimmed) ||
    trimmed.startsWith('http://localhost') ||
    trimmed.startsWith('http://127.0.0.1') ||
    trimmed.startsWith('https://fuzion-academy-ui-v2')
  );
}

export function resolveGoogleCallbackOrigin(req: Request): string {
  const reqOrigin = resolveAuthOrigin(req);
  if (isShineYourSkillOrigin(reqOrigin)) {
    return SAAS_PRIMARY_ORIGIN;
  }
  return reqOrigin;
}

export function getOAuthFlowCookieDomain(origin: string): string | undefined {
  return isShineYourSkillOrigin(origin) ? '.shineyourskill.com' : undefined;
}

export function getGoogleAuthRedirectUri(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/api/auth/google/callback`;
}

export function createGoogleOAuthNonce(): string {
  return crypto.randomBytes(16).toString('base64url');
}

export function signGoogleOAuthState(input: {
  role: GoogleAuthRole;
  intent: GoogleAuthIntent;
  nonce: string;
  academySlug?: string;
  returnOrigin?: string;
}): string {
  const academySlug =
    typeof input.academySlug === 'string' && input.academySlug.trim()
      ? input.academySlug.trim().toLowerCase().slice(0, 80)
      : undefined;
  const rawReturnOrigin =
    typeof input.returnOrigin === 'string'
      ? input.returnOrigin.trim().replace(/\/+$/, '')
      : '';
  const returnOrigin =
    rawReturnOrigin && isAllowedReturnOrigin(rawReturnOrigin) ? rawReturnOrigin : undefined;
  return signPayload('fuzion-google-state', {
    role: input.role,
    intent: input.intent,
    nonce: input.nonce,
    ...(academySlug ? { academySlug } : {}),
    ...(returnOrigin ? { returnOrigin } : {}),
    exp: Date.now() + OAUTH_STATE_TTL_MS,
  });
}

export function verifyGoogleOAuthState(token?: unknown): GoogleOAuthStatePayload | null {
  const parsed = verifySignedPayload<Partial<GoogleOAuthStatePayload>>(
    'fuzion-google-state',
    token
  );
  if (
    !parsed ||
    !parsed.role ||
    !ALLOWED_GOOGLE_ROLES.has(parsed.role) ||
    (parsed.intent !== 'login' && parsed.intent !== 'signup') ||
    typeof parsed.nonce !== 'string' ||
    parsed.nonce.length < 8 ||
    typeof parsed.exp !== 'number' ||
    !Number.isFinite(parsed.exp) ||
    parsed.exp <= Date.now()
  ) {
    return null;
  }
  const academySlug =
    typeof parsed.academySlug === 'string' && parsed.academySlug.trim()
      ? parsed.academySlug.trim().toLowerCase().slice(0, 80)
      : undefined;
  const rawReturnOrigin =
    typeof parsed.returnOrigin === 'string'
      ? parsed.returnOrigin.trim().replace(/\/+$/, '')
      : '';
  const returnOrigin =
    rawReturnOrigin && isAllowedReturnOrigin(rawReturnOrigin) ? rawReturnOrigin : undefined;
  return {
    role: parsed.role,
    intent: parsed.intent,
    nonce: parsed.nonce,
    ...(academySlug ? { academySlug } : {}),
    ...(returnOrigin ? { returnOrigin } : {}),
    exp: parsed.exp,
  };
}

export function signGoogleSessionHandoffToken(input: {
  sessionToken: string;
  role: GoogleAuthRole;
  academySlug: string;
}): string {
  const payload: GoogleSessionHandoffPayload = {
    sessionToken: input.sessionToken,
    role: input.role,
    academySlug: input.academySlug.trim().toLowerCase().slice(0, 80),
    purpose: 'google_session_handoff',
    exp: Date.now() + SESSION_HANDOFF_TTL_MS,
  };
  return signPayload('fuzion-google-handoff', payload as unknown as Record<string, unknown>);
}

export function verifyGoogleSessionHandoffToken(
  token: unknown
): { sessionToken: string; role: GoogleAuthRole; academySlug: string } | null {
  const parsed = verifySignedPayload<Partial<GoogleSessionHandoffPayload>>(
    'fuzion-google-handoff',
    token
  );
  if (
    !parsed ||
    parsed.purpose !== 'google_session_handoff' ||
    typeof parsed.sessionToken !== 'string' ||
    !parsed.sessionToken ||
    !parsed.role ||
    !ALLOWED_GOOGLE_ROLES.has(parsed.role) ||
    typeof parsed.academySlug !== 'string' ||
    !parsed.academySlug.trim() ||
    typeof parsed.exp !== 'number' ||
    !Number.isFinite(parsed.exp) ||
    parsed.exp <= Date.now()
  ) {
    return null;
  }
  return {
    sessionToken: parsed.sessionToken,
    role: parsed.role,
    academySlug: parsed.academySlug.trim().toLowerCase().slice(0, 80),
  };
}

export function signGoogleSignupToken(input: {
  email: string;
  name: string;
  picture?: string;
  role: GoogleAuthRole;
  academySlug?: string;
}): string {
  const academySlug =
    typeof input.academySlug === 'string' && input.academySlug.trim()
      ? input.academySlug.trim().toLowerCase().slice(0, 80)
      : undefined;
  const payload: GoogleSignupTokenPayload = {
    email: input.email.trim().toLowerCase(),
    name: input.name.trim().slice(0, 100),
    ...(input.picture ? { picture: input.picture.trim().slice(0, 500) } : {}),
    role: input.role,
    ...(academySlug ? { academySlug } : {}),
    purpose: 'google_signup_verified',
    exp: Date.now() + SIGNUP_TOKEN_TTL_MS,
  };
  return signPayload('fuzion-google-signup', payload as unknown as Record<string, unknown>);
}

export function verifyGoogleSignupToken(
  token: unknown,
  expectedEmail?: string,
  expectedRole?: GoogleAuthRole
): GoogleSignupTokenPayload | null {
  const parsed = verifySignedPayload<Partial<GoogleSignupTokenPayload>>(
    'fuzion-google-signup',
    token
  );
  if (
    !parsed ||
    parsed.purpose !== 'google_signup_verified' ||
    typeof parsed.email !== 'string' ||
    !STRICT_EMAIL_RE.test(parsed.email.trim().toLowerCase()) ||
    !parsed.role ||
    !ALLOWED_GOOGLE_ROLES.has(parsed.role) ||
    typeof parsed.exp !== 'number' ||
    !Number.isFinite(parsed.exp) ||
    parsed.exp <= Date.now()
  ) {
    return null;
  }

  const normalizedEmail = parsed.email.trim().toLowerCase();
  if (expectedEmail && normalizedEmail !== expectedEmail.trim().toLowerCase()) {
    return null;
  }
  if (expectedRole && parsed.role !== expectedRole) {
    return null;
  }

  const academySlug =
    typeof parsed.academySlug === 'string' && parsed.academySlug.trim()
      ? parsed.academySlug.trim().toLowerCase().slice(0, 80)
      : undefined;

  return {
    email: normalizedEmail,
    name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : normalizedEmail.split('@')[0],
    ...(typeof parsed.picture === 'string' && parsed.picture.trim() ? { picture: parsed.picture.trim() } : {}),
    role: parsed.role,
    ...(academySlug ? { academySlug } : {}),
    purpose: 'google_signup_verified',
    exp: parsed.exp,
  };
}

export function buildGoogleSignInUrl(origin: string, state: string): string {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const redirectUri = getGoogleAuthRedirectUri(origin);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleAuthCode(
  code: string,
  redirectUri: string
): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Google token exchange failed.');
  }
  return String(data.access_token);
}

export async function fetchVerifiedGoogleProfile(
  accessToken: string
): Promise<{ email: string; name: string; picture?: string } | null> {
  const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(6000),
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (data.email_verified !== true || !email || !STRICT_EMAIL_RE.test(email)) {
    return null;
  }
  const name =
    typeof data.name === 'string' && data.name.trim()
      ? data.name.trim().slice(0, 100)
      : email.split('@')[0];
  const picture =
    typeof data.picture === 'string' && data.picture.startsWith('https://')
      ? data.picture.trim().slice(0, 500)
      : undefined;
  return { email, name, picture };
}

function resolveAccountUuid(id: string | undefined, email: string): string {
  const trimmed = id?.trim() || '';
  if (UUID_RE.test(trimmed)) return trimmed.toLowerCase();
  const hex = crypto
    .createHash('sha256')
    .update(`fuzion-user:${email.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Ensures an active row exists in Postgres `public.user_accounts` so Edge `proxy.ts`
 * session_version & status checks always agree with the minted `fa_session` cookie.
 */
export async function ensureActiveSqlAccount(user: SyncedUserRecord): Promise<{
  userId: string;
  sessionVersion: number;
}> {
  const fallbackSv =
    typeof user.sessionVersion === 'number' &&
    Number.isFinite(user.sessionVersion) &&
    user.sessionVersion > 0
      ? user.sessionVersion
      : 1;
  const normalizedEmail = user.email.trim().toLowerCase();
  const candidateId = resolveAccountUuid(user.id, normalizedEmail);

  if (!isSupabaseServerConfigured) {
    return { userId: user.id || candidateId, sessionVersion: fallbackSv };
  }

  try {
    const { data: existingRows, error: lookupErr } = await supabaseServer
      .from('user_accounts')
      .select('id, status, session_version')
      .ilike('email', normalizedEmail)
      .limit(1);

    if (!lookupErr && Array.isArray(existingRows) && existingRows.length > 0) {
      const existing = existingRows[0];
      const existingId = String(existing.id || candidateId);
      const existingSv =
        typeof existing.session_version === 'number' &&
        Number.isFinite(existing.session_version) &&
        existing.session_version > 0
          ? existing.session_version
          : fallbackSv;

      if ((existing.status || '').trim().toLowerCase() !== 'active') {
        await supabaseServer
          .from('user_accounts')
          .update({ status: 'active' })
          .eq('id', existingId);
      }
      return { userId: existingId, sessionVersion: existingSv };
    }

    const baseUpsertRow = {
      id: candidateId,
      full_name: user.name || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      mobile: user.mobile || user.phone || null,
      password_hash: user.passwordHash || '',
      role: user.role,
      status: 'active',
      avatar_url: user.avatar || null,
      session_version: fallbackSv,
    };

    let { data: upsertedRows, error: upsertErr } = await supabaseServer
      .from('user_accounts')
      .upsert(
        [
          {
            ...baseUpsertRow,
            academy_id: user.academyId || '00000000-0000-4000-8000-000000000001',
          },
        ],
        { onConflict: 'email' }
      )
      .select('id, session_version')
      .limit(1);

    if (upsertErr && upsertErr.message?.toLowerCase().includes('academy_id')) {
      const retry = await supabaseServer
        .from('user_accounts')
        .upsert([baseUpsertRow], { onConflict: 'email' })
        .select('id, session_version')
        .limit(1);
      upsertedRows = retry.data;
      upsertErr = retry.error;
    }

    if (!upsertErr && Array.isArray(upsertedRows) && upsertedRows.length > 0) {
      const row = upsertedRows[0];
      const sv =
        typeof row.session_version === 'number' &&
        Number.isFinite(row.session_version) &&
        row.session_version > 0
          ? row.session_version
          : fallbackSv;
      return { userId: String(row.id || candidateId), sessionVersion: sv };
    }
  } catch {
    // Non-fatal fallback to registry ID
  }

  return { userId: user.id || candidateId, sessionVersion: fallbackSv };
}
