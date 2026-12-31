import { NextRequest, NextResponse } from 'next/server';
import {
  CRM_SESSION_COOKIE,
  extractCrmSessionCookieFromRequest,
  readCounselors,
  signCrmSessionToken,
  verifyActiveCrmActor,
  verifyCrmSessionToken,
} from '@/lib/crmAuth';
import { verifyPasswordHash } from '@/lib/security/password';
import {
  checkAccountBackoff,
  checkSharedRateLimit,
  recordAuthAttempt,
} from '@/lib/security/rateLimit';
import { revokeJtiPersistent } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { DEFAULT_ACADEMY_ID } from '@/lib/tenantContext';
import {
  checkAcademyServiceEnabled,
  formatAcademyBlockMessage,
} from '@/lib/academyAccessGuard';

export const dynamic = 'force-dynamic';

const CRM_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
// Constant-time dummy scrypt hash to prevent counselor email enumeration via response timing
const DUMMY_COUNSELOR_HASH =
  'scrypt$00000000000000000000000000000000$' + '0'.repeat(128);

export async function GET(req: NextRequest) {
  try {
    const actor = await verifyActiveCrmActor(req);
    return NextResponse.json(actor, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to read CRM session', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required.' },
        { status: 400 }
      );
    }

    if (password.length > 128) {
      return NextResponse.json(
        { error: 'Password exceeds maximum allowed length.' },
        { status: 400 }
      );
    }

    const backoffKey = `crm:${email}`;
    const sharedLimit = await checkSharedRateLimit(`crm-login:${email}`, 8, 900);
    if (sharedLimit.ok && !sharedLimit.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed sign-in attempts. Please wait ${sharedLimit.retryAfterSeconds}s before retrying.`,
          retryAfterSeconds: sharedLimit.retryAfterSeconds,
          rateLimited: true,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(sharedLimit.retryAfterSeconds) },
        }
      );
    }

    const backoffCheck = checkAccountBackoff(backoffKey);
    if (!backoffCheck.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed sign-in attempts. Please wait ${backoffCheck.retryAfterSeconds}s before retrying.`,
          retryAfterSeconds: backoffCheck.retryAfterSeconds,
          rateLimited: true,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(backoffCheck.retryAfterSeconds) },
        }
      );
    }

    const counselors = await readCounselors(true);
    const matched = counselors.find(
      (c) => c.email.trim().toLowerCase() === email
    );

    const passwordValid = verifyPasswordHash(
      password,
      matched?.passwordHash || DUMMY_COUNSELOR_HASH
    );

    if (!matched || !passwordValid) {
      recordAuthAttempt(backoffKey, false);
      return NextResponse.json(
        { error: 'Invalid counselor email or password.' },
        { status: 401 }
      );
    }

    const effectiveAcademyId = matched.academyId?.trim() || DEFAULT_ACADEMY_ID;
    const crmAccess = await checkAcademyServiceEnabled(effectiveAcademyId, 'ai_crm_enabled');
    if (!crmAccess.allowed) {
      if (crmAccess.reason === 'service_disabled') {
        return NextResponse.json(
          {
            error: `The Admissions CRM service is currently disabled${crmAccess.academyName ? ` for ${crmAccess.academyName}` : ''}. Please contact your administrator.`,
            code: 'SERVICE_DISABLED',
            reason: crmAccess.reason,
            service: 'ai_crm',
          },
          { status: 403 }
        );
      }
      return NextResponse.json(
        {
          error: formatAcademyBlockMessage(crmAccess.reason, crmAccess.academyName),
          code: 'ACADEMY_PAUSED',
          reason: crmAccess.reason,
        },
        { status: 403 }
      );
    }

    recordAuthAttempt(backoffKey, true);

    const token = signCrmSessionToken({
      id: matched.id,
      name: matched.name,
      email: matched.email,
      ...(matched.phone ? { phone: matched.phone } : {}),
      academyId: effectiveAcademyId,
      role: 'counselor',
    });

    const counselorPayload = {
      id: matched.id,
      name: matched.name,
      email: matched.email,
      ...(matched.phone ? { phone: matched.phone } : {}),
      role: 'counselor' as const,
    };

    const res = NextResponse.json({
      success: true,
      counselor: counselorPayload,
    });

    res.cookies.set(CRM_SESSION_COOKIE, token, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: CRM_COOKIE_MAX_AGE,
    });

    return res;
  } catch (err) {
    return safeErrorResponse(err, 'CRM authentication failed', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const rawToken = extractCrmSessionCookieFromRequest(req);
    const payload = verifyCrmSessionToken(rawToken);
    if (payload?.jti) {
      await revokeJtiPersistent(payload.jti, payload.exp);
    }

    const res = NextResponse.json({ success: true });
    res.cookies.set(CRM_SESSION_COOKIE, '', {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 0,
    });
    return res;
  } catch (err) {
    return safeErrorResponse(err, 'Failed to sign out of CRM', 500);
  }
}
