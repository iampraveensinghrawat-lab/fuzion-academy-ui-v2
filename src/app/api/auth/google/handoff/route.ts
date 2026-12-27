import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/security/session';
import {
  getOAuthFlowCookieDomain,
  GOOGLE_SIGNUP_COOKIE,
  resolveAuthOrigin,
  verifyGoogleSessionHandoffToken,
} from '@/lib/security/googleAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestOrigin = resolveAuthOrigin(req);
  const cookieDomain = getOAuthFlowCookieDomain(requestOrigin);
  const token = req.nextUrl.searchParams.get('token')?.trim() || '';

  const payload = verifyGoogleSessionHandoffToken(token);
  if (!payload) {
    return NextResponse.redirect(`${requestOrigin}/auth/student/login?google_error=invalid_state`);
  }

  const res = NextResponse.redirect(
    `${requestOrigin}/auth/google/complete?role=${encodeURIComponent(payload.role)}&academy=${encodeURIComponent(payload.academySlug)}`
  );

  // Set host-only fa_session cookie strictly on this academy subdomain
  res.cookies.set(SESSION_COOKIE_NAME, payload.sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });

  // Clear short-lived signup verification cookie on both host and shared domain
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
