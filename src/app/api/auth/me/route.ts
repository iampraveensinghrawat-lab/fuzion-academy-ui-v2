import { NextResponse } from 'next/server';
import {
  getSessionFromRequest,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from '@/lib/security/session';
import { getCloudRegistry, sanitizeUserRecord } from '@/lib/serverSyncRegistry';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { resolveAcademyBySlugOrId } from '@/lib/tenantContext';
import {
  checkAcademyAccessById,
  formatAcademyBlockMessage,
} from '@/lib/academyAccessGuard';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const registry = await getCloudRegistry(true);
    const matched = registry.users.find(
      (u) =>
        (u.id === session.userId ||
          u.email.trim().toLowerCase() === session.email.trim().toLowerCase()) &&
        u.role === session.role
    );

    if (!matched) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const resolved = session.impersonatedBy
      ? await resolveAcademyBySlugOrId({
          academyId: session.academyId || matched.academyId,
          academySlug: session.academySlug || matched.academySlug,
        })
      : await resolveAcademyBySlugOrId({
          academyId: matched.academyId || session.academyId,
          academySlug: matched.academySlug || session.academySlug,
        });

    if (!session.impersonatedBy) {
      const access = await checkAcademyAccessById(resolved.academyId);
      if (!access.allowed) {
        const blockedRes = NextResponse.json(
          {
            authenticated: false,
            code: 'ACADEMY_PAUSED',
            reason: access.reason,
            academySlug: resolved.academySlug,
            error: formatAcademyBlockMessage(access.reason, access.academyName),
          },
          { status: 403, headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
        blockedRes.cookies.set(SESSION_COOKIE_NAME, '', {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          secure: process.env.NODE_ENV === 'production',
          maxAge: 0,
        });
        return blockedRes;
      }
    }

    const res = NextResponse.json(
      {
        authenticated: true,
        user: {
          ...sanitizeUserRecord(matched),
          academyId: resolved.academyId,
          academySlug: resolved.academySlug,
          courseDurationMonths: matched.courseDurationMonths ?? 3,
          enrolledAt: matched.enrolledAt,
          certificateReleased: Boolean(matched.certificateReleased),
          certificateReleasedBy: matched.certificateReleasedBy,
          certificateReleasedAt: matched.certificateReleasedAt,
        },
        impersonation: session.impersonatedBy
          ? {
              actorEmail: session.impersonatedBy,
              expiresAt: session.exp,
            }
          : null,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );

    // Self-heal stale 7-day cookies that are missing or out-of-sync on academyId/academySlug
    if (
      !session.impersonatedBy &&
      resolved.academyId &&
      resolved.academySlug &&
      (session.academyId !== resolved.academyId || session.academySlug !== resolved.academySlug)
    ) {
      const refreshedToken = signSessionToken({
        userId: matched.id || session.userId,
        email: matched.email,
        role: matched.role,
        academyId: resolved.academyId,
        academySlug: resolved.academySlug,
        sv: matched.sessionVersion || session.sv || 1,
      });
      res.cookies.set(SESSION_COOKIE_NAME, refreshedToken, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 7,
      });
    }

    return res;
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to read current session', 500);
  }
}
