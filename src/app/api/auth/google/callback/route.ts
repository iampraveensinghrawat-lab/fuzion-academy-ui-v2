import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, signSessionToken } from '@/lib/security/session';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { resolveAcademyBySlugOrId } from '@/lib/tenantContext';
import { checkAcademyAccessById } from '@/lib/academyAccessGuard';
import {
  ensureActiveSqlAccount,
  exchangeGoogleAuthCode,
  fetchVerifiedGoogleProfile,
  getGoogleAuthRedirectUri,
  getOAuthFlowCookieDomain,
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_SIGNUP_COOKIE,
  resolveGoogleCallbackOrigin,
  safeTimingEqual,
  signGoogleSessionHandoffToken,
  signGoogleSignupToken,
  verifyGoogleOAuthState,
} from '@/lib/security/googleAuth';

export const dynamic = 'force-dynamic';

function clearStateCookie(res: NextResponse, cookieDomain?: string): NextResponse {
  res.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  });
  return res;
}

export async function GET(req: NextRequest) {
  const callbackOrigin = resolveGoogleCallbackOrigin(req);
  const code = req.nextUrl.searchParams.get('code')?.trim() || '';
  const stateParam = req.nextUrl.searchParams.get('state')?.trim() || '';
  const oauthErr = req.nextUrl.searchParams.get('error')?.trim() || '';
  const cookieNonce = req.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value?.trim() || '';

  const statePayload = verifyGoogleOAuthState(stateParam);
  const returnOrigin = statePayload?.returnOrigin || callbackOrigin;
  const cookieDomain = getOAuthFlowCookieDomain(returnOrigin);
  const fallbackRole = statePayload?.role || 'student';
  const fallbackIntent = statePayload?.intent || 'login';
  const stateAcademySlug = statePayload?.academySlug;
  const academyQuery = stateAcademySlug
    ? `&academy=${encodeURIComponent(stateAcademySlug)}`
    : '';

  if (oauthErr) {
    return clearStateCookie(
      NextResponse.redirect(
        `${returnOrigin}/auth/${fallbackRole}/${fallbackIntent}?google_error=cancelled${academyQuery}`
      ),
      cookieDomain
    );
  }

  if (
    !code ||
    !statePayload ||
    !cookieNonce ||
    !safeTimingEqual(statePayload.nonce, cookieNonce)
  ) {
    return clearStateCookie(
      NextResponse.redirect(
        `${returnOrigin}/auth/${fallbackRole}/${fallbackIntent}?google_error=invalid_state${academyQuery}`
      ),
      cookieDomain
    );
  }

  const { role, intent } = statePayload;

  try {
    const redirectUri = getGoogleAuthRedirectUri(callbackOrigin);
    const accessToken = await exchangeGoogleAuthCode(code, redirectUri);
    const profile = await fetchVerifiedGoogleProfile(accessToken);

    if (!profile) {
      return clearStateCookie(
        NextResponse.redirect(
          `${returnOrigin}/auth/${role}/${intent}?google_error=email_unverified${academyQuery}`
        ),
        cookieDomain
      );
    }

    const registry = await getCloudRegistry(true);
    let existing = registry.users.find(
      (u) => u.email.trim().toLowerCase() === profile.email
    );

    if (!existing && isSupabaseServerConfigured) {
      const { data: initialUaRows, error: uaErr } = await supabaseServer
        .from('user_accounts')
        .select('id, full_name, email, mobile, role, status, avatar_url, password_hash, session_version, academy_id')
        .ilike('email', profile.email)
        .limit(1);

      let uaRows = initialUaRows;
      if (uaErr && uaErr.message?.toLowerCase().includes('academy_id')) {
        const retry = await supabaseServer
          .from('user_accounts')
          .select('id, full_name, email, mobile, role, status, avatar_url, password_hash, session_version')
          .ilike('email', profile.email)
          .limit(1);
        uaRows = retry.data as typeof uaRows;
      }

      if (Array.isArray(uaRows) && uaRows.length > 0) {
        const row = uaRows[0] as Record<string, any>;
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
          academyId: row.academy_id || undefined,
        };
      }
    }

    // Existing account found
    if (existing) {
      if (existing.role !== role) {
        return clearStateCookie(
          NextResponse.redirect(
            `${returnOrigin}/auth/${role}/${intent}?google_error=wrong_role&actual_role=${encodeURIComponent(existing.role)}${academyQuery}`
          ),
          cookieDomain
        );
      }

      const statusLower = (existing.status || '').trim().toLowerCase();
      if (statusLower === 'pending_approval') {
        return clearStateCookie(
          NextResponse.redirect(
            `${returnOrigin}/auth/${role}/login?google_error=pending_approval${academyQuery}`
          ),
          cookieDomain
        );
      }
      if (statusLower !== 'active') {
        return clearStateCookie(
          NextResponse.redirect(
            `${returnOrigin}/auth/${role}/login?google_error=account_disabled${academyQuery}`
          ),
          cookieDomain
        );
      }

      const resolved = await resolveAcademyBySlugOrId({
        academyId: existing.academyId,
        academySlug: existing.academySlug,
      });

      if (stateAcademySlug) {
        const requestedAcademy = await resolveAcademyBySlugOrId({
          academySlug: stateAcademySlug,
        });
        if (requestedAcademy.academyId !== resolved.academyId) {
          return clearStateCookie(
            NextResponse.redirect(
              `${returnOrigin}/auth/${role}/${intent}?academy=${encodeURIComponent(stateAcademySlug)}&google_error=wrong_academy&actual_academy=${encodeURIComponent(resolved.academySlug)}`
            ),
            cookieDomain
          );
        }
      }

      const access = await checkAcademyAccessById(resolved.academyId);
      if (!access.allowed) {
        return clearStateCookie(
          NextResponse.redirect(
            `${returnOrigin}/portal-paused?academy=${encodeURIComponent(resolved.academySlug)}&reason=${encodeURIComponent(access.reason || 'paused')}`
          ),
          cookieDomain
        );
      }

      const { userId: authoritativeId, sessionVersion: authoritativeSv } =
        await ensureActiveSqlAccount({
          ...existing,
          academyId: resolved.academyId,
          academySlug: resolved.academySlug,
        });

      const sessionToken = signSessionToken({
        userId: authoritativeId,
        email: existing.email,
        role: existing.role,
        academyId: resolved.academyId,
        academySlug: resolved.academySlug,
        sv: authoritativeSv,
      });

      // Cross-subdomain login (e.g. wisdom.shineyourskill.com -> callback on shineyourskill.com):
      // hand off via short-lived signed token so fa_session stays strictly host-only per subdomain.
      if (returnOrigin !== callbackOrigin) {
        const handoffToken = signGoogleSessionHandoffToken({
          sessionToken,
          role,
          academySlug: resolved.academySlug,
        });
        const res = clearStateCookie(
          NextResponse.redirect(
            `${returnOrigin}/api/auth/google/handoff?token=${encodeURIComponent(handoffToken)}`
          ),
          cookieDomain
        );
        return res;
      }

      const res = clearStateCookie(
        NextResponse.redirect(
          `${returnOrigin}/auth/google/complete?role=${role}&academy=${encodeURIComponent(resolved.academySlug)}`
        ),
        cookieDomain
      );
      res.cookies.set(GOOGLE_SIGNUP_COOKIE, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
        ...(cookieDomain ? { domain: cookieDomain } : {}),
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
    if (stateAcademySlug) {
      const signupAcademy = await resolveAcademyBySlugOrId({
        academySlug: stateAcademySlug,
      });
      const signupAccess = await checkAcademyAccessById(signupAcademy.academyId);
      if (!signupAccess.allowed) {
        return clearStateCookie(
          NextResponse.redirect(
            `${returnOrigin}/portal-paused?academy=${encodeURIComponent(signupAcademy.academySlug)}&reason=${encodeURIComponent(signupAccess.reason || 'paused')}`
          ),
          cookieDomain
        );
      }
    }

    const signupToken = signGoogleSignupToken({
      email: profile.email,
      name: profile.name,
      picture: profile.picture,
      role,
      academySlug: stateAcademySlug,
    });

    const res = clearStateCookie(
      NextResponse.redirect(
        `${returnOrigin}/auth/${role}/signup?google=verified${academyQuery}`
      ),
      cookieDomain
    );
    res.cookies.set(GOOGLE_SIGNUP_COOKIE, signupToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 30,
      ...(cookieDomain ? { domain: cookieDomain } : {}),
    });
    return res;
  } catch {
    return clearStateCookie(
      NextResponse.redirect(
        `${returnOrigin}/auth/${role}/${intent}?google_error=oauth_failed${academyQuery}`
      ),
      cookieDomain
    );
  }
}
