import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import {
  resolveEffectiveAcademyId,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';
import { getAcademyFeatureFlags } from '@/lib/saasPlatformStore';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (session.role !== 'student') {
    return NextResponse.json(
      { error: 'Forbidden: only students can update watch status.' },
      { status: 403 }
    );
  }

  const academyId = resolveSessionAcademyId(session);
  const flags = await getAcademyFeatureFlags(academyId);
  if (!flags.recorded_lectures_enabled) {
    return NextResponse.json(
      { error: 'Recorded Video Lectures Library is disabled for this coaching center.' },
      { status: 403 }
    );
  }

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Supabase is not configured.' },
      { status: 503 }
    );
  }

  try {
    const { id } = await context.params;
    const lectureId = (id || '').trim();
    if (!UUID_RE.test(lectureId)) {
      return NextResponse.json(
        { error: 'Valid lecture ID is required.' },
        { status: 400 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const watched = Boolean(body.watched);

    const cloud = await getCloudRegistry();
    const studentRecord = cloud.users.find(
      (u) =>
        u.role === 'student' &&
        resolveEffectiveAcademyId(u.academyId) === academyId &&
        (u.id === session.userId ||
          u.email.toLowerCase() === session.email.toLowerCase()) &&
        (u.status || '').trim().toLowerCase() !== 'deleted' &&
        (u.status || '').trim().toLowerCase() !== 'rejected'
    );

    const studentBatch = (studentRecord?.batch || '').trim();
    if (!studentBatch) {
      return NextResponse.json(
        { error: 'No batch assigned to your student profile.' },
        { status: 403 }
      );
    }

    // Verify lecture belongs to student's academy, enrolled batch, is published & non-expired.
    // Never select raw_url here either.
    const { data: lecture, error: lectureErr } = await supabaseServer
      .from('recorded_lectures')
      .select('id, academy_id, batch_id, is_published, expires_at')
      .eq('id', lectureId)
      .eq('academy_id', academyId)
      .maybeSingle();

    if (lectureErr) throw lectureErr;
    if (!lecture) {
      return NextResponse.json({ error: 'Recording not found.' }, { status: 404 });
    }

    if (
      !lecture.is_published ||
      (lecture.expires_at && new Date(String(lecture.expires_at)).getTime() <= Date.now()) ||
      String(lecture.batch_id || '').trim().toLowerCase() !== studentBatch.toLowerCase()
    ) {
      return NextResponse.json(
        { error: 'Recording is not available for your batch.' },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const { error: upsertErr } = await supabaseServer
      .from('lecture_watch_logs')
      .upsert(
        {
          academy_id: academyId,
          lecture_id: lectureId,
          student_id: session.userId,
          watched,
          last_watched_at: nowIso,
        },
        { onConflict: 'lecture_id,student_id' }
      );

    if (upsertErr) throw upsertErr;

    return NextResponse.json({
      ok: true,
      lectureId,
      watched,
      lastWatchedAt: nowIso,
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to save lecture watch progress');
  }
}
