import { NextRequest, NextResponse } from 'next/server';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { getSessionFromRequest } from '@/lib/security/session';
import { createOAuthNonce, signOAuthState } from '@/lib/security/oauthCrypto';
import {
  buildZoomAuthUrl,
  isZoomOAuthConfigured,
  OAUTH_STATE_COOKIE_NAME,
  resolveRequestOrigin,
} from '@/lib/onlineClassesOAuthSync';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!FEATURE_FLAGS.ONLINE_CLASSES_ENABLED) {
    return NextResponse.json({ error: 'Online Classes module is currently disabled.' }, { status: 404 });
  }
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.redirect(new URL('/auth/teacher/login', req.url));
  }
  if (session.role !== 'teacher' && session.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden: staff access required' }, { status: 403 });
  }

  const origin = resolveRequestOrigin(req);
  const returnPath =
    session.role === 'admin'
      ? `${origin}/admin/dashboard?tab=online-classes`
      : `${origin}/teacher/dashboard?section=online-classes`;

  if (!isZoomOAuthConfigured()) {
    return NextResponse.redirect(`${returnPath}&oauth_error=zoom_not_configured`);
  }

  const nonce = createOAuthNonce();
  const state = signOAuthState({
    userId: session.userId,
    email: session.email,
    role: session.role,
    provider: 'zoom',
    nonce,
  });

  const authUrl = buildZoomAuthUrl(origin, state);
  const res = NextResponse.redirect(authUrl);
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, nonce, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  });
  return res;
}
