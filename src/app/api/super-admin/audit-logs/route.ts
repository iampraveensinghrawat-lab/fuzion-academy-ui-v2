import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { listSuperAdminAuditLogs } from '@/lib/saasPlatformStore';
import { listAcademies } from '@/lib/academiesStore';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = getSuperAdminSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { error: 'Super Admin authentication required' },
      { status: 401 }
    );
  }

  try {
    const rawLimit = Number(req.nextUrl.searchParams.get('limit') || '100');
    const limit = Number.isFinite(rawLimit)
      ? Math.max(10, Math.min(250, Math.round(rawLimit)))
      : 100;

    const [rawLogs, { academies }] = await Promise.all([
      listSuperAdminAuditLogs(limit),
      listAcademies({ includeDeleted: true }),
    ]);

    const academyById = new Map<string, { name: string; slug: string }>();
    for (const a of academies) {
      academyById.set(a.id, { name: a.name, slug: a.slug });
    }

    const logs = rawLogs.map((log) => {
      const target = log.academyId ? academyById.get(log.academyId) : undefined;
      return {
        ...log,
        academyName: target?.name ?? null,
        academySlug: target?.slug ?? null,
      };
    });

    return NextResponse.json(
      { logs },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load audit logs');
  }
}
