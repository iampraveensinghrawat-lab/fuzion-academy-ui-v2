import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest, type SessionPayload } from '@/lib/security/session';
import {
  resolveEffectiveAcademyId,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';
import { getAcademyFeatureFlags } from '@/lib/saasPlatformStore';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getCloudRegistry, type SyncedUserRecord } from '@/lib/serverSyncRegistry';
import {
  buildLectureEmbedUrl,
  parseLectureVideoUrl,
  validateSafeNotesUrl,
  type LectureProvider,
  type StaffLectureItem,
  type StudentLectureItem,
} from '@/lib/videoParser';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

interface StaffLectureRow {
  id: string;
  academy_id: string;
  batch_id: string;
  title: string;
  description: string | null;
  class_date: string;
  provider: string;
  raw_url: string;
  video_id: string;
  duration_minutes: number | null;
  notes_url: string | null;
  is_published: boolean;
  expires_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

interface StudentLectureRow {
  id: string;
  batch_id: string;
  title: string;
  description: string | null;
  class_date: string;
  provider: string;
  video_id: string;
  duration_minutes: number | null;
  notes_url: string | null;
  is_published: boolean;
  expires_at: string | null;
}

interface WatchLogRow {
  lecture_id: string;
  student_id: string;
  watched: boolean;
  last_watched_at: string | null;
}

interface AttendanceRow {
  user_id: string | null;
  date: string | null;
  status: string | null;
}

function isValidCalendarDate(raw: string): boolean {
  if (!DATE_RE.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function getMonthDateBounds(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: `${month}-01`,
    end: `${month}-${String(lastDay).padStart(2, '0')}`,
  };
}

function normalizeExpiresAt(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Expiry date must be a valid date string or null.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };

  if (DATE_RE.test(trimmed)) {
    if (!isValidCalendarDate(trimmed)) {
      return { ok: false, error: 'Expiry date is not a valid calendar date.' };
    }
    const endOfDayIst = new Date(`${trimmed}T23:59:59+05:30`);
    if (Number.isNaN(endOfDayIst.getTime())) {
      return { ok: false, error: 'Expiry date could not be parsed.' };
    }
    return { ok: true, value: endOfDayIst.toISOString() };
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, error: 'Expiry date must be a valid ISO date/time string.' };
  }
  return { ok: true, value: parsed.toISOString() };
}

function normalizeDuration(raw: unknown): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  const num = typeof raw === 'string' ? Number(raw) : raw;
  if (typeof num !== 'number' || !Number.isFinite(num)) {
    return { ok: false, error: 'Duration must be a positive whole number of minutes.' };
  }
  const rounded = Math.round(num);
  if (rounded <= 0 || rounded > 1440) {
    return { ok: false, error: 'Duration must be between 1 and 1440 minutes.' };
  }
  return { ok: true, value: rounded };
}

function normalizeProvider(raw: string): LectureProvider {
  return raw === 'gdrive' ? 'gdrive' : 'youtube';
}

function isAbsentStatus(status: unknown): boolean {
  const norm = String(status ?? '').trim().toLowerCase();
  return norm === 'absent' || norm === 'a';
}

function isExpiredTimestamp(expiresAt: string | null, nowMs: number): boolean {
  if (!expiresAt) return false;
  const ms = new Date(expiresAt).getTime();
  return Number.isFinite(ms) && ms <= nowMs;
}

function safeBuildEmbedUrl(provider: LectureProvider, videoId: string): string {
  try {
    return buildLectureEmbedUrl(provider, videoId);
  } catch {
    return '';
  }
}

function isActiveAcademyStudent(user: SyncedUserRecord, academyId: string): boolean {
  if (user.role !== 'student') return false;
  if (resolveEffectiveAcademyId(user.academyId) !== academyId) return false;
  const status = (user.status || '').trim().toLowerCase();
  return status !== 'deleted' && status !== 'rejected';
}

function mapStaffRow(
  row: StaffLectureRow,
  stats: {
    totalBatchStudents: number;
    watchedCount: number;
    absentCount: number;
    absentCaughtUpCount: number;
  },
  nowMs: number
): StaffLectureItem {
  const provider = normalizeProvider(row.provider);
  return {
    id: row.id,
    academyId: row.academy_id,
    batchId: row.batch_id,
    title: row.title,
    description: row.description ?? null,
    classDate: row.class_date,
    provider,
    rawUrl: row.raw_url,
    videoId: row.video_id,
    embedUrl: safeBuildEmbedUrl(provider, row.video_id),
    durationMinutes: row.duration_minutes ?? null,
    notesUrl: row.notes_url ?? null,
    isPublished: Boolean(row.is_published),
    isExpired: isExpiredTimestamp(row.expires_at, nowMs),
    expiresAt: row.expires_at ?? null,
    createdBy: row.created_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    totalBatchStudents: stats.totalBatchStudents,
    watchedCount: stats.watchedCount,
    absentCount: stats.absentCount,
    absentCaughtUpCount: stats.absentCaughtUpCount,
  };
}

async function authenticateAndCheckFlag(req: NextRequest): Promise<
  | { ok: true; session: SessionPayload; academyId: string }
  | { ok: false; response: NextResponse }
> {
  const session = getSessionFromRequest(req);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }

  const academyId = resolveSessionAcademyId(session);
  const flags = await getAcademyFeatureFlags(academyId);
  if (!flags.recorded_lectures_enabled) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Recorded Video Lectures Library is disabled for this coaching center.' },
        { status: 403 }
      ),
    };
  }

  if (!isSupabaseServerConfigured) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Supabase is not configured.' },
        { status: 503 }
      ),
    };
  }

  return { ok: true, session, academyId };
}

export async function GET(req: NextRequest) {
  const auth = await authenticateAndCheckFlag(req);
  if (!auth.ok) return auth.response;

  const { session, academyId } = auth;
  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  try {
    // ─── ADMIN / TEACHER ──────────────────────────────────────────────────────
    if (session.role === 'admin' || session.role === 'teacher') {
      const params = req.nextUrl.searchParams;
      const batchFilter = (params.get('batch') || '').trim();
      const monthFilter = (params.get('month') || '').trim();
      const statusFilter = (params.get('status') || 'all').trim().toLowerCase();
      const qFilter = (params.get('q') || '').trim().toLowerCase();

      let query = supabaseServer
        .from('recorded_lectures')
        .select('*')
        .eq('academy_id', academyId)
        .order('class_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (monthFilter && MONTH_RE.test(monthFilter)) {
        const bounds = getMonthDateBounds(monthFilter);
        query = query.gte('class_date', bounds.start).lte('class_date', bounds.end);
      }

      const { data: rawRows, error: lecturesError } = await query;
      if (lecturesError) throw lecturesError;

      const allRows = (rawRows || []) as StaffLectureRow[];

      const filteredRows = allRows.filter((row) => {
        if (batchFilter && batchFilter.toLowerCase() !== 'all') {
          if (row.batch_id.trim().toLowerCase() !== batchFilter.toLowerCase()) {
            return false;
          }
        }

        const expired = isExpiredTimestamp(row.expires_at, nowMs);
        if (statusFilter === 'published' && (!row.is_published || expired)) return false;
        if (statusFilter === 'draft' && (row.is_published || expired)) return false;
        if (statusFilter === 'expired' && !expired) return false;

        if (qFilter) {
          const haystack = `${row.title} ${row.description || ''} ${row.batch_id}`
            .toLowerCase();
          if (!haystack.includes(qFilter)) return false;
        }
        return true;
      });

      if (filteredRows.length === 0) {
        return NextResponse.json(
          { lectures: [] as StaffLectureItem[], role: session.role },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }

      const lectureIds = filteredRows.map((r) => r.id);
      const uniqueDates = Array.from(new Set(filteredRows.map((r) => r.class_date)));

      const [cloud, watchLogsRes, attendanceRes] = await Promise.all([
        getCloudRegistry().catch(() => ({ users: [] as SyncedUserRecord[], deletedKeys: [] })),
        supabaseServer
          .from('lecture_watch_logs')
          .select('lecture_id, student_id, watched, last_watched_at')
          .eq('academy_id', academyId)
          .in('lecture_id', lectureIds),
        supabaseServer
          .from('attendance')
          .select('user_id, date, status')
          .eq('academy_id', academyId)
          .in('date', uniqueDates),
      ]);

      if (watchLogsRes.error) {
        throw watchLogsRes.error;
      }
      if (attendanceRes.error) {
        console.warn('[api/lectures] attendance lookup skipped:', attendanceRes.error.message);
      }

      // Group active students by lowercase batch name
      const studentsByBatch = new Map<string, Set<string>>();
      for (const user of cloud.users) {
        if (!isActiveAcademyStudent(user, academyId)) continue;
        const bKey = (user.batch || '').trim().toLowerCase();
        if (!bKey) continue;
        let set = studentsByBatch.get(bKey);
        if (!set) {
          set = new Set<string>();
          studentsByBatch.set(bKey, set);
        }
        set.add(user.id);
      }

      // Group watched student IDs by lecture ID
      const watchedByLecture = new Map<string, Set<string>>();
      for (const log of (watchLogsRes.data || []) as WatchLogRow[]) {
        if (!log.watched) continue;
        let set = watchedByLecture.get(log.lecture_id);
        if (!set) {
          set = new Set<string>();
          watchedByLecture.set(log.lecture_id, set);
        }
        set.add(log.student_id);
      }

      // Group absent student IDs by date
      const absentByDate = new Map<string, Set<string>>();
      for (const att of (attendanceRes.data || []) as AttendanceRow[]) {
        if (!att.date || !att.user_id || !isAbsentStatus(att.status)) continue;
        let set = absentByDate.get(att.date);
        if (!set) {
          set = new Set<string>();
          absentByDate.set(att.date, set);
        }
        set.add(att.user_id);
      }

      const lectures = filteredRows.map((row) => {
        const bKey = row.batch_id.trim().toLowerCase();
        const batchStudentIds = studentsByBatch.get(bKey) ?? new Set<string>();
        const watchedIds = watchedByLecture.get(row.id) ?? new Set<string>();
        const absentIdsOnDate = absentByDate.get(row.class_date) ?? new Set<string>();

        let watchedCount = 0;
        let absentCount = 0;
        let absentCaughtUpCount = 0;

        for (const studentId of batchStudentIds) {
          const didWatch = watchedIds.has(studentId);
          const wasAbsent = absentIdsOnDate.has(studentId);
          if (didWatch) watchedCount += 1;
          if (wasAbsent) {
            absentCount += 1;
            if (didWatch) absentCaughtUpCount += 1;
          }
        }

        return mapStaffRow(
          row,
          {
            totalBatchStudents: batchStudentIds.size,
            watchedCount,
            absentCount,
            absentCaughtUpCount,
          },
          nowMs
        );
      });

      return NextResponse.json(
        { lectures, role: session.role },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    // ─── STUDENT ──────────────────────────────────────────────────────────────
    if (session.role === 'student') {
      const cloud = await getCloudRegistry();
      const studentRecord = cloud.users.find(
        (u) =>
          isActiveAcademyStudent(u, academyId) &&
          (u.id === session.userId ||
            u.email.toLowerCase() === session.email.toLowerCase())
      );

      const studentBatch = (studentRecord?.batch || '').trim();
      if (!studentBatch) {
        return NextResponse.json(
          { lectures: [] as StudentLectureItem[], role: 'student' },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }

      // CRITICAL: NEVER select raw_url for student requests
      const { data: rawRows, error: lecturesError } = await supabaseServer
        .from('recorded_lectures')
        .select(
          'id, batch_id, title, description, class_date, provider, video_id, duration_minutes, notes_url, is_published, expires_at'
        )
        .eq('academy_id', academyId)
        .eq('is_published', true)
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
        .order('class_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (lecturesError) throw lecturesError;

      const batchLower = studentBatch.toLowerCase();
      const rows = ((rawRows || []) as StudentLectureRow[]).filter(
        (row) =>
          row.is_published === true &&
          !isExpiredTimestamp(row.expires_at, nowMs) &&
          row.batch_id.trim().toLowerCase() === batchLower
      );

      if (rows.length === 0) {
        return NextResponse.json(
          { lectures: [] as StudentLectureItem[], role: 'student' },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }

      const lectureIds = rows.map((r) => r.id);
      const uniqueDates = Array.from(new Set(rows.map((r) => r.class_date)));

      const [watchLogsRes, attendanceRes] = await Promise.all([
        supabaseServer
          .from('lecture_watch_logs')
          .select('lecture_id, student_id, watched, last_watched_at')
          .eq('academy_id', academyId)
          .eq('student_id', session.userId)
          .in('lecture_id', lectureIds),
        supabaseServer
          .from('attendance')
          .select('user_id, date, status')
          .eq('academy_id', academyId)
          .eq('user_id', session.userId)
          .in('date', uniqueDates),
      ]);

      if (watchLogsRes.error) throw watchLogsRes.error;
      if (attendanceRes.error) {
        console.warn('[api/lectures] student attendance lookup skipped:', attendanceRes.error.message);
      }

      const watchByLecture = new Map<string, WatchLogRow>();
      for (const log of (watchLogsRes.data || []) as WatchLogRow[]) {
        watchByLecture.set(log.lecture_id, log);
      }

      const absentDates = new Set<string>();
      for (const att of (attendanceRes.data || []) as AttendanceRow[]) {
        if (att.date && isAbsentStatus(att.status)) {
          absentDates.add(att.date);
        }
      }

      const lectures: StudentLectureItem[] = rows.map((row) => {
        const provider = normalizeProvider(row.provider);
        const log = watchByLecture.get(row.id);
        const watched = Boolean(log?.watched);
        const wasAbsentOnClassDate = absentDates.has(row.class_date);
        return {
          id: row.id,
          batchId: row.batch_id,
          title: row.title,
          description: row.description ?? null,
          classDate: row.class_date,
          provider,
          videoId: row.video_id,
          embedUrl: safeBuildEmbedUrl(provider, row.video_id),
          durationMinutes: row.duration_minutes ?? null,
          notesUrl: row.notes_url ?? null,
          expiresAt: row.expires_at ?? null,
          watched,
          lastWatchedAt: log?.last_watched_at ?? null,
          wasAbsentOnClassDate,
          isMissedCatchUp: wasAbsentOnClassDate && !watched,
        };
      });

      return NextResponse.json(
        { lectures, role: 'student' },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    // ─── PARENT / OTHER ───────────────────────────────────────────────────────
    return NextResponse.json(
      { error: 'Forbidden: recorded lectures are available to staff and enrolled students only.' },
      { status: 403 }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load recorded lectures');
  }
}

export async function POST(req: NextRequest) {
  const auth = await authenticateAndCheckFlag(req);
  if (!auth.ok) return auth.response;
  const { session, academyId } = auth;

  if (session.role !== 'admin' && session.role !== 'teacher') {
    return NextResponse.json(
      { error: 'Forbidden: only admins and teachers can add recordings.' },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const batchId = typeof body.batchId === 'string' ? body.batchId.trim() : '';
    if (!batchId || batchId.length > 120) {
      return NextResponse.json(
        { error: 'Batch is required and must be 120 characters or fewer.' },
        { status: 400 }
      );
    }

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > 200) {
      return NextResponse.json(
        { error: 'Topic title is required and must be 200 characters or fewer.' },
        { status: 400 }
      );
    }

    const rawDescription =
      typeof body.description === 'string' ? body.description.trim() : '';
    const description = rawDescription ? rawDescription.slice(0, 2000) : null;

    const classDate = typeof body.classDate === 'string' ? body.classDate.trim() : '';
    if (!isValidCalendarDate(classDate)) {
      return NextResponse.json(
        { error: 'Class date must be a valid YYYY-MM-DD date.' },
        { status: 400 }
      );
    }

    const rawUrlInput = typeof body.rawUrl === 'string' ? body.rawUrl.trim() : '';
    const parsedVideo = parseLectureVideoUrl(rawUrlInput);
    if (!parsedVideo.ok) {
      return NextResponse.json({ error: parsedVideo.error }, { status: 400 });
    }

    const durationRes = normalizeDuration(body.durationMinutes);
    if (!durationRes.ok) {
      return NextResponse.json({ error: durationRes.error }, { status: 400 });
    }

    const notesRes = validateSafeNotesUrl(
      typeof body.notesUrl === 'string' ? body.notesUrl : null
    );
    if (!notesRes.ok) {
      return NextResponse.json({ error: notesRes.error }, { status: 400 });
    }

    const expiresRes = normalizeExpiresAt(body.expiresAt);
    if (!expiresRes.ok) {
      return NextResponse.json({ error: expiresRes.error }, { status: 400 });
    }

    const isPublished =
      typeof body.isPublished === 'boolean' ? body.isPublished : true;

    const { data, error } = await supabaseServer
      .from('recorded_lectures')
      .insert({
        academy_id: academyId,
        batch_id: batchId,
        title,
        description,
        class_date: classDate,
        provider: parsedVideo.provider,
        raw_url: rawUrlInput,
        video_id: parsedVideo.videoId,
        duration_minutes: durationRes.value,
        notes_url: notesRes.url,
        is_published: isPublished,
        expires_at: expiresRes.value,
        created_by: session.email,
      })
      .select('*')
      .single();

    if (error) throw error;

    const lecture = mapStaffRow(
      data as StaffLectureRow,
      {
        totalBatchStudents: 0,
        watchedCount: 0,
        absentCount: 0,
        absentCaughtUpCount: 0,
      },
      Date.now()
    );

    return NextResponse.json({ lecture }, { status: 201 });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to create recorded lecture');
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await authenticateAndCheckFlag(req);
  if (!auth.ok) return auth.response;
  const { session, academyId } = auth;

  if (session.role !== 'admin' && session.role !== 'teacher') {
    return NextResponse.json(
      { error: 'Forbidden: only admins and teachers can update recordings.' },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!UUID_RE.test(id)) {
      return NextResponse.json(
        { error: 'Valid lecture ID is required.' },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};

    if (body.batchId !== undefined) {
      const batchId = typeof body.batchId === 'string' ? body.batchId.trim() : '';
      if (!batchId || batchId.length > 120) {
        return NextResponse.json(
          { error: 'Batch is required and must be 120 characters or fewer.' },
          { status: 400 }
        );
      }
      updates.batch_id = batchId;
    }

    if (body.title !== undefined) {
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (!title || title.length > 200) {
        return NextResponse.json(
          { error: 'Topic title is required and must be 200 characters or fewer.' },
          { status: 400 }
        );
      }
      updates.title = title;
    }

    if (body.description !== undefined) {
      const rawDesc = typeof body.description === 'string' ? body.description.trim() : '';
      updates.description = rawDesc ? rawDesc.slice(0, 2000) : null;
    }

    if (body.classDate !== undefined) {
      const classDate = typeof body.classDate === 'string' ? body.classDate.trim() : '';
      if (!isValidCalendarDate(classDate)) {
        return NextResponse.json(
          { error: 'Class date must be a valid YYYY-MM-DD date.' },
          { status: 400 }
        );
      }
      updates.class_date = classDate;
    }

    if (body.rawUrl !== undefined) {
      const rawUrlInput = typeof body.rawUrl === 'string' ? body.rawUrl.trim() : '';
      const parsedVideo = parseLectureVideoUrl(rawUrlInput);
      if (!parsedVideo.ok) {
        return NextResponse.json({ error: parsedVideo.error }, { status: 400 });
      }
      updates.provider = parsedVideo.provider;
      updates.raw_url = rawUrlInput;
      updates.video_id = parsedVideo.videoId;
    }

    if (body.durationMinutes !== undefined) {
      const durationRes = normalizeDuration(body.durationMinutes);
      if (!durationRes.ok) {
        return NextResponse.json({ error: durationRes.error }, { status: 400 });
      }
      updates.duration_minutes = durationRes.value;
    }

    if (body.notesUrl !== undefined) {
      const notesRes = validateSafeNotesUrl(
        typeof body.notesUrl === 'string' ? body.notesUrl : null
      );
      if (!notesRes.ok) {
        return NextResponse.json({ error: notesRes.error }, { status: 400 });
      }
      updates.notes_url = notesRes.url;
    }

    if (body.isPublished !== undefined) {
      updates.is_published = Boolean(body.isPublished);
    }

    if (body.expiresAt !== undefined) {
      const expiresRes = normalizeExpiresAt(body.expiresAt);
      if (!expiresRes.ok) {
        return NextResponse.json({ error: expiresRes.error }, { status: 400 });
      }
      updates.expires_at = expiresRes.value;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid fields provided for update.' },
        { status: 400 }
      );
    }

    updates.updated_at = new Date().toISOString();

    const { data, error } = await supabaseServer
      .from('recorded_lectures')
      .update(updates)
      .eq('id', id)
      .eq('academy_id', academyId)
      .select('*')
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: 'Recording not found.' }, { status: 404 });
    }

    const lecture = mapStaffRow(
      data as StaffLectureRow,
      {
        totalBatchStudents: 0,
        watchedCount: 0,
        absentCount: 0,
        absentCaughtUpCount: 0,
      },
      Date.now()
    );

    return NextResponse.json({ lecture });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update recorded lecture');
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticateAndCheckFlag(req);
  if (!auth.ok) return auth.response;
  const { session, academyId } = auth;

  if (session.role !== 'admin' && session.role !== 'teacher') {
    return NextResponse.json(
      { error: 'Forbidden: only admins and teachers can delete recordings.' },
      { status: 403 }
    );
  }

  try {
    let id = (req.nextUrl.searchParams.get('id') || '').trim();
    if (!id) {
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      if (body && typeof body.id === 'string') {
        id = body.id.trim();
      }
    }

    if (!UUID_RE.test(id)) {
      return NextResponse.json(
        { error: 'Valid lecture ID is required.' },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseServer
      .from('recorded_lectures')
      .delete()
      .eq('id', id)
      .eq('academy_id', academyId)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: 'Recording not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, id: data.id });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to delete recorded lecture');
  }
}
