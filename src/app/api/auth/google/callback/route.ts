import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, signSessionToken } from '@/lib/security/session';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import {
  ensureActiveSqlAccount,
  exchangeGoogleAuthCode,
  fetchVerifiedGoogleProfile,
  getGoogleAuthRedirectUri,
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_SIGNUP_COOKIE,
  resolveAuthOrigin,
  safeTimingEqual,
  signGoogleSignupToken,
  verifyGoogleOAuthState,
} from '@/lib/security/googleAuth';

export const dynamic = 'force-dynamic';

function clearStateCookie(res: NextResponse): NextResponse {
  res.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}

export async function GET(req: NextRequest) {
  const origin = resolveAuthOrigin(req);
  const code = req.nextUrl.searchParams.get('code')?.trim() || '';
  const stateParam = req.nextUrl.searchParams.get('state')?.trim() || '';
  const oauthErr = req.nextUrl.searchParams.get('error')?.trim() || '';
  const cookieNonce = req.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value?.trim() || '';

  const statePayload = verifyGoogleOAuthState(stateParam);
  const fallbackRole = statePayload?.role || 'student';
  const fallbackIntent = statePayload?.intent || 'login';

  if (oauthErr) {
    return clearStateCookie(
      NextResponse.redirect(`${origin}/auth/${fallbackRole}/${fallbackIntent}?google_error=cancelled`)
    );
  }

  if (
    !code ||
    !statePayload ||
    !cookieNonce ||
    !safeTimingEqual(statePayload.nonce, cookieNonce)
  ) {
    return clearStateCookie(
      NextResponse.redirect(`${origin}/auth/${fallbackRole}/${fallbackIntent}?google_error=invalid_state`)
    );
  }

  const { role, intent } = statePayload;

  try {
    const redirectUri = getGoogleAuthRedirectUri(origin);
    const accessToken = await exchangeGoogleAuthCode(code, redirectUri);
    const profile = await fetchVerifiedGoogleProfile(accessToken);

    if (!profile) {
      return clearStateCookie(
        NextResponse.redirect(`${origin}/auth/${role}/${intent}?google_error=email_unverified`)
      );
    }

    const registry = await getCloudRegistry(true);
    let existing = registry.users.find(
      (u) => u.email.trim().toLowerCase() === profile.email
    );

    if (!existing && isSupabaseServerConfigured) {
      const { data: uaRows } = await supabaseServer
        .from('user_accounts')
        .select('id, full_name, email, mobile, role, status, avatar_url, password_hash, session_version')
        .ilike('email', profile.email)
        .limit(1);
      if (Array.isArray(uaRows) && uaRows.length > 0) {
        const row = uaRows[0];
        existing = {
          id: String(row.id),
          name: row.full_name || row.email,
          email: String(row.email).trim().toLowerCase(),
          mobile: row.mobile ?? undefined,
          role: row.role,
          status: row.status || 'active',
          avatar: row.avatar_url ?? undefined,
          passwordHash: row.password_hash || undefined,
          sessionVersion: typeof row.session_version === 'number' ? row.session_version : 1,
        };
      }
    }

    // Existing account found
    if (existing) {
      if (existing.role !== role) {
        return clearStateCookie(
          NextResponse.redirect(
            `${origin}/auth/${role}/${intent}?google_error=wrong_role&actual_role=${encodeURIComponent(existing.role)}`
          )
        );
      }

      const statusLower = (existing.status || '').trim().toLowerCase();
      if (statusLower === 'pending_approval') {
        return clearStateCookie(
          NextResponse.redirect(`${origin}/auth/${role}/login?google_error=pending_approval`)
        );
      }
      if (statusLower !== 'active') {
        return clearStateCookie(
          NextResponse.redirect(`${origin}/auth/${role}/login?google_error=account_disabled`)
        );
      }

      const { userId: authoritativeId, sessionVersion: authoritativeSv } =
        await ensureActiveSqlAccount(existing);

      const sessionToken = signSessionToken({
        userId: authoritativeId,
        email: existing.email,
        role: existing.role,
        sv: authoritativeSv,
      });

      const res = clearStateCookie(
        NextResponse.redirect(`${origin}/auth/google/complete?role=${role}`)
      );
      res.cookies.set(GOOGLE_SIGNUP_COOKIE, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
      });
      res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }

    // New user: issue signed 30-minute Google signup verification cookie
    const signupToken = signGoogleSignupToken({
      email: profile.email,
      name: profile.name,
      picture: profile.picture,
      role,
    });

    const res = clearStateCookie(
      NextResponse.redirect(`${origin}/auth/${role}/signup?google=verified`)
    );
    res.cookies.set(GOOGLE_SIGNUP_COOKIE, signupToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 30,
    });
    return res;
  } catch {
    return clearStateCookie(
      NextResponse.redirect(`${origin}/auth/${role}/${intent}?google_error=oauth_failed`)
    );
  }
}
