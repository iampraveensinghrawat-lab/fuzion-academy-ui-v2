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
  sanitizeUserRecord,
  SyncedUserRecord,
} from '@/lib/serverSyncRegistry';
import { hashPassword } from '@/lib/security/password';
import {
  isSameAcademy,
  resolveAcademyBySlugOrId,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';
import { checkStudentQuota, checkTeacherQuota } from '@/lib/quotaGuard';
import { verifyTeacherInvitationCode } from '@/lib/security/teacherInvites';
import {
  ensureActiveSqlAccount,
  GOOGLE_SIGNUP_COOKIE,
  verifyGoogleSignupToken,
} from '@/lib/security/googleAuth';
import {
  checkAccountBackoff,
  checkSharedRateLimit,
  recordAuthAttempt,
} from '@/lib/security/rateLimit';
import { isValidStudentCode, isValidTeacherCode } from '@/lib/academyUserIds';

export const dynamic = 'force-dynamic';

const STRICT_EMAIL_RE = /^[^\s@%_\\]+@[^\s@%_\\]+\.[^\s@%_\\]+$/;
const VALID_USER_STATUSES = new Set([
  'active',
  'pending_approval',
  'disabled',
  'suspended',
  'unverified',
]);

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: admin access required' }, { status: 403 });
    }

    const [studentsRes, cloud] = await Promise.all([
      supabaseServer.from('students').select('*').order('created_at', { ascending: false }),
      getCloudRegistry(),
    ]);

    const callerRecord = session.impersonatedBy
      ? undefined
      : cloud.users.find(
          (u) =>
            u.id === session.userId ||
            u.email.trim().toLowerCase() === session.email.trim().toLowerCase()
        );
    const { academyId: sessionAcademyId, academySlug: sessionAcademySlug } =
      await resolveAcademyBySlugOrId({
        academyId: callerRecord?.academyId || session.academyId,
        academySlug: callerRecord?.academySlug || session.academySlug,
      });
    const deletedSet = new Set(cloud.deletedKeys);
    const combined: SyncedUserRecord[] = [];
    const seenEmails = new Set<string>();

    // 1. Primary source: cloud registry (strictly scoped to caller's academy)
    for (const m of cloud.users) {
      if (!isSameAcademy(m.academyId, sessionAcademyId)) continue;
      const emailLower = m.email.toLowerCase();
      if (seenEmails.has(emailLower)) continue;
      if (deletedSet.has(m.id) || deletedSet.has(emailLower)) continue;
      seenEmails.add(emailLower);
      combined.push({
        ...sanitizeUserRecord(m),
        academyId: sessionAcademyId,
        academySlug: sessionAcademySlug,
      });
    }

    // 2. Merge any legacy rows from students table if not already present
    if (studentsRes.data && Array.isArray(studentsRes.data)) {
      for (const s of studentsRes.data) {
        if (!isSameAcademy(s.academy_id, sessionAcademyId)) continue;
        const emailLower = (s.email || '').trim().toLowerCase();
        if (!emailLower || seenEmails.has(emailLower)) continue;
        if (deletedSet.has(s.id) || deletedSet.has(emailLower)) continue;
        seenEmails.add(emailLower);
        combined.push({
          id: s.id,
          name: s.name || s.full_name || emailLower.split('@')[0],
          email: emailLower,
          mobile: s.mobile,
          role: 'student',
          status: (s.status || 'active').toLowerCase() === 'pending' ? 'pending_approval' : 'active',
          batch: s.batch || 'B1-Evening',
          cefrLevel: s.cefr_level || 'B1 Intermediate',
          xp: s.xp ?? 0,
          attendanceRate: s.attendance_rate ?? 100,
          academyId: sessionAcademyId,
          academySlug: sessionAcademySlug,
        });
      }
    }

    return NextResponse.json(
      {
        users: combined,
        deletedKeys: cloud.deletedKeys,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch user roster', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    const isAdmin = session?.role === 'admin';

    const body = await req.json();
    const isSignup = body.mode === 'signup';

    if (!isAdmin && !isSignup) {
      if (!session) {
        return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
      }
      return NextResponse.json({ error: 'Forbidden: admin access required' }, { status: 403 });
    }

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 120) : '';
    const role: SyncedUserRecord['role'] = isAdmin
      ? body.role === 'teacher' || body.role === 'parent' || body.role === 'admin'
        ? body.role
        : 'student'
      : body.role === 'teacher'
        ? 'teacher'
        : body.role === 'parent'
          ? 'parent'
          : 'student';

    if (!name || !email) {
      return NextResponse.json({ error: 'Name and email are required' }, { status: 400 });
    }
    if (!STRICT_EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
    }

    // Never trust client-supplied IDs on public signup (prevents UUID-collision overwrite)
    const requestedId =
      !isSignup && typeof body.id === 'string' && body.id.trim()
        ? body.id.trim().slice(0, 80)
        : '';

    // Enforce 1 Email = 1 User and 1 ID = 1 User on signup
    let verifiedGooglePicture: string | undefined;
    let verifiedGoogleAcademySlug: string | undefined;
    if (isSignup) {
      if (!isAdmin) {
        const rawGoogleCookie = req.cookies.get(GOOGLE_SIGNUP_COOKIE)?.value;
        const googlePayload = verifyGoogleSignupToken(
          rawGoogleCookie || body.googleSignupToken,
          email,
          role === 'teacher' || role === 'parent' ? role : 'student'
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
      }

      if (
        typeof body.password === 'string' &&
        body.password.length > 0 &&
        (body.password.length < 6 || body.password.length > 128)
      ) {
        return NextResponse.json(
          { error: 'Password must be between 6 and 128 characters' },
          { status: 400 }
        );
      }

      const cloud = await getCloudRegistry(true);
      if (cloud.users.some((u) => u.email.toLowerCase() === email)) {
        return NextResponse.json(
          { error: 'This email is already registered. Please log in instead.' },
          { status: 409 }
        );
      }

      const { data: existingDb } = await supabaseServer
        .from('user_accounts')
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

    const forcedStatus =
      role === 'teacher' ? 'pending_approval' : 'active';

    const invitationCodeUsed =
      typeof body.invitationCodeUsed === 'string'
        ? body.invitationCodeUsed.trim().toUpperCase().slice(0, 40)
        : undefined;

    if (!isAdmin && role === 'teacher') {
      const inviteKey = `teacher-invite:${email}`;
      const inviteShared = await checkSharedRateLimit(inviteKey, 5, 900);
      if (inviteShared.ok && !inviteShared.allowed) {
        return NextResponse.json(
          {
            error: `Too many failed invitation code attempts. Please wait ${inviteShared.retryAfterSeconds}s before retrying.`,
          },
          { status: 429, headers: { 'Retry-After': String(inviteShared.retryAfterSeconds) } }
        );
      }
      const inviteBackoff = checkAccountBackoff(inviteKey);
      if (!inviteBackoff.allowed) {
        return NextResponse.json(
          {
            error: `Too many failed invitation code attempts. Please wait ${inviteBackoff.retryAfterSeconds}s before retrying.`,
          },
          { status: 429, headers: { 'Retry-After': String(inviteBackoff.retryAfterSeconds) } }
        );
      }

      const inviteCheck = await verifyTeacherInvitationCode(invitationCodeUsed || '', {
        consume: true,
        email,
      });
      if (!inviteCheck.valid) {
        recordAuthAttempt(inviteKey, false);
        return NextResponse.json(
          {
            error:
              inviteCheck.error ||
              'Invalid or expired Teacher Invitation Code. Please obtain an authorised invitation code from administration.',
          },
          { status: 400 }
        );
      }
      recordAuthAttempt(inviteKey, true);
    }

    const targetAcademy = isAdmin
      ? await resolveAcademyBySlugOrId({
          academyId: session?.academyId,
          academySlug: session?.academySlug,
        })
      : await resolveAcademyBySlugOrId({
          academySlug:
            (typeof body.academySlug === 'string' && body.academySlug.trim()) ||
            verifiedGoogleAcademySlug ||
            undefined,
        });

    const record: SyncedUserRecord = {
      id: isSignup ? crypto.randomUUID() : requestedId || crypto.randomUUID(),
      name,
      email,
      mobile: typeof body.mobile === 'string' ? body.mobile.trim().slice(0, 20) : '',
      role,
      status: isAdmin && typeof body.status === 'string' ? body.status : forcedStatus,
      studentCode:
        isAdmin && typeof body.studentCode === 'string' && isValidStudentCode(body.studentCode)
          ? body.studentCode.trim().toUpperCase().slice(0, 30)
          : undefined,
      teacherCode:
        isAdmin && typeof body.teacherCode === 'string' && isValidTeacherCode(body.teacherCode)
          ? body.teacherCode.trim().toUpperCase().slice(0, 30)
          : undefined,
      batch: typeof body.batch === 'string' && body.batch.trim() ? body.batch.trim().slice(0, 50) : 'B1-Evening',
      cefrLevel:
        typeof body.cefrLevel === 'string' && body.cefrLevel.trim()
          ? body.cefrLevel.trim().slice(0, 50)
          : 'B1 Intermediate',
      course: typeof body.course === 'string' ? body.course.trim().slice(0, 120) : undefined,
      xp: isAdmin && typeof body.xp === 'number' ? body.xp : 0,
      attendanceRate: isAdmin && typeof body.attendanceRate === 'number' ? body.attendanceRate : 100,
      attendance: isAdmin && typeof body.attendance === 'number' ? body.attendance : undefined,
      testMarks: isAdmin && typeof body.testMarks === 'string' ? body.testMarks.slice(0, 40) : undefined,
      remarks: isAdmin && typeof body.remarks === 'string' ? body.remarks.slice(0, 500) : undefined,
      qualification:
        typeof body.qualification === 'string' ? body.qualification.trim().slice(0, 120) : undefined,
      experienceYears:
        typeof body.experienceYears === 'string' ? body.experienceYears.trim().slice(0, 40) : undefined,
      specialisation:
        typeof body.specialisation === 'string' ? body.specialisation.trim().slice(0, 80) : undefined,
      invitationCodeUsed,
      relationship:
        typeof body.relationship === 'string' ? body.relationship.trim().slice(0, 40) : undefined,
      linkedStudentCodes:
        isAdmin && Array.isArray(body.linkedStudentCodes)
          ? body.linkedStudentCodes
              .filter((c: unknown): c is string => typeof c === 'string' && isValidStudentCode(c))
              .map((c: string) => c.trim().toUpperCase())
              .slice(0, 20)
          : undefined,
      courseDurationMonths:
        role === 'student'
          ? body.courseDurationMonths === 6 || body.courseDurationMonths === 12
            ? body.courseDurationMonths
            : 3
          : undefined,
      enrolledAt:
        role === 'student'
          ? typeof body.enrolledAt === 'string' && !Number.isNaN(new Date(body.enrolledAt).getTime())
            ? new Date(body.enrolledAt).toISOString()
            : new Date().toISOString()
          : undefined,
      certificateReleased:
        role === 'student'
          ? isAdmin && typeof body.certificateReleased === 'boolean'
            ? body.certificateReleased
            : false
          : undefined,
      avatar: isSignup ? verifiedGooglePicture : undefined,
      academyId: targetAcademy.academyId,
      academySlug: targetAcademy.academySlug,
      passwordHash:
        typeof body.password === 'string' && body.password.length >= 6 && body.password.length <= 128
          ? hashPassword(body.password)
          : isSignup
          ? hashPassword(crypto.randomBytes(32).toString('hex'))
          : undefined,
      createdDate:
        isAdmin && typeof body.createdDate === 'string' && body.createdDate.trim()
          ? body.createdDate.trim().slice(0, 40)
          : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    };

    if (record.role === 'student' || record.role === 'teacher') {
      const quota =
        record.role === 'student'
          ? await checkStudentQuota(record.academyId)
          : await checkTeacherQuota(record.academyId);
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
    }

    let saved: SyncedUserRecord;
    try {
      const upsertRes = await upsertCloudUser(record, { createOnly: isSignup });
      if (!upsertRes.persisted) {
        return NextResponse.json(
          { error: 'Unable to persist user account changes. Please try again.' },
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

    const res = NextResponse.json({
      success: true,
      user: {
        ...sanitizeUserRecord(saved),
        academyId: saved.academyId || targetAcademy.academyId,
        academySlug: saved.academySlug || targetAcademy.academySlug,
      },
    });
    if (isSignup && !isAdmin) {
      res.cookies.set(GOOGLE_SIGNUP_COOKIE, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
      });
      if (saved.role === 'parent' && (saved.status || '').toLowerCase() === 'active') {
        const { userId: authoritativeId, sessionVersion: authoritativeSv } =
          await ensureActiveSqlAccount(saved);
        const token = signSessionToken({
          userId: authoritativeId,
          email: saved.email,
          role: 'parent',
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
      }
    }
    return res;
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to sync user account', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: admin access required' }, { status: 403 });
    }

    const body = await req.json();
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

    if (!id && !email) {
      return NextResponse.json({ error: 'User id or email is required' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const cloud = await getCloudRegistry(true);
    const idLower = id.toLowerCase();
    const matchingTargets = cloud.users.filter(
      (u) => (idLower && u.id.toLowerCase() === idLower) || (email && u.email.toLowerCase() === email)
    );
    if (matchingTargets.some((t) => !isSameAcademy(t.academyId, sessionAcademyId))) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    const updates: Partial<SyncedUserRecord> = {};
    if (typeof body.status === 'string' && body.status.trim()) {
      const nextStatus = body.status.trim().toLowerCase();
      if (!VALID_USER_STATUSES.has(nextStatus)) {
        return NextResponse.json({ error: 'Invalid account status value' }, { status: 400 });
      }
      updates.status = nextStatus;
    }
    if (typeof body.name === 'string' && body.name.trim()) {
      updates.name = body.name.trim().slice(0, 100);
    }
    if (typeof body.mobile === 'string') {
      updates.mobile = body.mobile.trim().slice(0, 20);
    }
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
    if (typeof body.qualification === 'string') {
      updates.qualification = body.qualification.trim().slice(0, 120);
    }
    if (typeof body.experienceYears === 'string') {
      updates.experienceYears = body.experienceYears.trim().slice(0, 40);
    }
    if (typeof body.specialisation === 'string') {
      updates.specialisation = body.specialisation.trim().slice(0, 80);
    }
    if (
      body.courseDurationMonths === 3 ||
      body.courseDurationMonths === 6 ||
      body.courseDurationMonths === 12
    ) {
      updates.courseDurationMonths = body.courseDurationMonths;
    }
    if (typeof body.enrolledAt === 'string' && !Number.isNaN(new Date(body.enrolledAt).getTime())) {
      updates.enrolledAt = new Date(body.enrolledAt).toISOString();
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

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No valid update fields provided' }, { status: 400 });
    }

    const { user: updated, persisted } = await patchCloudUser({ id, email }, updates);
    if (updated && !persisted) {
      return NextResponse.json(
        { error: 'Unable to persist user account update. Please try again.' },
        { status: 503 }
      );
    }

    const dbUpdates: Record<string, unknown> = {};
    if (updates.status !== undefined) {
      dbUpdates.status = updates.status === 'suspended' ? 'disabled' : updates.status;
    }
    if (updates.name !== undefined) dbUpdates.full_name = updates.name;
    if (updates.mobile !== undefined) dbUpdates.mobile = updates.mobile;

    if (Object.keys(dbUpdates).length > 0) {
      if (id) {
        await supabaseServer
          .from('user_accounts')
          .update(dbUpdates)
          .eq('id', id)
          .eq('academy_id', sessionAcademyId);
      }
      if (email && STRICT_EMAIL_RE.test(email)) {
        await supabaseServer
          .from('user_accounts')
          .update(dbUpdates)
          .eq('email', email)
          .eq('academy_id', sessionAcademyId);
      }
    }

    return NextResponse.json({
      success: true,
      user: updated ? sanitizeUserRecord(updated) : undefined,
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to update user status', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: admin access required' }, { status: 403 });
    }

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    const email = req.nextUrl.searchParams.get('email')?.trim().toLowerCase() || '';

    if (!id && !email) {
      return NextResponse.json({ error: 'User id or email is required' }, { status: 400 });
    }
    if (email && !STRICT_EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const cloud = await getCloudRegistry(true);
    const idLower = id.toLowerCase();
    const matchingTargets = cloud.users.filter(
      (u) => (idLower && u.id.toLowerCase() === idLower) || (email && u.email.toLowerCase() === email)
    );
    if (matchingTargets.some((t) => !isSameAcademy(t.academyId, sessionAcademyId))) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    const { deletedKeys } = await deleteCloudUser({ id, email });

    if (id) {
      await supabaseServer
        .from('user_accounts')
        .delete()
        .eq('id', id)
        .eq('academy_id', sessionAcademyId);
      const stdRes = await supabaseServer
        .from('students')
        .delete()
        .eq('id', id)
        .eq('academy_id', sessionAcademyId);
      if (stdRes.error && stdRes.error.message?.toLowerCase().includes('academy_id')) {
        await supabaseServer.from('students').delete().eq('id', id);
      }
    }
    if (email) {
      await supabaseServer
        .from('user_accounts')
        .delete()
        .eq('email', email)
        .eq('academy_id', sessionAcademyId);
      const stdRes = await supabaseServer
        .from('students')
        .delete()
        .eq('email', email)
        .eq('academy_id', sessionAcademyId);
      if (stdRes.error && stdRes.error.message?.toLowerCase().includes('academy_id')) {
        await supabaseServer.from('students').delete().eq('email', email);
      }
    }

    return NextResponse.json({
      success: true,
      deletedKeys,
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to delete user account', 500);
  }
}
