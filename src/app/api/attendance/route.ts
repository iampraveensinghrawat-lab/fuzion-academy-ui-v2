import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { checkAcademyAccessById } from '@/lib/academyAccessGuard';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import { patchCloudUser } from '@/lib/serverSyncRegistry';
import { getAcademyTodayDate } from '@/lib/xpEngine';

export const dynamic = 'force-dynamic';

export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface AttendanceLogRecord {
  id: string;
  academyId: string;
  studentId: string;
  studentCode?: string | null;
  studentEmail?: string | null;
  attendanceDate: string; // YYYY-MM-DD
  status: AttendanceStatus;
  markedBy?: string | null;
  updatedAt: string;
}

export interface AttendanceSummary {
  presentDays: number;
  absentDays: number;
  lateDays: number;
  totalDays: number;
  attendanceRate: number | null; // null when 0 days marked
  recentLogs: AttendanceLogRecord[];
}

function isMissingAttendanceTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('student_attendance_logs') ||
    msg.includes('does not exist')
  );
}

function getFallbackPath(academyId: string): string {
  const safeId = academyId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `system/attendance-logs/${safeId}.json`;
}

function computeSummary(logs: AttendanceLogRecord[]): AttendanceSummary {
  let presentDays = 0;
  let absentDays = 0;
  let lateDays = 0;
  for (const log of logs) {
    if (log.status === 'present') presentDays += 1;
    else if (log.status === 'absent') absentDays += 1;
    else if (log.status === 'late') lateDays += 1;
  }
  const totalDays = presentDays + absentDays + lateDays;
  const attendanceRate =
    totalDays > 0 ? Math.round(((presentDays + lateDays * 0.5) / totalDays) * 100) : null;
  const recentLogs = [...logs]
    .sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate))
    .slice(0, 30);

  return {
    presentDays,
    absentDays,
    lateDays,
    totalDays,
    attendanceRate,
    recentLogs,
  };
}

interface AttendanceDbRow {
  id: string;
  academy_id: string;
  student_id: string;
  student_code?: string | null;
  student_email?: string | null;
  attendance_date: string;
  status: string;
  marked_by?: string | null;
  updated_at?: string | null;
}

function mapDbRow(row: AttendanceDbRow): AttendanceLogRecord {
  const status: AttendanceStatus =
    row.status === 'absent' || row.status === 'late' ? row.status : 'present';
  return {
    id: row.id,
    academyId: row.academy_id,
    studentId: row.student_id,
    studentCode: row.student_code ?? null,
    studentEmail: row.student_email ?? null,
    attendanceDate: String(row.attendance_date).slice(0, 10),
    status,
    markedBy: row.marked_by ?? null,
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

async function readAcademyLogs(academyId: string): Promise<AttendanceLogRecord[]> {
  if (isSupabaseServerConfigured) {
    const { data, error } = await supabaseServer
      .from('student_attendance_logs')
      .select('id, academy_id, student_id, student_code, student_email, attendance_date, status, marked_by, updated_at')
      .eq('academy_id', academyId)
      .order('attendance_date', { ascending: false });

    if (!error && Array.isArray(data)) {
      return (data as AttendanceDbRow[]).map(mapDbRow);
    }
    if (!isMissingAttendanceTable(error)) {
      console.error('[attendance] Postgres read error:', error?.message);
    }
  }

  const res = await readPrivateJson<{ logs?: AttendanceLogRecord[] }>(getFallbackPath(academyId));
  return res.ok && Array.isArray(res.data?.logs) ? res.data.logs : [];
}

function matchStudentLogs(
  logs: AttendanceLogRecord[],
  criteria: { studentId?: string; studentCode?: string; studentEmail?: string }
): AttendanceLogRecord[] {
  const targetId = criteria.studentId?.trim() || '';
  const targetCode = criteria.studentCode?.trim().toUpperCase() || '';
  const targetEmail = criteria.studentEmail?.trim().toLowerCase() || '';

  return logs.filter((log) => {
    if (targetId && log.studentId === targetId) return true;
    if (targetCode && log.studentCode?.trim().toUpperCase() === targetCode) return true;
    if (targetEmail && log.studentEmail?.trim().toLowerCase() === targetEmail) return true;
    return false;
  });
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const academyId = resolveSessionAcademyId(session);
    if (!academyId) {
      return NextResponse.json({ error: 'Academy context missing' }, { status: 403 });
    }

    const access = await checkAcademyAccessById(academyId);
    if (!access.allowed) {
      return NextResponse.json({ error: 'Center portal unavailable' }, { status: 403 });
    }

    const allLogs = await readAcademyLogs(academyId);
    const { searchParams } = req.nextUrl;

    if (session.role === 'student') {
      const studentLogs = matchStudentLogs(allLogs, {
        studentId: session.userId,
        studentEmail: session.email,
      });
      return NextResponse.json(
        { summary: computeSummary(studentLogs) },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (session.role === 'admin' || session.role === 'teacher') {
      const studentId = searchParams.get('studentId')?.trim() || '';
      const studentCode = searchParams.get('studentCode')?.trim().toUpperCase() || '';
      const studentEmail = searchParams.get('studentEmail')?.trim().toLowerCase() || '';

      if (studentId || studentCode || studentEmail) {
        const studentLogs = matchStudentLogs(allLogs, {
          studentId: studentId || undefined,
          studentCode: studentCode || undefined,
          studentEmail: studentEmail || undefined,
        });
        return NextResponse.json(
          { summary: computeSummary(studentLogs) },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }

      const byStudent = new Map<string, AttendanceLogRecord[]>();
      for (const log of allLogs) {
        const key = log.studentId;
        const list = byStudent.get(key) || [];
        list.push(log);
        byStudent.set(key, list);
      }
      const summaries: Record<string, AttendanceSummary> = {};
      for (const [key, list] of byStudent.entries()) {
        summaries[key] = computeSummary(list);
      }
      return NextResponse.json(
        { summaries },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    // Parents can query only if passing studentId/code/email belonging to same academy
    const studentId = searchParams.get('studentId')?.trim() || '';
    const studentCode = searchParams.get('studentCode')?.trim().toUpperCase() || '';
    const studentEmail = searchParams.get('studentEmail')?.trim().toLowerCase() || '';
    if (!studentId && !studentCode && !studentEmail) {
      return NextResponse.json(
        { summary: computeSummary([]) },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }
    const studentLogs = matchStudentLogs(allLogs, {
      studentId: studentId || undefined,
      studentCode: studentCode || undefined,
      studentEmail: studentEmail || undefined,
    });
    return NextResponse.json(
      { summary: computeSummary(studentLogs) },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to fetch attendance logs', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin' && session.role !== 'teacher') {
      return NextResponse.json(
        { error: 'Only teachers and admins can mark attendance' },
        { status: 403 }
      );
    }

    const academyId = resolveSessionAcademyId(session);
    if (!academyId) {
      return NextResponse.json({ error: 'Academy context missing' }, { status: 403 });
    }

    const access = await checkAcademyAccessById(academyId);
    if (!access.allowed) {
      return NextResponse.json({ error: 'Center portal unavailable' }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as {
      studentId?: unknown;
      studentCode?: unknown;
      studentEmail?: unknown;
      attendanceDate?: unknown;
      status?: unknown;
    } | null;

    if (!body) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    const studentId = typeof body.studentId === 'string' ? body.studentId.trim() : '';
    const studentCode =
      typeof body.studentCode === 'string' && body.studentCode.trim()
        ? body.studentCode.trim().toUpperCase().slice(0, 40)
        : null;
    const studentEmail =
      typeof body.studentEmail === 'string' && body.studentEmail.trim()
        ? body.studentEmail.trim().toLowerCase().slice(0, 180)
        : null;
    const rawStatus = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    if (!studentId) {
      return NextResponse.json({ error: 'studentId is required' }, { status: 400 });
    }
    if (rawStatus !== 'present' && rawStatus !== 'absent' && rawStatus !== 'late') {
      return NextResponse.json(
        { error: 'status must be present, absent, or late' },
        { status: 400 }
      );
    }
    const status: AttendanceStatus = rawStatus;

    const rawDate =
      typeof body.attendanceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.attendanceDate.trim())
        ? body.attendanceDate.trim()
        : getAcademyTodayDate();
    const nowIso = new Date().toISOString();

    let savedRecord: AttendanceLogRecord = {
      id: `${studentId}-${rawDate}`,
      academyId,
      studentId,
      studentCode,
      studentEmail,
      attendanceDate: rawDate,
      status,
      markedBy: session.email,
      updatedAt: nowIso,
    };

    let usedPostgres = false;
    if (isSupabaseServerConfigured) {
      const { data, error } = await supabaseServer
        .from('student_attendance_logs')
        .upsert(
          {
            academy_id: academyId,
            student_id: studentId,
            student_code: studentCode,
            student_email: studentEmail,
            attendance_date: rawDate,
            status,
            marked_by: session.email,
            updated_at: nowIso,
          },
          { onConflict: 'academy_id,student_id,attendance_date' }
        )
        .select('id, academy_id, student_id, student_code, student_email, attendance_date, status, marked_by, updated_at')
        .single();

      if (!error && data) {
        savedRecord = mapDbRow(data as AttendanceDbRow);
        usedPostgres = true;
      } else if (!isMissingAttendanceTable(error)) {
        return safeErrorResponse(error, 'Failed to save attendance log', 500);
      }
    }

    if (!usedPostgres) {
      const existingLogs = await readAcademyLogs(academyId);
      const filtered = existingLogs.filter(
        (l) => !(l.studentId === studentId && l.attendanceDate === rawDate)
      );
      const nextLogs = [savedRecord, ...filtered];
      const writeRes = await writePrivateJson(getFallbackPath(academyId), { logs: nextLogs });
      if (!writeRes.ok) {
        return NextResponse.json(
          { error: writeRes.error || 'Failed to save attendance log' },
          { status: 500 }
        );
      }
    }

    const updatedAllLogs = await readAcademyLogs(academyId);
    const studentLogs = matchStudentLogs(updatedAllLogs, {
      studentId,
      studentCode: studentCode || undefined,
      studentEmail: studentEmail || undefined,
    });
    const summary = computeSummary(studentLogs);

    if (typeof summary.attendanceRate === 'number') {
      try {
        await patchCloudUser(
          { id: studentId, email: studentEmail || undefined },
          { attendanceRate: summary.attendanceRate }
        );
      } catch (err) {
        console.error('[attendance] Failed to sync student attendanceRate:', err);
      }
    }

    return NextResponse.json({ ok: true, record: savedRecord, summary });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to mark attendance', 500);
  }
}
