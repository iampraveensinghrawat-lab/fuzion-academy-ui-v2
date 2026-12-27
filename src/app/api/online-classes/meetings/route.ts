import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { validateMeetingUrl } from '@/lib/security/oauthCrypto';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';
import {
  createOrUpsertMeeting,
  listMeetingsForStaff,
  listMeetingsForStudent,
  MeetingParticipantInput,
  MeetingProvider,
} from '@/lib/onlineClassesStore';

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

    const sessionAcademyId = resolveSessionAcademyId(session);

    if (session.role === 'admin' || session.role === 'teacher') {
      const { meetings, storageMode } = await listMeetingsForStaff({
        userId: session.userId,
        email: session.email,
        role: session.role,
        academyId: sessionAcademyId,
      });
      return NextResponse.json(
        { role: session.role, meetings, storageMode },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (session.role === 'student') {
      const registry = await getCloudRegistry().catch(() => null);
      const studentMatch = registry?.users.find(
        (u) =>
          u.role === 'student' &&
          isSameAcademy(u.academyId, sessionAcademyId) &&
          (u.id === session.userId || u.email.toLowerCase() === session.email.toLowerCase())
      );

      // Strictly student-safe projection: NEVER returns host_url/hostUrl
      const { meetings, storageMode } = await listMeetingsForStudent({
        userId: studentMatch?.id || session.userId,
        email: studentMatch?.email || session.email,
        academyId: sessionAcademyId,
        studentCode: studentMatch?.studentCode,
        batch: studentMatch?.batch,
      });

      return NextResponse.json(
        { role: 'student', meetings, storageMode },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json(
      { error: 'Forbidden: online classes are available for students, teachers, and admins.' },
      { status: 403 }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch online classes', 500);
  }
}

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

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 180) : '';
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : '';
    const provider: MeetingProvider =
      body.provider === 'zoom' || body.provider === 'google_meet' ? body.provider : 'google_meet';
    const joinUrl = validateMeetingUrl(typeof body.joinUrl === 'string' ? body.joinUrl : '');
    const rawHostUrl = typeof body.hostUrl === 'string' && body.hostUrl.trim() ? body.hostUrl : '';
    const hostUrl = rawHostUrl ? validateMeetingUrl(rawHostUrl) : provider === 'google_meet' ? joinUrl : null;

    if (title.length < 3) {
      return NextResponse.json({ error: 'Class title must be at least 3 characters.' }, { status: 400 });
    }
    if (!joinUrl) {
      return NextResponse.json(
        { error: 'Please provide a valid public HTTPS meeting join link (Google Meet or Zoom).' },
        { status: 400 }
      );
    }
    if (rawHostUrl && !hostUrl) {
      return NextResponse.json(
        { error: 'Host/start URL must be a valid public HTTPS link.' },
        { status: 400 }
      );
    }

    const startMs = Date.parse(String(body.startTime || ''));
    if (!Number.isFinite(startMs)) {
      return NextResponse.json({ error: 'Valid start date and time are required.' }, { status: 400 });
    }
    const durationMinutes = Math.max(
      15,
      Math.min(1440, Number(body.durationMinutes) || 60)
    );
    const endMs = startMs + durationMinutes * 60_000;

    const batches = Array.isArray(body.batches)
      ? body.batches.filter((b: unknown): b is string => typeof b === 'string' && b.trim().length > 0)
      : [];
    const students: MeetingParticipantInput[] = Array.isArray(body.students)
      ? body.students
          .filter((s: unknown): s is Record<string, any> => Boolean(s && typeof s === 'object'))
          .map((s: Record<string, any>) => ({
            studentId: typeof s.studentId === 'string' ? s.studentId : typeof s.id === 'string' ? s.id : null,
            studentEmail: typeof s.studentEmail === 'string' ? s.studentEmail : typeof s.email === 'string' ? s.email : null,
            studentCode: typeof s.studentCode === 'string' ? s.studentCode : null,
            studentName: typeof s.studentName === 'string' ? s.studentName : typeof s.name === 'string' ? s.name : null,
          }))
      : [];

    const sessionAcademyId = resolveSessionAcademyId(session);
    const registry = await getCloudRegistry().catch(() => null);
    let teacherId = session.userId;
    let teacherEmail = session.email;
    let teacherName = session.email;

    if (session.role === 'admin' && typeof body.teacherEmail === 'string' && body.teacherEmail.trim()) {
      const targetEmail = body.teacherEmail.trim().toLowerCase();
      const targetUser = registry?.users.find((u) => u.email.toLowerCase() === targetEmail);
      if (targetUser && !isSameAcademy(targetUser.academyId, sessionAcademyId)) {
        return NextResponse.json(
          { error: 'Forbidden: cross-academy teacher assignment denied' },
          { status: 403 }
        );
      }
      teacherId = targetUser?.id || (typeof body.teacherId === 'string' && body.teacherId.trim()) || session.userId;
      teacherEmail = targetUser?.email || targetEmail;
      teacherName = targetUser?.name || (typeof body.teacherName === 'string' ? body.teacherName.trim() : targetEmail);
    } else {
      const selfUser = registry?.users.find(
        (u) =>
          isSameAcademy(u.academyId, sessionAcademyId) &&
          (u.id === session.userId || u.email.toLowerCase() === session.email.toLowerCase())
      );
      teacherName = selfUser?.name || session.email;
    }

    const meeting = await createOrUpsertMeeting({
      academyId: sessionAcademyId,
      teacherId,
      teacherEmail,
      teacherName,
      provider,
      externalMeetingId: `manual-${crypto.randomUUID()}`,
      title,
      description,
      startTime: new Date(startMs).toISOString(),
      endTime: new Date(endMs).toISOString(),
      durationMinutes,
      timezone: typeof body.timezone === 'string' && body.timezone.trim() ? body.timezone.trim() : 'Asia/Kolkata',
      joinUrl,
      hostUrl,
      status: 'scheduled',
      source: 'manual',
      batches,
      students,
      assignedBy: session.email,
      replaceParticipantsOnConflict: true,
    });

    return NextResponse.json({ success: true, meeting }, { status: 201 });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to create online class', 500);
  }
}
