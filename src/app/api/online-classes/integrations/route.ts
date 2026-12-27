import { NextRequest, NextResponse } from 'next/server';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  disconnectTeacherIntegration,
  listTeacherIntegrations,
  MeetingProvider,
  toPublicIntegrationDTO,
} from '@/lib/onlineClassesStore';
import { getOAuthConfigStatus, resolveRequestOrigin } from '@/lib/onlineClassesOAuthSync';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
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

    const origin = resolveRequestOrigin(req);
    const sessionAcademyId = resolveSessionAcademyId(session);
    const filter =
      session.role === 'admin'
        ? { academyId: sessionAcademyId }
        : { academyId: sessionAcademyId, teacherId: session.userId, teacherEmail: session.email };

    const { integrations, storageMode } = await listTeacherIntegrations(filter);
    return NextResponse.json(
      {
        integrations: integrations.map(toPublicIntegrationDTO),
        config: getOAuthConfigStatus(origin),
        storageMode,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch online class integrations', 500);
  }
}

export async function DELETE(req: NextRequest) {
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

    const providerParam = req.nextUrl.searchParams.get('provider')?.trim() as MeetingProvider | undefined;
    if (providerParam !== 'google_meet' && providerParam !== 'zoom') {
      return NextResponse.json({ error: 'Valid provider (google_meet or zoom) is required.' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const targetTeacherId =
      session.role === 'admin'
        ? req.nextUrl.searchParams.get('teacherId')?.trim() || session.userId
        : session.userId;
    const targetTeacherEmail =
      session.role === 'admin'
        ? req.nextUrl.searchParams.get('teacherEmail')?.trim() || session.email
        : session.email;

    if (session.role === 'admin') {
      const registry = await getCloudRegistry().catch(() => null);
      const targetUser = registry?.users.find(
        (u) =>
          (targetTeacherId && u.id === targetTeacherId) ||
          (targetTeacherEmail && u.email.toLowerCase() === targetTeacherEmail.toLowerCase())
      );
      if (targetUser && !isSameAcademy(targetUser.academyId, sessionAcademyId)) {
        return NextResponse.json(
          { error: 'Forbidden: cross-academy access denied' },
          { status: 403 }
        );
      }
    }

    await disconnectTeacherIntegration(
      targetTeacherId,
      targetTeacherEmail,
      providerParam,
      sessionAcademyId
    );
    return NextResponse.json({ success: true, provider: providerParam });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to disconnect integration', 500);
  }
}
