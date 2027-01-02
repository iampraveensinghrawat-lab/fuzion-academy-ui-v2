import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';
import {
  checkAcademyAccessById,
  checkAcademyServiceEnabled,
} from '@/lib/academyAccessGuard';
import {
  ACTIVITY_XP_REWARDS,
  VALID_ACTIVITY_TYPES,
  requiresWinnersPhoto,
  validateActivityClosure,
  type ActivityType,
} from '@/lib/activityPlannerRules';
import {
  STUDENT_ACTIVITY_DIR,
  STUDENT_ACTIVITY_STORAGE_PATH,
  computeEarnedXp,
  computeUpdatedStreak,
  getAcademyTodayDate,
  type XpActivityEntry,
} from '@/lib/xpEngine';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function normalizeStudentKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '_').slice(0, 100);
}

async function awardBonusXpToStudents(
  awards: Array<{
    studentId: string;
    studentCode?: string | null;
    studentEmail?: string | null;
    studentName?: string | null;
    deltaXp: number;
  }>
): Promise<void> {
  const actionable = awards.filter((a) => a.deltaXp > 0);
  if (actionable.length === 0) return;

  const today = getAcademyTodayDate();
  const nowIso = new Date().toISOString();

  // Best-effort update to shared student-activity map & per-student file
  try {
    const res = await readPrivateJson<{
      activities?: Record<string, XpActivityEntry & Record<string, unknown>>;
    }>(STUDENT_ACTIVITY_STORAGE_PATH);
    const map: Record<string, XpActivityEntry & Record<string, unknown>> =
      res.ok && res.data?.activities && typeof res.data.activities === 'object'
        ? { ...res.data.activities }
        : {};

    for (const award of actionable) {
      const lookupCode = (award.studentCode || '').trim().toUpperCase();
      const lookupEmail = (award.studentEmail || '').trim().toLowerCase();
      const lookupId = award.studentId.trim();

      let matchedKey: string | null = null;
      for (const [k, rec] of Object.entries(map)) {
        if (!rec || typeof rec !== 'object') continue;
        if (
          (lookupCode &&
            (rec.studentCode?.trim().toUpperCase() === lookupCode ||
              rec.studentKey?.trim().toUpperCase() === lookupCode)) ||
          (lookupEmail &&
            (rec.studentEmail?.trim().toLowerCase() === lookupEmail ||
              rec.studentKey?.trim().toLowerCase() === lookupEmail)) ||
          (lookupId &&
            (rec.studentId?.trim() === lookupId || rec.studentKey?.trim() === lookupId))
        ) {
          matchedKey = k;
          break;
        }
      }

      const key =
        matchedKey ||
        lookupEmail ||
        lookupCode ||
        normalizeStudentKey(lookupId || award.studentName || 'student');
      const existing = map[key] || {
        studentKey: key,
        studentId: lookupId,
        studentCode: lookupCode || undefined,
        studentEmail: lookupEmail || undefined,
        studentName: award.studentName || undefined,
        totalTimeSeconds: 0,
        todayTimeSeconds: 0,
        todayDate: today,
        gamesPlayedCount: 0,
        recentGames: [],
        quizzesSolvedCount: 0,
        avgQuizScorePct: 0,
        quizAttempts: [],
        lastActiveAt: nowIso,
      };

      const nextXp = computeEarnedXp(existing) + award.deltaXp;
      const updated = {
        ...existing,
        totalXpEarned: nextXp,
        streakDays: computeUpdatedStreak(
          typeof existing.lastPracticeDate === 'string' ? existing.lastPracticeDate : undefined,
          typeof existing.streakDays === 'number' ? existing.streakDays : 0,
          today
        ),
        lastPracticeDate: today,
        lastActiveAt: nowIso,
      };
      map[key] = updated;

      // Also sync per-student activity shard if present
      const safeFileKey = normalizeStudentKey(key);
      if (safeFileKey) {
        const shardPath = `${STUDENT_ACTIVITY_DIR}/${safeFileKey}.json`;
        const shard = await readPrivateJson<XpActivityEntry & Record<string, unknown>>(shardPath);
        if (shard.ok && shard.data && typeof shard.data === 'object') {
          await writePrivateJson(shardPath, {
            ...shard.data,
            totalXpEarned: computeEarnedXp(shard.data) + award.deltaXp,
            lastActiveAt: nowIso,
          }).catch(() => {});
        }
      }
    }

    await writePrivateJson(STUDENT_ACTIVITY_STORAGE_PATH, { activities: map });
  } catch {
    // Non-blocking XP sync — closure must succeed even if storage shard is unavailable
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const access = await checkAcademyAccessById(sessionAcademyId);
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'This coaching center portal is currently paused or unavailable.' },
        { status: 403 }
      );
    }
    const enabled = await checkAcademyServiceEnabled(
      sessionAcademyId,
      'activity_planner_enabled'
    );
    if (!enabled) {
      return NextResponse.json(
        { error: 'Activity Planner & Gallery is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const { data: rawActivities, error: actErr } = await supabaseServer
      .from('center_activities')
      .select('*')
      .eq('academy_id', sessionAcademyId)
      .order('event_date', { ascending: true })
      .order('created_at', { ascending: false });

    if (actErr) {
      if (isMissingTableError(actErr)) {
        return NextResponse.json({ activities: [], schemaMissing: true });
      }
      return safeErrorResponse(actErr, 'Failed to load center activities', 500);
    }

    const [regsRes, photosRes] = await Promise.all([
      supabaseServer
        .from('activity_registrations')
        .select('*')
        .eq('academy_id', sessionAcademyId)
        .order('registered_at', { ascending: true }),
      supabaseServer
        .from('center_gallery_items')
        .select('*')
        .eq('academy_id', sessionAcademyId)
        .not('activity_id', 'is', null)
        .order('created_at', { ascending: true }),
    ]);

    const regs = Array.isArray(regsRes.data) ? regsRes.data : [];
    const photos = Array.isArray(photosRes.data) ? photosRes.data : [];
    const isStaff = session.role === 'admin' || session.role === 'teacher';

    const regsByActivity = new Map<string, any[]>();
    for (const r of regs) {
      if (!isSameAcademy(r.academy_id, sessionAcademyId)) continue;
      const list = regsByActivity.get(r.activity_id) || [];
      list.push(r);
      regsByActivity.set(r.activity_id, list);
    }

    const photosByActivity = new Map<string, { participants: any[]; winners: any[] }>();
    for (const p of photos) {
      if (!p.activity_id || !isSameAcademy(p.academy_id, sessionAcademyId)) continue;
      const bucket = photosByActivity.get(p.activity_id) || { participants: [], winners: [] };
      const mapped = {
        id: String(p.id),
        activityId: String(p.activity_id),
        albumCategory: String(p.album_category),
        albumTitle: String(p.album_title),
        caption: p.caption || null,
        eventDate: String(p.event_date),
        storagePath: String(p.storage_path),
        imageUrl: String(p.image_url),
        createdAt: String(p.created_at),
      };
      if (p.album_category === 'activity_winners') {
        bucket.winners.push(mapped);
      } else if (p.album_category === 'activity_participants') {
        bucket.participants.push(mapped);
      }
      photosByActivity.set(p.activity_id, bucket);
    }

    const callerId = session.userId;
    const callerEmail = (session.email || '').trim().toLowerCase();

    const activities = (rawActivities || [])
      .filter((a: any) => isSameAcademy(a.academy_id, sessionAcademyId))
      .map((a: any) => {
        const aRegs = regsByActivity.get(a.id) || [];
        const photoBucket = photosByActivity.get(a.id) || { participants: [], winners: [] };
        const myRegRaw = aRegs.find(
          (r: any) =>
            r.student_id === callerId ||
            (callerEmail && (r.student_email || '').trim().toLowerCase() === callerEmail)
        );

        const mappedRegs = isStaff
          ? aRegs.map((r: any) => ({
              id: String(r.id),
              studentId: String(r.student_id),
              studentCode: r.student_code || null,
              studentName: String(r.student_name),
              studentEmail: r.student_email || null,
              batchName: r.batch_name || null,
              attended: Boolean(r.attended),
              placement: r.placement === '1st' || r.placement === '2nd' ? r.placement : null,
              xpAwarded: Number(r.xp_awarded) || 0,
              registeredAt: String(r.registered_at),
            }))
          : session.role === 'parent'
            ? aRegs.map((r: any) => ({
                id: String(r.id),
                studentId: String(r.student_id),
                studentCode: r.student_code || null,
                studentName: String(r.student_name),
                batchName: r.batch_name || null,
                attended: Boolean(r.attended),
                placement: r.placement === '1st' || r.placement === '2nd' ? r.placement : null,
                xpAwarded: Number(r.xp_awarded) || 0,
                registeredAt: String(r.registered_at),
              }))
            : [];

        return {
          id: String(a.id),
          academyId: String(a.academy_id),
          title: String(a.title),
          description: a.description || null,
          activityType: String(a.activity_type) as ActivityType,
          targetBatch: String(a.target_batch || 'All Batches'),
          eventDate: String(a.event_date),
          startTime: a.start_time || null,
          endTime: a.end_time || null,
          venue: a.venue || null,
          maxSeats: typeof a.max_seats === 'number' ? a.max_seats : null,
          registrationDeadline: a.registration_deadline || null,
          status: String(a.status || 'scheduled') as 'scheduled' | 'closed' | 'cancelled',
          firstPlaceStudentId: a.first_place_student_id || null,
          firstPlaceStudentName: a.first_place_student_name || null,
          secondPlaceStudentId: a.second_place_student_id || null,
          secondPlaceStudentName: a.second_place_student_name || null,
          closureNotes: a.closure_notes || null,
          closedAt: a.closed_at || null,
          closedBy: a.closed_by || null,
          createdBy: a.created_by || null,
          createdAt: String(a.created_at),
          registrationCount: aRegs.length,
          myRegistration: myRegRaw
            ? {
                id: String(myRegRaw.id),
                attended: Boolean(myRegRaw.attended),
                placement:
                  myRegRaw.placement === '1st' || myRegRaw.placement === '2nd'
                    ? myRegRaw.placement
                    : null,
                xpAwarded: Number(myRegRaw.xp_awarded) || 0,
              }
            : null,
          registrations: mappedRegs,
          participantPhotos: photoBucket.participants,
          winnersPhotos: photoBucket.winners,
          requiresWinnersPhoto: requiresWinnersPhoto(String(a.activity_type)),
        };
      });

    return NextResponse.json(
      { activities, schemaMissing: false },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to fetch activities', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin' && session.role !== 'teacher') {
      return NextResponse.json({ error: 'Forbidden: faculty access required' }, { status: 403 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const access = await checkAcademyAccessById(sessionAcademyId);
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'This coaching center portal is currently paused or unavailable.' },
        { status: 403 }
      );
    }
    const enabled = await checkAcademyServiceEnabled(
      sessionAcademyId,
      'activity_planner_enabled'
    );
    if (!enabled) {
      return NextResponse.json(
        { error: 'Activity Planner & Gallery is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const title = String(body.title || '').trim().slice(0, 140);
    const activityType = String(body.activityType || '').trim() as ActivityType;
    const eventDate = String(body.eventDate || '').trim();
    const targetBatch = String(body.targetBatch || 'All Batches').trim().slice(0, 80) || 'All Batches';
    const description = String(body.description || '').trim().slice(0, 800) || null;
    const startTime = String(body.startTime || '').trim().slice(0, 20) || null;
    const endTime = String(body.endTime || '').trim().slice(0, 20) || null;
    const venue = String(body.venue || '').trim().slice(0, 120) || null;
    const maxSeatsRaw = body.maxSeats;
    const maxSeats =
      maxSeatsRaw !== null && maxSeatsRaw !== undefined && String(maxSeatsRaw).trim() !== ''
        ? Math.max(1, Math.min(2000, Math.round(Number(maxSeatsRaw))))
        : null;
    const registrationDeadline =
      typeof body.registrationDeadline === 'string' && body.registrationDeadline.trim()
        ? body.registrationDeadline.trim()
        : null;

    if (!title) {
      return NextResponse.json({ error: 'Activity title is required.' }, { status: 400 });
    }
    if (!VALID_ACTIVITY_TYPES.has(activityType)) {
      return NextResponse.json({ error: 'Please select a valid activity type.' }, { status: 400 });
    }
    if (!DATE_RE.test(eventDate)) {
      return NextResponse.json({ error: 'Valid event date (YYYY-MM-DD) is required.' }, { status: 400 });
    }

    const { data, error } = await supabaseServer
      .from('center_activities')
      .insert({
        academy_id: sessionAcademyId,
        title,
        description,
        activity_type: activityType,
        target_batch: targetBatch,
        event_date: eventDate,
        start_time: startTime,
        end_time: endTime,
        venue,
        max_seats: Number.isFinite(maxSeats) ? maxSeats : null,
        registration_deadline: registrationDeadline,
        status: 'scheduled',
        created_by: session.email,
      })
      .select('*')
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          { error: 'Please run the Activity Planner SQL migration in Supabase first.' },
          { status: 503 }
        );
      }
      return safeErrorResponse(error, 'Failed to schedule activity', 500);
    }

    return NextResponse.json({ success: true, activity: data });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to create activity', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const access = await checkAcademyAccessById(sessionAcademyId);
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'This coaching center portal is currently paused or unavailable.' },
        { status: 403 }
      );
    }
    const enabled = await checkAcademyServiceEnabled(
      sessionAcademyId,
      'activity_planner_enabled'
    );
    if (!enabled) {
      return NextResponse.json(
        { error: 'Activity Planner & Gallery is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || '').trim();
    const activityId = String(body.activityId || body.id || '').trim();

    if (!UUID_RE.test(activityId)) {
      return NextResponse.json({ error: 'Valid activity ID is required.' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await supabaseServer
      .from('center_activities')
      .select('*')
      .eq('id', activityId)
      .eq('academy_id', sessionAcademyId)
      .maybeSingle();

    if (fetchErr) {
      if (isMissingTableError(fetchErr)) {
        return NextResponse.json(
          { error: 'Please run the Activity Planner SQL migration in Supabase first.' },
          { status: 503 }
        );
      }
      return safeErrorResponse(fetchErr, 'Failed to look up activity', 500);
    }
    if (!existing || !isSameAcademy(existing.academy_id, sessionAcademyId)) {
      return NextResponse.json({ error: 'Activity not found.' }, { status: 404 });
    }

    // 1. Student Register / Unregister
    if (action === 'register' || action === 'unregister') {
      if (session.role !== 'student') {
        return NextResponse.json(
          { error: 'Only students can register for activities.' },
          { status: 403 }
        );
      }
      if (existing.status !== 'scheduled') {
        return NextResponse.json(
          { error: 'Registration is closed for this activity.' },
          { status: 400 }
        );
      }

      if (action === 'unregister') {
        await supabaseServer
          .from('activity_registrations')
          .delete()
          .eq('academy_id', sessionAcademyId)
          .eq('activity_id', activityId)
          .eq('student_id', session.userId);
        return NextResponse.json({ success: true, registered: false });
      }

      if (existing.registration_deadline) {
        const deadlineMs = Date.parse(String(existing.registration_deadline));
        if (!Number.isNaN(deadlineMs) && Date.now() > deadlineMs) {
          return NextResponse.json(
            { error: 'The registration deadline for this activity has passed.' },
            { status: 400 }
          );
        }
      }

      if (typeof existing.max_seats === 'number' && existing.max_seats > 0) {
        const { count } = await supabaseServer
          .from('activity_registrations')
          .select('id', { count: 'exact', head: true })
          .eq('academy_id', sessionAcademyId)
          .eq('activity_id', activityId);
        if ((count || 0) >= existing.max_seats) {
          const { data: already } = await supabaseServer
            .from('activity_registrations')
            .select('id')
            .eq('academy_id', sessionAcademyId)
            .eq('activity_id', activityId)
            .eq('student_id', session.userId)
            .maybeSingle();
          if (!already) {
            return NextResponse.json(
              { error: 'All seats for this activity are full.' },
              { status: 400 }
            );
          }
        }
      }

      const studentName = String(body.studentName || session.email.split('@')[0] || 'Student').trim().slice(0, 120);
      const studentCode = body.studentCode ? String(body.studentCode).trim().slice(0, 40) : null;
      const batchName = body.batchName ? String(body.batchName).trim().slice(0, 80) : null;

      const { error: regErr } = await supabaseServer.from('activity_registrations').upsert(
        {
          academy_id: sessionAcademyId,
          activity_id: activityId,
          student_id: session.userId,
          student_code: studentCode,
          student_name: studentName,
          student_email: session.email,
          batch_name: batchName,
        },
        { onConflict: 'activity_id,student_id' }
      );

      if (regErr) {
        return safeErrorResponse(regErr, 'Could not register for activity', 500);
      }
      return NextResponse.json({ success: true, registered: true });
    }

    // Staff-only actions below
    if (session.role !== 'admin' && session.role !== 'teacher') {
      return NextResponse.json({ error: 'Forbidden: faculty access required' }, { status: 403 });
    }

    // 2. Cancel Activity
    if (action === 'cancel') {
      const { error: cancelErr } = await supabaseServer
        .from('center_activities')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', activityId)
        .eq('academy_id', sessionAcademyId);
      if (cancelErr) {
        return safeErrorResponse(cancelErr, 'Failed to cancel activity', 500);
      }
      return NextResponse.json({ success: true, status: 'cancelled' });
    }

    // 3. Smart Photo-Gated Closure + Attendance + Winner Tagging + Bonus XP
    if (action === 'close') {
      const { data: galleryRows, error: galErr } = await supabaseServer
        .from('center_gallery_items')
        .select('id, album_category')
        .eq('academy_id', sessionAcademyId)
        .eq('activity_id', activityId);

      if (galErr) {
        return safeErrorResponse(galErr, 'Could not verify closure proof photos', 500);
      }

      const participantPhotoCount = (galleryRows || []).filter(
        (g: any) => g.album_category === 'activity_participants'
      ).length;
      const winnersPhotoCount = (galleryRows || []).filter(
        (g: any) => g.album_category === 'activity_winners'
      ).length;

      const closureCheck = validateActivityClosure({
        activityType: String(existing.activity_type),
        participantPhotoCount,
        winnersPhotoCount,
      });

      if (!closureCheck.ok) {
        return NextResponse.json(
          {
            error: closureCheck.error,
            missing: closureCheck.missing,
            participantPhotoCount,
            winnersPhotoCount,
          },
          { status: 400 }
        );
      }

      const attendedIds = new Set<string>(
        Array.isArray(body.attendedStudentIds)
          ? body.attendedStudentIds.map((v) => String(v))
          : []
      );
      const firstPlaceStudentId = body.firstPlaceStudentId
        ? String(body.firstPlaceStudentId).trim()
        : null;
      const secondPlaceStudentId = body.secondPlaceStudentId
        ? String(body.secondPlaceStudentId).trim()
        : null;
      const closureNotes = body.closureNotes
        ? String(body.closureNotes).trim().slice(0, 600)
        : null;

      if (
        firstPlaceStudentId &&
        secondPlaceStudentId &&
        firstPlaceStudentId === secondPlaceStudentId
      ) {
        return NextResponse.json(
          { error: '1st place and 2nd place winners must be different students.' },
          { status: 400 }
        );
      }

      const { data: regs } = await supabaseServer
        .from('activity_registrations')
        .select('*')
        .eq('academy_id', sessionAcademyId)
        .eq('activity_id', activityId);

      let firstPlaceName: string | null = body.firstPlaceStudentName
        ? String(body.firstPlaceStudentName).trim().slice(0, 120)
        : null;
      let secondPlaceName: string | null = body.secondPlaceStudentName
        ? String(body.secondPlaceStudentName).trim().slice(0, 120)
        : null;

      const xpAwards: Array<{
        studentId: string;
        studentCode?: string | null;
        studentEmail?: string | null;
        studentName?: string | null;
        deltaXp: number;
      }> = [];

      for (const r of regs || []) {
        const sid = String(r.student_id);
        const isFirst = Boolean(firstPlaceStudentId && sid === firstPlaceStudentId);
        const isSecond = Boolean(secondPlaceStudentId && sid === secondPlaceStudentId);
        const attended = attendedIds.has(sid) || isFirst || isSecond;
        const placement: '1st' | '2nd' | null = isFirst ? '1st' : isSecond ? '2nd' : null;

        if (isFirst) firstPlaceName = String(r.student_name);
        if (isSecond) secondPlaceName = String(r.student_name);

        const targetXp = isFirst
          ? ACTIVITY_XP_REWARDS.firstPlace
          : isSecond
            ? ACTIVITY_XP_REWARDS.secondPlace
            : attended
              ? ACTIVITY_XP_REWARDS.attended
              : 0;
        const prevXp = Number(r.xp_awarded) || 0;
        const deltaXp = Math.max(0, targetXp - prevXp);
        const nextXpAwarded = Math.max(prevXp, targetXp);

        await supabaseServer
          .from('activity_registrations')
          .update({
            attended,
            placement,
            xp_awarded: nextXpAwarded,
          })
          .eq('id', r.id)
          .eq('academy_id', sessionAcademyId);

        if (deltaXp > 0) {
          xpAwards.push({
            studentId: sid,
            studentCode: r.student_code,
            studentEmail: r.student_email,
            studentName: r.student_name,
            deltaXp,
          });
        }
      }

      if (xpAwards.length > 0) {
        await awardBonusXpToStudents(xpAwards);
      }

      const { data: updated, error: closeErr } = await supabaseServer
        .from('center_activities')
        .update({
          status: 'closed',
          first_place_student_id: firstPlaceStudentId,
          first_place_student_name: firstPlaceName,
          second_place_student_id: secondPlaceStudentId,
          second_place_student_name: secondPlaceName,
          closure_notes: closureNotes,
          closed_at: new Date().toISOString(),
          closed_by: session.email,
          updated_at: new Date().toISOString(),
        })
        .eq('id', activityId)
        .eq('academy_id', sessionAcademyId)
        .select('*')
        .single();

      if (closeErr) {
        return safeErrorResponse(closeErr, 'Failed to close activity', 500);
      }

      return NextResponse.json({
        success: true,
        activity: updated,
        xpAwardedCount: xpAwards.length,
        message: 'Activity closed with verified photo proof!',
      });
    }

    // 4. Generic Metadata Update
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.title === 'string' && body.title.trim()) {
      patch.title = body.title.trim().slice(0, 140);
    }
    if (typeof body.description === 'string') {
      patch.description = body.description.trim().slice(0, 800) || null;
    }
    if (typeof body.eventDate === 'string' && DATE_RE.test(body.eventDate.trim())) {
      patch.event_date = body.eventDate.trim();
    }
    if (typeof body.startTime === 'string') patch.start_time = body.startTime.trim().slice(0, 20) || null;
    if (typeof body.endTime === 'string') patch.end_time = body.endTime.trim().slice(0, 20) || null;
    if (typeof body.venue === 'string') patch.venue = body.venue.trim().slice(0, 120) || null;
    if (typeof body.targetBatch === 'string' && body.targetBatch.trim()) {
      patch.target_batch = body.targetBatch.trim().slice(0, 80);
    }

    const { data: updated, error: updErr } = await supabaseServer
      .from('center_activities')
      .update(patch)
      .eq('id', activityId)
      .eq('academy_id', sessionAcademyId)
      .select('*')
      .single();

    if (updErr) {
      return safeErrorResponse(updErr, 'Failed to update activity', 500);
    }
    return NextResponse.json({ success: true, activity: updated });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update activity', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin' && session.role !== 'teacher') {
      return NextResponse.json({ error: 'Forbidden: faculty access required' }, { status: 403 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const access = await checkAcademyAccessById(sessionAcademyId);
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'This coaching center portal is currently paused or unavailable.' },
        { status: 403 }
      );
    }
    const enabled = await checkAcademyServiceEnabled(
      sessionAcademyId,
      'activity_planner_enabled'
    );
    if (!enabled) {
      return NextResponse.json(
        { error: 'Activity Planner & Gallery is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Valid activity ID is required.' }, { status: 400 });
    }

    const { error } = await supabaseServer
      .from('center_activities')
      .delete()
      .eq('id', id)
      .eq('academy_id', sessionAcademyId);

    if (error) {
      return safeErrorResponse(error, 'Failed to delete activity', 500);
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to delete activity', 500);
  }
}
