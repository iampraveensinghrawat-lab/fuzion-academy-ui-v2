import { NextRequest, NextResponse } from 'next/server';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeTimingEqual, verifyOAuthState } from '@/lib/security/oauthCrypto';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { upsertTeacherIntegration } from '@/lib/onlineClassesStore';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import {
  exchangeGoogleCodeForTokens,
  fetchGoogleUserProfile,
  OAUTH_STATE_COOKIE_NAME,
  resolveRequestOrigin,
  syncTeacherGoogleCalendar,
} from '@/lib/onlineClassesOAuthSync';

export const dynamic = 'force-dynamic';

function clearStateCookie(res: NextResponse) {
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}

export async function GET(req: NextRequest) {
  const origin = resolveRequestOrigin(req);
  if (!FEATURE_FLAGS.ONLINE_CLASSES_ENABLED) {
    return NextResponse.json({ error: 'Online Classes module is currently disabled.' }, { status: 404 });
  }

  const session = getSessionFromRequest(req);
  if (!session || (session.role !== 'teacher' && session.role !== 'admin')) {
    return clearStateCookie(NextResponse.redirect(`${origin}/auth/teacher/login`));
  }

  const returnBase =
    session.role === 'admin'
      ? `${origin}/admin/dashboard?tab=online-classes`
      : `${origin}/teacher/dashboard?section=online-classes`;

  const oauthError = req.nextUrl.searchParams.get('error');
  if (oauthError) {
    return clearStateCookie(NextResponse.redirect(`${returnBase}&oauth_error=google_denied`));
  }

  const code = req.nextUrl.searchParams.get('code')?.trim() || '';
  const stateParam = req.nextUrl.searchParams.get('state')?.trim() || '';
  const cookieNonce = req.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value?.trim() || '';

  const statePayload = verifyOAuthState(stateParam);
  if (
    !code ||
    !statePayload ||
    statePayload.provider !== 'google_meet' ||
    statePayload.userId !== session.userId ||
    !cookieNonce ||
    !safeTimingEqual(statePayload.nonce, cookieNonce)
  ) {
    return clearStateCookie(NextResponse.redirect(`${returnBase}&oauth_error=google_invalid_state`));
  }

  try {
    const redirectUri = `${origin}/api/online-classes/oauth/google/callback`;
    const tokens = await exchangeGoogleCodeForTokens(code, redirectUri);
    const profile = await fetchGoogleUserProfile(tokens.accessToken);

    const registry = await getCloudRegistry().catch(() => null);
    const userMatch = registry?.users.find(
      (u) => u.id === session.userId || u.email.toLowerCase() === session.email.toLowerCase()
    );

    const integration = await upsertTeacherIntegration({
      academyId: resolveSessionAcademyId(session),
      teacherId: session.userId,
      teacherEmail: session.email,
      teacherName: userMatch?.name || session.email,
      provider: 'google_meet',
      providerAccountId: profile.accountId,
      providerEmail: profile.email,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      tokenExpiresAt: tokens.expiresAt,
      scopes: tokens.scope,
      status: 'connected',
    });

    await syncTeacherGoogleCalendar(integration).catch(() => {});
    return clearStateCookie(NextResponse.redirect(`${returnBase}&oauth=google_connected`));
  } catch {
    return clearStateCookie(NextResponse.redirect(`${returnBase}&oauth_error=google_exchange_failed`));
  }
}
