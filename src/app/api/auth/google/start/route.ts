import { NextRequest, NextResponse } from 'next/server';
import {
  ALLOWED_GOOGLE_ROLES,
  buildGoogleSignInUrl,
  createGoogleOAuthNonce,
  getOAuthFlowCookieDomain,
  GOOGLE_OAUTH_STATE_COOKIE,
  GoogleAuthIntent,
  GoogleAuthRole,
  isGoogleAuthConfigured,
  resolveAuthOrigin,
  resolveGoogleCallbackOrigin,
  signGoogleOAuthState,
} from '@/lib/security/googleAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestOrigin = resolveAuthOrigin(req);
  const callbackOrigin = resolveGoogleCallbackOrigin(req);
  const cookieDomain = getOAuthFlowCookieDomain(requestOrigin);
  const rawRole = req.nextUrl.searchParams.get('role')?.trim().toLowerCase() || 'student';
  const role: GoogleAuthRole = ALLOWED_GOOGLE_ROLES.has(rawRole as GoogleAuthRole)
    ? (rawRole as GoogleAuthRole)
    : 'student';
  const rawIntent = req.nextUrl.searchParams.get('intent')?.trim().toLowerCase() || 'login';
  const intent: GoogleAuthIntent = rawIntent === 'signup' ? 'signup' : 'login';
  const rawAcademy = req.nextUrl.searchParams.get('academy')?.trim().toLowerCase() || '';
  const academySlug = rawAcademy ? rawAcademy.slice(0, 80) : undefined;

  if (!isGoogleAuthConfigured()) {
    const academyQuery = academySlug ? `&academy=${encodeURIComponent(academySlug)}` : '';
    return NextResponse.redirect(
      `${requestOrigin}/auth/${role}/${intent}?google_error=not_configured${academyQuery}`
    );
  }

  const nonce = createGoogleOAuthNonce();
  const state = signGoogleOAuthState({
    role,
    intent,
    nonce,
    academySlug,
    returnOrigin: requestOrigin,
  });
  const authUrl = buildGoogleSignInUrl(callbackOrigin, state);

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, nonce, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  });
  return res;
}
