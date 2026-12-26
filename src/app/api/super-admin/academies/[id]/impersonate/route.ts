import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getAcademyById } from '@/lib/academiesStore';
import {
  getCloudRegistry,
  sanitizeUserRecord,
  type SyncedUserRecord,
} from '@/lib/serverSyncRegistry';
import { isSameAcademy } from '@/lib/tenantContext';
import { provisionAcademyOwnerAccount } from '@/lib/ownerAccountProvisioner';
import { SESSION_COOKIE_NAME, signSessionToken } from '@/lib/security/session';
import { writeSuperAdminAuditLog } from '@/lib/saasPlatformStore';

export const dynamic = 'force-dynamic';

const IMPERSONATION_TTL_MS = 15 * 60 * 1000; // 15 minutes

function findActiveCenterAdmin(
  users: SyncedUserRecord[],
  academyId: string
): SyncedUserRecord | undefined {
  const candidates = users.filter(
    (u) =>
      u.role === 'admin' &&
      isSameAcademy(u.academyId, academyId) &&
      (u.status || 'active').trim().toLowerCase() === 'active'
  );
  return candidates[0];
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const superAdmin = getSuperAdminSessionFromRequest(req);
  if (!superAdmin) {
    return NextResponse.json(
      { error: 'Super Admin authentication required' },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const academy = await getAcademyById(id);
    if (!academy) {
      return NextResponse.json({ error: 'Academy not found.' }, { status: 404 });
    }

    let registry = await getCloudRegistry(true);
    let owner = findActiveCenterAdmin(registry.users, academy.id);

    if (!owner) {
      await provisionAcademyOwnerAccount(academy);
      registry = await getCloudRegistry(true);
      owner = findActiveCenterAdmin(registry.users, academy.id);
    }

    if (!owner || !owner.id) {
      return NextResponse.json(
        {
          error:
            'No active Center Admin account found for this academy. Reset owner credentials first.',
        },
        { status: 404 }
      );
    }

    const expiresAt = Date.now() + IMPERSONATION_TTL_MS;
    const token = signSessionToken(
      {
        userId: owner.id,
        email: owner.email,
        role: 'admin',
        academyId: academy.id,
        academySlug: academy.slug,
        sv: owner.sessionVersion ?? 1,
        impersonatedBy: superAdmin.email,
      },
      IMPERSONATION_TTL_MS
    );

    await writeSuperAdminAuditLog({
      actorEmail: superAdmin.email,
      academyId: academy.id,
      action: 'START_IMPERSONATION',
      details: {
        slug: academy.slug,
        targetEmail: owner.email,
        expiresAt: new Date(expiresAt).toISOString(),
      },
    });

    const res = NextResponse.json({
      ok: true,
      user: {
        ...sanitizeUserRecord(owner),
        academyId: academy.id,
        academySlug: academy.slug,
      },
      academyName: academy.name,
      academySlug: academy.slug,
      impersonatedBy: superAdmin.email,
      expiresAt,
      redirectUrl: '/admin/dashboard',
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: Math.floor(IMPERSONATION_TTL_MS / 1000),
    });

    return res;
  } catch (err) {
    return safeErrorResponse(err, 'Failed to start impersonation session');
  }
}
