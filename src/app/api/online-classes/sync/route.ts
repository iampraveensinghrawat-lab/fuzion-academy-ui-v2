import { NextRequest, NextResponse } from 'next/server';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  listMeetingsForStaff,
  listTeacherIntegrations,
  MeetingProvider,
} from '@/lib/onlineClassesStore';
import {
  syncTeacherGoogleCalendar,
  syncTeacherZoomMeetings,
} from '@/lib/onlineClassesOAuthSync';
import { resolveSessionAcademyId } from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    if (!FEATURE_FLAGS.ONLINE_CLASSES_ENABLED) {
      return NextResponse.json({ error: 'Online Classes module is currently disabled.' }, { status: 404 });
    }
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: staff access required' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const providerFilter = body?.provider as MeetingProvider | undefined;
    const requestedTeacherId =
      session.role === 'admin' && typeof body?.teacherId === 'string' && body.teacherId.trim()
        ? body.teacherId.trim()
        : undefined;

    const sessionAcademyId = resolveSessionAcademyId(session);
    const filter =
      session.role === 'admin'
        ? requestedTeacherId
          ? { academyId: sessionAcademyId, teacherId: requestedTeacherId }
          : { academyId: sessionAcademyId }
        : { academyId: sessionAcademyId, teacherId: session.userId, teacherEmail: session.email };

    const { integrations } = await listTeacherIntegrations(filter);
    const targets = integrations.filter((i) => {
      if (i.status === 'disconnected') return false;
      if (providerFilter === 'google_meet' || providerFilter === 'zoom') {
        return i.provider === providerFilter;
      }
      return true;
    });

    const providerResults: Array<{
      integrationId: string;
      teacherEmail: string;
      provider: MeetingProvider;
      ok: boolean;
      syncedCount: number;
      error?: string;
    }> = [];

    let totalSynced = 0;
    for (const integration of targets) {
      const outcome =
        integration.provider === 'google_meet'
          ? await syncTeacherGoogleCalendar(integration)
          : await syncTeacherZoomMeetings(integration);
      totalSynced += outcome.syncedCount;
      providerResults.push({
        integrationId: integration.id,
        teacherEmail: integration.teacherEmail,
        provider: integration.provider,
        ...outcome,
      });
    }

    const { meetings, storageMode } = await listMeetingsForStaff({
      userId: session.userId,
      email: session.email,
      role: session.role,
      academyId: sessionAcademyId,
    });

    return NextResponse.json({
      success: true,
      syncedCount: totalSynced,
      connectedCount: targets.length,
      providerResults,
      meetings,
      storageMode,
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to sync online classes', 500);
  }
}
