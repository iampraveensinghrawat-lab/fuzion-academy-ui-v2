import { NextRequest, NextResponse } from 'next/server';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { validateMeetingUrl } from '@/lib/security/oauthCrypto';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import {
  deleteMeetingById,
  MeetingParticipantInput,
  MeetingStatus,
  updateMeetingById,
} from '@/lib/onlineClassesStore';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set<MeetingStatus>(['scheduled', 'live', 'ended', 'cancelled']);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id } = await context.params;
    if (!id || !id.trim()) {
      return NextResponse.json({ error: 'Meeting ID is required.' }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const patch: Parameters<typeof updateMeetingById>[2] = {};

    if (typeof body.title === 'string') {
      if (body.title.trim().length < 3) {
        return NextResponse.json({ error: 'Class title must be at least 3 characters.' }, { status: 400 });
      }
      patch.title = body.title.trim();
    }
    if (typeof body.description === 'string') {
      patch.description = body.description;
    }
    if (typeof body.status === 'string' && VALID_STATUSES.has(body.status as MeetingStatus)) {
      patch.status = body.status as MeetingStatus;
    }
    if (typeof body.startTime === 'string') {
      const startMs = Date.parse(body.startTime);
      if (!Number.isFinite(startMs)) {
        return NextResponse.json({ error: 'Invalid startTime value.' }, { status: 400 });
      }
      patch.startTime = new Date(startMs).toISOString();
      const duration = Math.max(15, Math.min(1440, Number(body.durationMinutes) || 60));
      patch.durationMinutes = duration;
      patch.endTime = new Date(startMs + duration * 60_000).toISOString();
    } else if (typeof body.durationMinutes === 'number' && Number.isFinite(body.durationMinutes)) {
      patch.durationMinutes = Math.max(15, Math.min(1440, body.durationMinutes));
    }
    if (typeof body.joinUrl === 'string') {
      const validJoin = validateMeetingUrl(body.joinUrl);
      if (!validJoin) {
        return NextResponse.json({ error: 'Invalid HTTPS join URL.' }, { status: 400 });
      }
      patch.joinUrl = validJoin;
    }
    if (typeof body.hostUrl === 'string') {
      if (!body.hostUrl.trim()) {
        patch.hostUrl = null;
      } else {
        const validHost = validateMeetingUrl(body.hostUrl);
        if (!validHost) {
          return NextResponse.json({ error: 'Invalid HTTPS host URL.' }, { status: 400 });
        }
        patch.hostUrl = validHost;
      }
    }

    if (body.sharing && typeof body.sharing === 'object') {
      const batches = Array.isArray(body.sharing.batches)
        ? body.sharing.batches.filter(
            (b: unknown): b is string => typeof b === 'string' && b.trim().length > 0
          )
        : [];
      const students: MeetingParticipantInput[] = Array.isArray(body.sharing.students)
        ? body.sharing.students
            .filter((s: unknown): s is Record<string, any> => Boolean(s && typeof s === 'object'))
            .map((s: Record<string, any>) => ({
              studentId:
                typeof s.studentId === 'string'
                  ? s.studentId
                  : typeof s.id === 'string'
                  ? s.id
                  : null,
              studentEmail:
                typeof s.studentEmail === 'string'
                  ? s.studentEmail
                  : typeof s.email === 'string'
                  ? s.email
                  : null,
              studentCode: typeof s.studentCode === 'string' ? s.studentCode : null,
              studentName:
                typeof s.studentName === 'string'
                  ? s.studentName
                  : typeof s.name === 'string'
                  ? s.name
                  : null,
            }))
        : [];
      patch.sharing = { batches, students };
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const result = await updateMeetingById(
      id.trim(),
      {
        userId: session.userId,
        email: session.email,
        role: session.role,
        academyId: sessionAcademyId,
      },
      patch
    );

    if (result.status !== 'ok') {
      if (result.status === 'not_found') {
        return NextResponse.json({ error: 'Meeting not found.' }, { status: 404 });
      }
      return NextResponse.json({ error: 'Forbidden: you can only modify your own classes.' }, { status: 403 });
    }

    return NextResponse.json({ success: true, meeting: result.meeting });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to update online class', 500);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id } = await context.params;
    if (!id || !id.trim()) {
      return NextResponse.json({ error: 'Meeting ID is required.' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const result = await deleteMeetingById(id.trim(), {
      userId: session.userId,
      email: session.email,
      role: session.role,
      academyId: sessionAcademyId,
    });

    if (result === 'not_found') {
      return NextResponse.json({ error: 'Meeting not found.' }, { status: 404 });
    }
    if (result === 'forbidden') {
      return NextResponse.json({ error: 'Forbidden: you can only delete your own classes.' }, { status: 403 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to delete online class', 500);
  }
}
