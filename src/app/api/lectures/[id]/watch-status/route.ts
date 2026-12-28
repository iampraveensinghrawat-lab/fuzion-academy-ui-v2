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
import type {
  LectureWatchStatusResponse,
  LectureWatchStudentItem,
} from '@/lib/videoParser';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface WatchLogRow {
  student_id: string;
  watched: boolean;
  last_watched_at: string | null;
}

interface AttendanceRow {
  user_id: string | null;
  status: string | null;
}

function isAbsentStatus(status: unknown): boolean {
  const norm = String(status ?? '').trim().toLowerCase();
  return norm === 'absent' || norm === 'a';
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (session.role !== 'admin' && session.role !== 'teacher') {
    return NextResponse.json(
      { error: 'Forbidden: only admins and teachers can view watch status.' },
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

    const { data: lecture, error: lectureErr } = await supabaseServer
      .from('recorded_lectures')
      .select('id, batch_id, class_date')
      .eq('id', lectureId)
      .eq('academy_id', academyId)
      .maybeSingle();

    if (lectureErr) throw lectureErr;
    if (!lecture) {
      return NextResponse.json({ error: 'Recording not found.' }, { status: 404 });
    }

    const batchId = String(lecture.batch_id || '');
    const classDate = String(lecture.class_date || '');
    const batchLower = batchId.trim().toLowerCase();

    const [cloud, watchLogsRes, attendanceRes] = await Promise.all([
      getCloudRegistry(),
      supabaseServer
        .from('lecture_watch_logs')
        .select('student_id, watched, last_watched_at')
        .eq('academy_id', academyId)
        .eq('lecture_id', lectureId),
      supabaseServer
        .from('attendance')
        .select('user_id, status')
        .eq('academy_id', academyId)
        .eq('date', classDate),
    ]);

    if (watchLogsRes.error) throw watchLogsRes.error;
    if (attendanceRes.error) {
      console.warn(
        '[api/lectures/watch-status] attendance lookup skipped:',
        attendanceRes.error.message
      );
    }

    const watchByStudent = new Map<string, WatchLogRow>();
    for (const log of (watchLogsRes.data || []) as WatchLogRow[]) {
      watchByStudent.set(log.student_id, log);
    }

    const absentStudentIds = new Set<string>();
    for (const att of (attendanceRes.data || []) as AttendanceRow[]) {
      if (att.user_id && isAbsentStatus(att.status)) {
        absentStudentIds.add(att.user_id);
      }
    }

    const batchStudents = cloud.users.filter((u) => {
      if (u.role !== 'student') return false;
      if (resolveEffectiveAcademyId(u.academyId) !== academyId) return false;
      const status = (u.status || '').trim().toLowerCase();
      if (status === 'deleted' || status === 'rejected') return false;
      return (u.batch || '').trim().toLowerCase() === batchLower;
    });

    let watchedCount = 0;
    let absentCount = 0;
    let absentCaughtUpCount = 0;

    const students: LectureWatchStudentItem[] = batchStudents.map((stu) => {
      const log = watchByStudent.get(stu.id);
      const watched = Boolean(log?.watched);
      const wasAbsentOnClassDate = absentStudentIds.has(stu.id);
      if (watched) watchedCount += 1;
      if (wasAbsentOnClassDate) {
        absentCount += 1;
        if (watched) absentCaughtUpCount += 1;
      }
      return {
        id: stu.id,
        name: stu.name,
        email: stu.email,
        studentCode: stu.studentCode ?? null,
        watched,
        lastWatchedAt: log?.last_watched_at ?? null,
        wasAbsentOnClassDate,
      };
    });

    // Sort: absent & unwatched first, then unwatched, then watched; alpha by name
    students.sort((a, b) => {
      const rank = (s: LectureWatchStudentItem) => {
        if (s.wasAbsentOnClassDate && !s.watched) return 0;
        if (!s.watched) return 1;
        if (s.wasAbsentOnClassDate) return 2;
        return 3;
      };
      const rDiff = rank(a) - rank(b);
      if (rDiff !== 0) return rDiff;
      return a.name.localeCompare(b.name);
    });

    const payload: LectureWatchStatusResponse = {
      lectureId,
      batchId,
      classDate,
      totalStudents: students.length,
      watchedCount,
      absentCount,
      absentCaughtUpCount,
      students,
    };

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load lecture watch status');
  }
}
