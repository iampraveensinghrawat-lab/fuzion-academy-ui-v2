import { NextRequest, NextResponse } from 'next/server';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { getSessionFromRequest } from '@/lib/security/session';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

export interface FeeReminderRecord {
  id: string;
  academyId?: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  batch?: string;
  feeStatus: 'Unpaid' | 'Partial';
  title: string;
  message: string;
  sentBy: string;
  sentAt: string;
}

const STORAGE_PATH = 'system/fuzion-fee-reminders.json';
const CACHE_TTL_MS = 10_000;

const globalForFeeReminders = globalThis as unknown as {
  __fuzionFeeReminders?: FeeReminderRecord[];
  __fuzionFeeRemindersAt?: number;
  __fuzionFeeRemindersLock?: Promise<void>;
};

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForFeeReminders.__fuzionFeeRemindersLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForFeeReminders.__fuzionFeeRemindersLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function readReminders(force = false, failOnError = false): Promise<FeeReminderRecord[]> {
  if (
    !force &&
    Array.isArray(globalForFeeReminders.__fuzionFeeReminders) &&
    Date.now() - (globalForFeeReminders.__fuzionFeeRemindersAt ?? 0) < CACHE_TTL_MS
  ) {
    return globalForFeeReminders.__fuzionFeeReminders;
  }

  const res = await readPrivateJson<{ reminders?: FeeReminderRecord[] }>(STORAGE_PATH);
  if (res.ok && Array.isArray(res.data?.reminders)) {
    globalForFeeReminders.__fuzionFeeReminders = res.data.reminders;
    globalForFeeReminders.__fuzionFeeRemindersAt = Date.now();
    return res.data.reminders;
  }
  if (!res.ok && res.notFound) {
    globalForFeeReminders.__fuzionFeeReminders = [];
    globalForFeeReminders.__fuzionFeeRemindersAt = Date.now();
    return [];
  }
  if (!res.ok && failOnError) {
    throw new Error(res.error || 'Failed to read fee reminders registry');
  }

  if (Array.isArray(globalForFeeReminders.__fuzionFeeReminders)) {
    return globalForFeeReminders.__fuzionFeeReminders;
  }
  globalForFeeReminders.__fuzionFeeReminders = [];
  return [];
}

async function writeReminders(list: FeeReminderRecord[]): Promise<boolean> {
  const res = await writePrivateJson(STORAGE_PATH, { reminders: list });
  if (res.ok) {
    globalForFeeReminders.__fuzionFeeReminders = list;
    globalForFeeReminders.__fuzionFeeRemindersAt = Date.now();
    return true;
  }
  return false;
}

function isAuthorizedStaff(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return { ok: false as const, status: 401, error: 'Authentication required' };
  if (session.role !== 'admin' && session.role !== 'teacher') {
    return { ok: false as const, status: 403, error: 'Forbidden: staff access required' };
  }
  return { ok: true as const, session };
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const reminders = (await readReminders()).filter((r) =>
      isSameAcademy(r.academyId, sessionAcademyId)
    );

    if (session.role === 'admin' || session.role === 'teacher') {
      return NextResponse.json(
        { reminders },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (session.role === 'student') {
      const ownEmail = session.email.trim().toLowerCase();
      const ownId = session.userId;
      const matched = reminders.filter((r) => {
        if (ownId && r.studentId === ownId) return true;
        if (ownEmail && r.studentEmail && r.studentEmail.trim().toLowerCase() === ownEmail) {
          return true;
        }
        return false;
      });
      return NextResponse.json(
        { reminders: matched },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (session.role === 'parent') {
      const cloud = await getCloudRegistry();
      const parentAccount = cloud.users.find(
        (u) =>
          u.role === 'parent' &&
          isSameAcademy(u.academyId, sessionAcademyId) &&
          (u.id === session.userId || u.email.toLowerCase() === session.email.toLowerCase())
      );
      const linkedCodes = new Set(
        (parentAccount?.linkedStudentCodes || []).map((c) => c.trim().toUpperCase()).filter(Boolean)
      );
      const linkedStudents = cloud.users.filter(
        (u) =>
          u.role === 'student' &&
          isSameAcademy(u.academyId, sessionAcademyId) &&
          u.studentCode &&
          linkedCodes.has(u.studentCode.trim().toUpperCase())
      );

      if (linkedStudents.length === 0) {
        return NextResponse.json(
          { reminders: [] },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }

      const linkedIds = new Set(linkedStudents.map((s) => s.id));
      const linkedEmails = new Set(
        linkedStudents.map((s) => s.email?.trim().toLowerCase()).filter(Boolean) as string[]
      );

      const requestedEmail = (req.nextUrl.searchParams.get('email') || '').trim().toLowerCase();
      const requestedStudentId = (req.nextUrl.searchParams.get('studentId') || '').trim();

      const matched = reminders.filter((r) => {
        const remEmail = r.studentEmail?.trim().toLowerCase() || '';
        const isLinked =
          linkedIds.has(r.studentId) || (remEmail !== '' && linkedEmails.has(remEmail));
        if (!isLinked) return false;
        if (requestedStudentId && r.studentId !== requestedStudentId) return false;
        if (requestedEmail && remEmail !== requestedEmail) return false;
        return true;
      });

      return NextResponse.json(
        { reminders: matched },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch fee reminders', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = isAuthorizedStaff(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json().catch(() => null);
    const studentId = typeof body?.studentId === 'string' ? body.studentId.trim().slice(0, 120) : '';
    const studentName =
      typeof body?.studentName === 'string' ? body.studentName.trim().slice(0, 140) : '';
    const studentEmail =
      typeof body?.studentEmail === 'string' && body.studentEmail.trim()
        ? body.studentEmail.trim().toLowerCase().slice(0, 180)
        : undefined;
    const batch =
      typeof body?.batch === 'string' && body.batch.trim()
        ? body.batch.trim().slice(0, 80)
        : undefined;
    const feeStatus: 'Unpaid' | 'Partial' = body?.feeStatus === 'Partial' ? 'Partial' : 'Unpaid';

    if (!studentId || !studentName) {
      return NextResponse.json(
        { error: 'studentId and studentName are required.' },
        { status: 400 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(auth.session);
    const cloud = await getCloudRegistry();
    const targetStudent = cloud.users.find(
      (u) =>
        u.role === 'student' &&
        (u.id === studentId || (studentEmail && u.email.toLowerCase() === studentEmail))
    );
    if (targetStudent && !isSameAcademy(targetStudent.academyId, sessionAcademyId)) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    const customMessage =
      typeof body?.message === 'string' && body.message.trim()
        ? body.message.trim().slice(0, 500)
        : '';

    const sentBy =
      typeof body?.sentBy === 'string' && body.sentBy.trim()
        ? body.sentBy.trim().slice(0, 80)
        : auth.session.role === 'admin'
          ? 'Academy Admin'
          : 'Academy Faculty';

    const title =
      feeStatus === 'Partial' ? 'Partial Tuition Fee Reminder' : 'Pending Tuition Fee Reminder';
    const message =
      customMessage ||
      `Your tuition fee status is currently ${feeStatus}. Please clear your pending dues at the earliest or contact ${ACADEMY_CONFIG.name} helpline (${ACADEMY_CONFIG.helpline}).`;

    const created = await withLock(async () => {
      const existing = await readReminders(true, true);
      const filtered = existing.filter((r) => {
        if (!isSameAcademy(r.academyId, sessionAcademyId)) return true;
        if (r.studentId === studentId) return false;
        if (studentEmail && r.studentEmail && r.studentEmail.trim().toLowerCase() === studentEmail) {
          return false;
        }
        return true;
      });

      const reminder: FeeReminderRecord = {
        id: `fee-rem-${Date.now()}`,
        academyId: sessionAcademyId,
        studentId,
        studentName,
        studentEmail,
        batch,
        feeStatus,
        title,
        message,
        sentBy,
        sentAt: new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      };

      const updated = [reminder, ...filtered];
      await writeReminders(updated);
      return {
        reminder,
        reminders: updated.filter((r) => isSameAcademy(r.academyId, sessionAcademyId)),
      };
    });

    return NextResponse.json({ success: true, ...created }, { status: 201 });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to send fee reminder', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = isAuthorizedStaff(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    const studentId = req.nextUrl.searchParams.get('studentId')?.trim() || '';
    const email = (req.nextUrl.searchParams.get('email') || '').trim().toLowerCase();

    if (!id && !studentId && !email) {
      return NextResponse.json(
        { error: 'id, studentId, or email is required.' },
        { status: 400 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(auth.session);
    const outcome = await withLock(async () => {
      const existing = await readReminders(true, true);
      const matchesTarget = (r: FeeReminderRecord) => {
        if (id && r.id === id) return true;
        if (studentId && r.studentId === studentId) return true;
        if (email && r.studentEmail && r.studentEmail.trim().toLowerCase() === email) return true;
        return false;
      };
      const matched = existing.filter(matchesTarget);
      if (
        matched.length > 0 &&
        matched.every((r) => !isSameAcademy(r.academyId, sessionAcademyId))
      ) {
        return { forbidden: true as const, reminders: [] as FeeReminderRecord[] };
      }

      const filtered = existing.filter((r) => {
        if (!isSameAcademy(r.academyId, sessionAcademyId)) return true;
        return !matchesTarget(r);
      });
      await writeReminders(filtered);
      return {
        forbidden: false as const,
        reminders: filtered.filter((r) => isSameAcademy(r.academyId, sessionAcademyId)),
      };
    });

    if (outcome.forbidden) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true, reminders: outcome.reminders });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to clear fee reminder', 500);
  }
}
