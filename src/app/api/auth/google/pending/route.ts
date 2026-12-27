import { NextRequest, NextResponse } from 'next/server';
import {
  ALLOWED_GOOGLE_ROLES,
  getGoogleAuthRedirectUri,
  getOAuthFlowCookieDomain,
  GOOGLE_SIGNUP_COOKIE,
  GoogleAuthRole,
  isGoogleAuthConfigured,
  resolveAuthOrigin,
  resolveGoogleCallbackOrigin,
  verifyGoogleSignupToken,
} from '@/lib/security/googleAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const callbackOrigin = resolveGoogleCallbackOrigin(req);
  const rawRole = req.nextUrl.searchParams.get('role')?.trim().toLowerCase() || '';
  const expectedRole = ALLOWED_GOOGLE_ROLES.has(rawRole as GoogleAuthRole)
    ? (rawRole as GoogleAuthRole)
    : undefined;

  const configured = isGoogleAuthConfigured();
  const redirectUri = getGoogleAuthRedirectUri(callbackOrigin);

  const rawCookie = req.cookies.get(GOOGLE_SIGNUP_COOKIE)?.value;
  const payload = verifyGoogleSignupToken(rawCookie, undefined, expectedRole);

  if (!payload) {
    return NextResponse.json(
      { verified: false, configured, redirectUri },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }

  return NextResponse.json(
    {
      verified: true,
      configured,
      redirectUri,
      email: payload.email,
      name: payload.name,
      picture: payload.picture || null,
      role: payload.role,
      academySlug: payload.academySlug || null,
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}

export async function DELETE(req: NextRequest) {
  const cookieDomain = getOAuthFlowCookieDomain(resolveAuthOrigin(req));
  const res = NextResponse.json({ success: true });
  res.cookies.set(GOOGLE_SIGNUP_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  if (cookieDomain) {
    res.cookies.set(GOOGLE_SIGNUP_COOKIE, '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 0,
      domain: cookieDomain,
    });
  }
  return res;
}
