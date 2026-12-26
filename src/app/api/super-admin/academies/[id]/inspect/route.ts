import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getAcademyById } from '@/lib/academiesStore';
import {
  getAcademyFeatureFlags,
  listSubscriptionPayments,
  writeSuperAdminAuditLog,
} from '@/lib/saasPlatformStore';
import { getAcademyUsage } from '@/lib/quotaGuard';
import { getCloudRegistry, sanitizeUserRecord } from '@/lib/serverSyncRegistry';
import { isSameAcademy } from '@/lib/tenantContext';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = getSuperAdminSessionFromRequest(req);
  if (!session) {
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

    const [features, usage, payments, registry] = await Promise.all([
      getAcademyFeatureFlags(academy.id),
      getAcademyUsage(academy.id),
      listSubscriptionPayments(academy.id),
      getCloudRegistry(true),
    ]);

    const scopedUsers = registry.users
      .filter((u) => isSameAcademy(u.academyId, academy.id))
      .map((u) => sanitizeUserRecord(u));

    const students = scopedUsers.filter((u) => u.role === 'student');
    const teachers = scopedUsers.filter((u) => u.role === 'teacher');
    const parents = scopedUsers.filter((u) => u.role === 'parent');
    const admins = scopedUsers.filter((u) => u.role === 'admin');

    let batches: Array<Record<string, unknown>> = [];
    let enquiries: Array<Record<string, unknown>> = [];

    if (isSupabaseServerConfigured) {
      const [batchRes, enqRes] = await Promise.all([
        supabaseServer
          .from('batches')
          .select('*')
          .eq('academy_id', academy.id)
          .order('created_at', { ascending: false })
          .limit(50),
        supabaseServer
          .from('enquiries')
          .select('*')
          .eq('academy_id', academy.id)
          .order('created_at', { ascending: false })
          .limit(30),
      ]);

      if (!batchRes.error && Array.isArray(batchRes.data)) {
        batches = batchRes.data as Array<Record<string, unknown>>;
      }
      if (!enqRes.error && Array.isArray(enqRes.data)) {
        enquiries = enqRes.data as Array<Record<string, unknown>>;
      }
    }

    await writeSuperAdminAuditLog({
      actorEmail: session.email,
      academyId: academy.id,
      action: 'INSPECT_CENTER',
      details: {
        slug: academy.slug,
        studentsCount: students.length,
        teachersCount: teachers.length,
      },
    });

    return NextResponse.json(
      {
        academy,
        features,
        usage,
        payments,
        students,
        teachers,
        parents,
        admins,
        batches,
        enquiries,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to inspect coaching center');
  }
}
