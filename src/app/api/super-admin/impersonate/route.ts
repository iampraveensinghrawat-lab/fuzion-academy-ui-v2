import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import {
  extractSessionCookieFromRequest,
  revokeSessionTokenPersistent,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from '@/lib/security/session';
import { writeSuperAdminAuditLog } from '@/lib/saasPlatformStore';
import { safeErrorResponse } from '@/lib/security/errorHandler';

export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest) {
  try {
    const superAdmin = getSuperAdminSessionFromRequest(req);
    const rawToken = extractSessionCookieFromRequest(req);
    const session = verifySessionToken(rawToken);

    const actorEmail = superAdmin?.email || session?.impersonatedBy || null;
    if (!actorEmail) {
      return NextResponse.json(
        { error: 'No active impersonation or Super Admin session found.' },
        { status: 401 }
      );
    }

    if (rawToken) {
      await revokeSessionTokenPersistent(rawToken).catch(() => {});
    }

    await writeSuperAdminAuditLog({
      actorEmail,
      academyId: session?.academyId ?? null,
      action: 'END_IMPERSONATION',
      details: {
        slug: session?.academySlug ?? null,
        targetEmail: session?.email ?? null,
      },
    });

    const res = NextResponse.json({
      ok: true,
      redirectUrl: '/super-admin',
    });
    res.cookies.set(SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 0,
    });
    return res;
  } catch (err) {
    return safeErrorResponse(err, 'Failed to end impersonation session');
  }
}
