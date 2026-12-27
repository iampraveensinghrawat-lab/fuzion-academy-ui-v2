import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getSessionFromRequest, SESSION_COOKIE_NAME, signSessionToken } from '@/lib/security/session';
import {
  getCloudRegistry,
  upsertCloudUser,
  patchCloudUser,
  deleteCloudUser,
  SyncedUserRecord,
} from '@/lib/serverSyncRegistry';
import { hashPassword } from '@/lib/security/password';
import {
  computeEarnedXp,
  findMatchingActivity,
  readActivityMapFresh,
} from '@/lib/xpEngine';
import {
  isSameAcademy,
  resolveAcademyBySlugOrId,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';
import { checkStudentQuota } from '@/lib/quotaGuard';
import {
  ensureActiveSqlAccount,
  GOOGLE_SIGNUP_COOKIE,
  verifyGoogleSignupToken,
} from '@/lib/security/googleAuth';
import { isValidStudentCode } from '@/lib/academyUserIds';

export const dynamic = 'force-dynamic';

const BUILTIN_STUDENT_EMAILS = ['student@fuzion.com', 'priya@fuzion.com'];
const STRICT_EMAIL_RE = /^[^\s@%_\\]+@[^\s@%_\\]+\.[^\s@%_\\]+$/;
const ALLOWED_STUDENT_STATUSES = new Set([
  'Active',
  'Pending',
  'Approved',
  'Inactive',
  'Suspended',
  'Graduated',
  'disabled',
  'active',
  'pending_approval',
]);

function normalizeStudentStatus(status?: string): 'Active' | 'Pending' | 'Approved' {
  const s = (status || '').trim().toLowerCase();
  if (s === 'pending' || s === 'pending_approval') return 'Pending';
  if (s === 'approved') return 'Approved';
  return 'Active';
}

function normalizeFeeHistory(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .slice(0, 50)
    .map((entry: any, idx: number) => ({
      id:
        typeof entry?.id === 'string' && entry.id.trim()
          ? entry.id.trim().slice(0, 60)
          : `fee-${Date.now()}-${idx}`,
      title:
        typeof entry?.title === 'string' && entry.title.trim()
          ? entry.title.trim().slice(0, 120)
          : 'Tuition Installment',
      amount:
        typeof entry?.amount === 'string' && entry.amount.trim()
          ? entry.amount.trim().slice(0, 40)
          : '₹0',
      date:
        typeof entry?.date === 'string' && entry.date.trim()
          ? entry.date.trim().slice(0, 40)
          : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      method:
        typeof entry?.method === 'string' && entry.method.trim()
          ? entry.method.trim().slice(0, 40)
          : 'UPI',
      status: (entry?.status === 'Unpaid' ? 'Unpaid' : 'Paid') as 'Paid' | 'Unpaid',
    }));
}

function normalizeFeeStatus(raw: unknown): 'Paid' | 'Unpaid' | 'Partial' | undefined {
  if (raw === 'Paid' || raw === 'Unpaid' || raw === 'Partial') return raw;
  return undefined;
}

function normalizeCourseDuration(raw: unknown): 3 | 6 | 12 | undefined {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
  if (n === 3 || n === 6 || n === 12) return n;
  return undefined;
}

function normalizeIsoTimestamp(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const parsed = new Date(raw.trim());
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

function mapCloudStudent(u: SyncedUserRecord) {
  const attendance = typeof u.attendance === 'number' ? u.attendance : u.attendanceRate ?? 100;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    mobile: u.mobile,
    phone: u.phone,
    studentCode: u.studentCode,
    batch: u.batch || 'B1-Evening',
    cefrLevel: u.cefrLevel || 'B1 Intermediate',
    xp: u.xp ?? 0,
    attendanceRate: u.attendanceRate ?? attendance,
    attendance,
    testMarks: u.testMarks || 'Pending',
    remarks: u.remarks || '',
    feeStatus: u.feeStatus || 'Unpaid',
    feeHistory: Array.isArray(u.feeHistory) ? u.feeHistory : [],
    status: normalizeStudentStatus(u.status),
    academyId: u.academyId,
    academySlug: u.academySlug,
    createdDate: u.createdDate,
    courseDurationMonths: u.courseDurationMonths ?? 3,
    enrolledAt: u.enrolledAt,
    certificateReleased: Boolean(u.certificateReleased),
    certificateReleasedBy: u.certificateReleasedBy,
    certificateReleasedAt: u.certificateReleasedAt,
  };
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const [dbRes, cloud, activityMap] = await Promise.all([
      supabaseServer.from('students').select('*').order('created_at', { ascending: false }),
      getCloudRegistry(),
      readActivityMapFresh(),
    ]);

    const sessionAcademyId = resolveSessionAcademyId(session);
    const deletedSet = new Set(cloud.deletedKeys);
    const cloudStudents = cloud.users
      .filter((u) => u.role === 'student')
      .filter((u) => isSameAcademy(u.academyId, sessionAcademyId))
      .filter((s) => !deletedSet.has(s.id) && !(s.email && deletedSet.has(s.email.toLowerCase())))
      .map(mapCloudStudent);

    let combined: any[] = cloudStudents;

    if (!dbRes.error) {
      const cloudByEmail = new Map(
        cloudStudents
          .filter((cs) => cs.email)
          .map((cs) => [cs.email.toLowerCase(), cs] as const)
      );

      const mappedDb = (dbRes.data || [])
        .filter((s: any) => isSameAcademy(s.academy_id, sessionAcademyId))
        .filter(
          (s: any) =>
            !deletedSet.has(s.id) && !(s.email && deletedSet.has(String(s.email).toLowerCase()))
        )
        .map((s: any) => {
          const emailLower = String(s.email || '').toLowerCase();
          const cloudMatch = emailLower ? cloudByEmail.get(emailLower) : undefined;
          return {
            id: cloudMatch?.id || s.id,
            name: cloudMatch?.name || s.name,
            email: emailLower,
            mobile: cloudMatch?.mobile ?? s.mobile,
            phone: cloudMatch?.phone ?? s.phone,
            studentCode: cloudMatch?.studentCode,
            batch: cloudMatch?.batch || s.batch || 'B1-Evening',
            cefrLevel: cloudMatch?.cefrLevel || s.cefr_level || 'B1 Intermediate',
            xp: cloudMatch?.xp ?? s.xp ?? 0,
            attendanceRate: cloudMatch?.attendanceRate ?? s.attendance_rate ?? 100,
            attendance: cloudMatch?.attendance ?? s.attendance ?? s.attendance_rate ?? 100,
            testMarks: cloudMatch?.testMarks || s.test_marks || 'Pending',
            remarks: cloudMatch?.remarks ?? s.remarks ?? '',
            feeStatus: cloudMatch?.feeStatus || 'Unpaid',
            feeHistory: cloudMatch?.feeHistory || [],
            status: cloudMatch?.status || normalizeStudentStatus(s.status),
            academyId: cloudMatch?.academyId || s.academy_id,
            academySlug: cloudMatch?.academySlug,
            createdDate: cloudMatch?.createdDate,
            courseDurationMonths: cloudMatch?.courseDurationMonths ?? 3,
            enrolledAt: cloudMatch?.enrolledAt || s.created_at,
            certificateReleased: Boolean(cloudMatch?.certificateReleased),
            certificateReleasedBy: cloudMatch?.certificateReleasedBy,
            certificateReleasedAt: cloudMatch?.certificateReleasedAt,
          };
        });

      // Merge without duplicating emails; prefer cloud fields if DB lacks them
      const seen = new Set(mappedDb.map((m: any) => m.email?.toLowerCase()).filter(Boolean));
      combined = [...mappedDb];
      for (const cs of cloudStudents) {
        const e = cs.email?.toLowerCase();
        if (e && seen.has(e)) continue;
        if (e) seen.add(e);
        combined.push(cs);
      }
    }

    // Always reflect real earned XP from the activity log (prevents stale 0 or fake 200)
    combined = combined.map((student: any) => {
      const matched = findMatchingActivity(activityMap, {
        id: student.id,
        email: student.email,
        studentCode: student.studentCode,
      });
      return {
        ...student,
        xp: computeEarnedXp(matched),
      };
    });

    if (session.role === 'admin' || session.role === 'teacher') {
      return NextResponse.json(
        {
          students: combined,
          deletedKeys: cloud.deletedKeys,
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (session.role === 'student') {
      const sessionEmail = session.email.toLowerCase();
      const ownRecords = combined.filter(
        (s: any) => s.email?.toLowerCase() === sessionEmail || s.id === session.userId
      );
      return NextResponse.json(
        { students: ownRecords, deletedKeys: [] },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (session.role === 'parent') {
      const parentAccount = cloud.users.find(
        (u) =>
          u.role === 'parent' &&
          isSameAcademy(u.academyId, sessionAcademyId) &&
          u.email.toLowerCase() === session.email.toLowerCase()
      );
      const linkedCodes = new Set(
        (parentAccount?.linkedStudentCodes || []).map((c) => c.trim().toUpperCase()).filter(Boolean)
      );
      const linkedChildren = combined.filter(
        (s: any) => s.studentCode && linkedCodes.has(String(s.studentCode).trim().toUpperCase())
      );
      return NextResponse.json(
        { students: linkedChildren, deletedKeys: [] },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch enrolled students', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 120) : '';
    const isSignup = body.mode === 'signup';
    let postSessionRole: string | null = null;
    let postSessionAcademyId: string | null = null;
    let postSessionAcademySlug: string | null = null;

    if (!isSignup) {
      const session = getSessionFromRequest(req);
      if (!session) {
        return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
      }
      if (session.role !== 'admin' && session.role !== 'teacher') {
        return NextResponse.json(
          { error: 'Forbidden: teacher or admin access required' },
          { status: 403 }
        );
      }
      postSessionRole = session.role;
      const resolvedPostAcademy = await resolveAcademyBySlugOrId({
        academyId: session.academyId,
        academySlug: session.academySlug,
      });
      postSessionAcademyId = resolvedPostAcademy.academyId;
      postSessionAcademySlug = resolvedPostAcademy.academySlug;
    }

    if (!name || !email) {
      return NextResponse.json({ error: 'Name and email are required' }, { status: 400 });
    }
    if (!STRICT_EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
    }

    // Never accept caller-supplied IDs on public signup (prevents UUID-collision overwrite)
    const requestedId = !isSignup && typeof body.id === 'string' && body.id.trim()
      ? body.id.trim().slice(0, 80)
      : '';
    const requestedIdLower = requestedId.toLowerCase();

    const cloud = await getCloudRegistry(true);

    // Block teachers from overwriting non-student accounts (admin/teacher/parent)
    if (!isSignup && postSessionRole === 'teacher') {
      const colliding = cloud.users.filter(
        (u) =>
          u.email.toLowerCase() === email ||
          (requestedIdLower && u.id.toLowerCase() === requestedIdLower)
      );
      if (colliding.some((u) => u.role !== 'student')) {
        return NextResponse.json(
          { error: 'Forbidden: teachers can only create or update student records' },
          { status: 403 }
        );
      }
    }

    // Enforce 1 Email = 1 User and 1 ID = 1 User on signup
    let verifiedGooglePicture: string | undefined;
    let verifiedGoogleAcademySlug: string | undefined;
    if (isSignup) {
      const rawGoogleCookie = req.cookies.get(GOOGLE_SIGNUP_COOKIE)?.value;
      const googlePayload = verifyGoogleSignupToken(
        rawGoogleCookie || body.googleSignupToken,
        email,
        'student'
      );
      if (!googlePayload) {
        return NextResponse.json(
          {
            error:
              'Google verification required. Please click "Sign up with Google" to verify your email address.',
          },
          { status: 400 }
        );
      }
      verifiedGooglePicture = googlePayload.picture;
      verifiedGoogleAcademySlug = googlePayload.academySlug;

      if (
        typeof body.password === 'string' &&
        body.password.length > 0 &&
        (body.password.length < 6 || body.password.length > 128)
      ) {
        return NextResponse.json(
          { error: 'Password must be between 6 and 128 characters.' },
          { status: 400 }
        );
      }

      if (
        BUILTIN_STUDENT_EMAILS.includes(email) ||
        cloud.users.some((s) => s.email?.toLowerCase() === email)
      ) {
        return NextResponse.json(
          { error: 'This email is already registered. Please log in instead.' },
          { status: 409 }
        );
      }

      const { data: existingDb } = await supabaseServer
        .from('students')
        .select('id, email')
        .eq('email', email)
        .limit(1);

      if (existingDb && existingDb.length > 0) {
        return NextResponse.json(
          { error: 'This email is already registered. Please log in instead.' },
          { status: 409 }
        );
      }
    }

    const rawAttendance = isSignup
      ? 100
      : typeof body.attendance === 'number' && Number.isFinite(body.attendance)
        ? body.attendance
        : typeof body.attendanceRate === 'number' && Number.isFinite(body.attendanceRate)
          ? body.attendanceRate
          : 100;
    const attendanceVal = Math.max(0, Math.min(100, Math.round(rawAttendance)));
    const xpVal =
      !isSignup && typeof body.xp === 'number' && Number.isFinite(body.xp)
        ? Math.max(0, Math.min(100_000, Math.round(body.xp)))
        : 0;

    const resolvedAcademy = !isSignup
      ? {
          academyId: postSessionAcademyId || resolveSessionAcademyId(null),
          academySlug: postSessionAcademySlug || '',
        }
      : await resolveAcademyBySlugOrId({
          academySlug:
            (typeof body.academySlug === 'string' && body.academySlug.trim()) ||
            verifiedGoogleAcademySlug ||
            undefined,
        });

    const quota = await checkStudentQuota(resolvedAcademy.academyId);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: quota.error,
          code: quota.code,
          current: quota.current,
          limit: quota.limit,
        },
        { status: 403 }
      );
    }

    const record: SyncedUserRecord = {
      id: isSignup ? crypto.randomUUID() : requestedId || crypto.randomUUID(),
      name,
      email,
      mobile: typeof body.mobile === 'string' ? body.mobile.trim().slice(0, 20) : undefined,
      phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 25) : undefined,
      role: 'student',
      batch: typeof body.batch === 'string' ? body.batch.trim().slice(0, 50) : 'B1-Evening',
      cefrLevel:
        typeof body.cefrLevel === 'string' ? body.cefrLevel.trim().slice(0, 50) : 'B1 Intermediate',
      xp: xpVal,
      attendanceRate: attendanceVal,
      attendance: attendanceVal,
      testMarks:
        !isSignup && typeof body.testMarks === 'string' && body.testMarks.trim()
          ? body.testMarks.trim().slice(0, 40)
          : undefined,
      remarks:
        !isSignup && typeof body.remarks === 'string' ? body.remarks.trim().slice(0, 500) : undefined,
      feeStatus: !isSignup ? normalizeFeeStatus(body.feeStatus) : 'Unpaid',
      feeHistory: !isSignup ? normalizeFeeHistory(body.feeHistory) : undefined,
      courseDurationMonths: normalizeCourseDuration(body.courseDurationMonths) ?? 3,
      enrolledAt: normalizeIsoTimestamp(body.enrolledAt) ?? new Date().toISOString(),
      certificateReleased: !isSignup && typeof body.certificateReleased === 'boolean' ? body.certificateReleased : false,
      status: isSignup
        ? 'Active'
        : body.status === 'Pending' || body.status === 'Approved' || body.status === 'Active'
          ? body.status
          : 'Active',
      studentCode:
        !isSignup && typeof body.studentCode === 'string' && isValidStudentCode(body.studentCode)
          ? body.studentCode.trim().toUpperCase().slice(0, 30)
          : undefined,
      avatar: isSignup ? verifiedGooglePicture : undefined,
      academyId: resolvedAcademy.academyId,
      academySlug: resolvedAcademy.academySlug,
      passwordHash: isSignup
        ? typeof body.password === 'string' && body.password.length >= 6 && body.password.length <= 128
          ? hashPassword(body.password)
          : hashPassword(crypto.randomBytes(32).toString('hex'))
        : undefined,
    };

    let saved: SyncedUserRecord;
    try {
      const upsertRes = await upsertCloudUser(record, { createOnly: isSignup });
      if (!upsertRes.persisted) {
        return NextResponse.json(
          { error: 'Unable to persist student record. Please try again.' },
          { status: 503 }
        );
      }
      saved = upsertRes.user;
    } catch (upsertErr: any) {
      if (upsertErr?.code === 'CONFLICT') {
        return NextResponse.json(
          { error: 'This email is already registered. Please log in instead.' },
          { status: 409 }
        );
      }
      throw upsertErr;
    }

    const { error: legacyUpsertErr } = await supabaseServer.from('students').upsert(
      [
        {
          id: saved.id,
          academy_id: saved.academyId || resolvedAcademy.academyId,
          name: saved.name,
          email: saved.email,
          mobile: saved.mobile,
          batch: saved.batch,
          cefr_level: saved.cefrLevel,
          xp: saved.xp,
          attendance_rate: saved.attendanceRate,
          status: saved.status,
        },
      ],
      { onConflict: 'email' }
    );
    if (legacyUpsertErr && legacyUpsertErr.message?.toLowerCase().includes('academy_id')) {
      await supabaseServer.from('students').upsert(
        [
          {
            id: saved.id,
            name: saved.name,
            email: saved.email,
            mobile: saved.mobile,
            batch: saved.batch,
            cefr_level: saved.cefrLevel,
            xp: saved.xp,
            attendance_rate: saved.attendanceRate,
            status: saved.status,
          },
        ],
        { onConflict: 'email' }
      );
    }

    const res = NextResponse.json({ success: true, student: mapCloudStudent(saved) });
    if (isSignup) {
      const { userId: authoritativeId, sessionVersion: authoritativeSv } =
        await ensureActiveSqlAccount(saved);
      const token = signSessionToken({
        userId: authoritativeId,
        email: saved.email,
        role: 'student',
        academyId: saved.academyId,
        academySlug: saved.academySlug,
        sv: authoritativeSv,
      });
      res.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
      res.cookies.set(GOOGLE_SIGNUP_COOKIE, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
      });
    }
    return res;
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to register student record', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await req.json();
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const idLower = id.toLowerCase();
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

    if (!id && !email) {
      return NextResponse.json({ error: 'Student id or email is required' }, { status: 400 });
    }
    if (email && !STRICT_EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    const isStaff = session.role === 'admin' || session.role === 'teacher';
    if (!isStaff) {
      const sessionEmail = session.email.toLowerCase();
      const idMatches = !idLower || idLower === session.userId.toLowerCase();
      const emailMatches = !email || email === sessionEmail;
      const isSelf = Boolean(id || email) && idMatches && emailMatches;
      if (!isSelf) {
        return NextResponse.json(
          { error: 'Forbidden: you can only update your own profile' },
          { status: 403 }
        );
      }
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const cloud = await getCloudRegistry(true);
    const matchingTargets = cloud.users.filter(
      (u) =>
        (idLower && u.id.toLowerCase() === idLower) ||
        (email && u.email.toLowerCase() === email)
    );

    if (matchingTargets.some((t) => !isSameAcademy(t.academyId, sessionAcademyId))) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    if (session.role === 'teacher') {
      if (matchingTargets.length === 0) {
        return NextResponse.json({ error: 'Student record not found' }, { status: 404 });
      }
      if (matchingTargets.some((t) => t.role !== 'student')) {
        return NextResponse.json(
          { error: 'Forbidden: teachers can only modify student accounts' },
          { status: 403 }
        );
      }
    }

    const target = matchingTargets[0];
    const canonicalId = target?.id || id;
    const canonicalEmail = target?.email.toLowerCase() || email;

    const updates: Partial<SyncedUserRecord> = {};
    if (typeof body.name === 'string' && body.name.trim()) {
      updates.name = body.name.trim().slice(0, 100);
    }
    if (typeof body.mobile === 'string') {
      updates.mobile = body.mobile.trim().slice(0, 20);
    }
    if (typeof body.phone === 'string') {
      updates.phone = body.phone.trim().slice(0, 25);
    }
    if (isStaff) {
      if (typeof body.batch === 'string' && body.batch.trim()) {
        updates.batch = body.batch.trim().slice(0, 50);
      }
      if (typeof body.cefrLevel === 'string' && body.cefrLevel.trim()) {
        updates.cefrLevel = body.cefrLevel.trim().slice(0, 50);
      }
      if (typeof body.testMarks === 'string') {
        updates.testMarks = body.testMarks.trim().slice(0, 40);
      }
      if (typeof body.remarks === 'string') {
        updates.remarks = body.remarks.trim().slice(0, 500);
      }
      if (typeof body.status === 'string' && body.status.trim()) {
        const candidateStatus = body.status.trim();
        if (!ALLOWED_STUDENT_STATUSES.has(candidateStatus)) {
          return NextResponse.json({ error: 'Invalid student status value' }, { status: 400 });
        }
        updates.status = candidateStatus;
      }
      const nextFeeStatus = normalizeFeeStatus(body.feeStatus);
      if (nextFeeStatus) {
        updates.feeStatus = nextFeeStatus;
      }
      const nextFeeHistory = normalizeFeeHistory(body.feeHistory);
      if (nextFeeHistory !== undefined) {
        updates.feeHistory = nextFeeHistory;
      }
      const nextDuration = normalizeCourseDuration(body.courseDurationMonths);
      if (nextDuration !== undefined) {
        updates.courseDurationMonths = nextDuration;
      }
      const nextEnrolledAt = normalizeIsoTimestamp(body.enrolledAt);
      if (nextEnrolledAt !== undefined) {
        updates.enrolledAt = nextEnrolledAt;
      }
      if (typeof body.certificateReleased === 'boolean') {
        updates.certificateReleased = body.certificateReleased;
        if (body.certificateReleased) {
          updates.certificateReleasedBy = session.email;
          updates.certificateReleasedAt = new Date().toISOString();
        } else {
          updates.certificateReleasedBy = '';
          updates.certificateReleasedAt = '';
        }
      }
      if (typeof body.xp === 'number' && Number.isFinite(body.xp)) {
        updates.xp = Math.max(0, Math.min(100_000, Math.round(body.xp)));
      }
      if (typeof body.attendance === 'number' && Number.isFinite(body.attendance)) {
        const clampedAtt = Math.max(0, Math.min(100, Math.round(body.attendance)));
        updates.attendance = clampedAtt;
        updates.attendanceRate = clampedAtt;
      } else if (typeof body.attendanceRate === 'number' && Number.isFinite(body.attendanceRate)) {
        const clampedAtt = Math.max(0, Math.min(100, Math.round(body.attendanceRate)));
        updates.attendanceRate = clampedAtt;
        updates.attendance = clampedAtt;
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No valid update fields provided' }, { status: 400 });
    }

    const { user: updated, persisted } = await patchCloudUser(
      { id: canonicalId, email: canonicalEmail },
      updates
    );
    if (updated && !persisted) {
      return NextResponse.json(
        { error: 'Unable to persist student record update. Please try again.' },
        { status: 503 }
      );
    }

    const dbUpdates: Record<string, unknown> = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.batch !== undefined) dbUpdates.batch = updates.batch;
    if (updates.cefrLevel !== undefined) dbUpdates.cefr_level = updates.cefrLevel;
    if (updates.status !== undefined) dbUpdates.status = updates.status;
    if (updates.xp !== undefined) dbUpdates.xp = updates.xp;
    if (updates.attendanceRate !== undefined) dbUpdates.attendance_rate = updates.attendanceRate;

    let dbError: unknown = null;
    if (Object.keys(dbUpdates).length > 0) {
      if (canonicalId) {
        let res = await supabaseServer
          .from('students')
          .update(dbUpdates)
          .eq('id', canonicalId)
          .eq('academy_id', sessionAcademyId);
        if (res.error && res.error.message?.toLowerCase().includes('academy_id')) {
          res = await supabaseServer.from('students').update(dbUpdates).eq('id', canonicalId);
        }
        dbError = res.error;
      } else if (canonicalEmail) {
        let res = await supabaseServer
          .from('students')
          .update(dbUpdates)
          .eq('email', canonicalEmail)
          .eq('academy_id', sessionAcademyId);
        if (res.error && res.error.message?.toLowerCase().includes('academy_id')) {
          res = await supabaseServer
            .from('students')
            .update(dbUpdates)
            .eq('email', canonicalEmail);
        }
        dbError = res.error;
      }
    }

    if (!updated && dbError) {
      return NextResponse.json({ error: 'Student record not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      student: updated ? mapCloudStudent(updated) : undefined,
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to update student record', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin' && session.role !== 'teacher') {
      return NextResponse.json(
        { error: 'Forbidden: teacher or admin access required' },
        { status: 403 }
      );
    }

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    const idLower = id.toLowerCase();
    const email = req.nextUrl.searchParams.get('email')?.trim().toLowerCase() || '';

    if (!id && !email) {
      return NextResponse.json({ error: 'Student id or email is required' }, { status: 400 });
    }
    if (email && !STRICT_EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const cloud = await getCloudRegistry(true);
    const matchingTargets = cloud.users.filter(
      (u) =>
        (idLower && u.id.toLowerCase() === idLower) ||
        (email && u.email.toLowerCase() === email)
    );

    if (matchingTargets.some((t) => !isSameAcademy(t.academyId, sessionAcademyId))) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    if (session.role === 'teacher') {
      if (matchingTargets.length === 0) {
        return NextResponse.json({ error: 'Student record not found' }, { status: 404 });
      }
      if (matchingTargets.length > 1 || matchingTargets.some((t) => t.role !== 'student')) {
        return NextResponse.json(
          { error: 'Forbidden: teachers can only delete a single verified student account' },
          { status: 403 }
        );
      }
    }

    const verifiedTarget = matchingTargets.length === 1 ? matchingTargets[0] : null;
    const deleteId = verifiedTarget ? verifiedTarget.id : id;
    const deleteEmail = verifiedTarget ? verifiedTarget.email.toLowerCase() : email;

    const { deletedKeys } = await deleteCloudUser({ id: deleteId, email: deleteEmail });

    if (deleteId) {
      const stdRes = await supabaseServer
        .from('students')
        .delete()
        .eq('id', deleteId)
        .eq('academy_id', sessionAcademyId);
      if (stdRes.error && stdRes.error.message?.toLowerCase().includes('academy_id')) {
        await supabaseServer.from('students').delete().eq('id', deleteId);
      }
      const acctBase = supabaseServer
        .from('user_accounts')
        .delete()
        .eq('id', deleteId)
        .eq('academy_id', sessionAcademyId);
      await (session.role === 'teacher' ? acctBase.eq('role', 'student') : acctBase);
    }
    if (deleteEmail) {
      const stdRes = await supabaseServer
        .from('students')
        .delete()
        .eq('email', deleteEmail)
        .eq('academy_id', sessionAcademyId);
      if (stdRes.error && stdRes.error.message?.toLowerCase().includes('academy_id')) {
        await supabaseServer.from('students').delete().eq('email', deleteEmail);
      }
      const acctBase = supabaseServer
        .from('user_accounts')
        .delete()
        .eq('email', deleteEmail)
        .eq('academy_id', sessionAcademyId);
      await (session.role === 'teacher' ? acctBase.eq('role', 'student') : acctBase);
    }

    return NextResponse.json({
      success: true,
      deletedKeys,
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to delete student record', 500);
  }
}
