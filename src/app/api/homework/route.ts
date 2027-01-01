import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import {
  CloudHomeworkItem,
  createCloudHomework,
  deleteCloudHomework,
  getCloudHomeworks,
  toggleCloudHomeworkCompletion,
} from '@/lib/homeworkSyncRegistry';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

function sanitizeAttachmentUrl(
  raw: unknown
): { ok: true; url?: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, url: undefined };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'attachmentUrl must be a string' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, url: undefined };
  }
  if (trimmed.length > 500 || trimmed.includes('\\') || trimmed.includes('..')) {
    return { ok: false, error: 'Invalid attachmentUrl' };
  }
  if (trimmed.startsWith('/api/pdf?file=')) {
    const filePart = trimmed.slice('/api/pdf?file='.length);
    let decoded = filePart;
    try {
      decoded = decodeURIComponent(filePart);
    } catch {
      return { ok: false, error: 'Invalid attachmentUrl encoding' };
    }
    if (!decoded || decoded.includes('..') || decoded.includes('\\')) {
      return { ok: false, error: 'Invalid attachmentUrl path' };
    }
    return { ok: true, url: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'attachmentUrl must use https:// or /api/pdf?file=...' };
    }
    return { ok: true, url: trimmed };
  } catch {
    return { ok: false, error: 'attachmentUrl must be a valid https:// URL or /api/pdf?file=...' };
  }
}

function sanitizeAttachmentText(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed || undefined;
}

function sanitizeAttachmentFileName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 180);
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('/')) {
    return undefined;
  }
  return trimmed;
}

function sanitizeMaterialId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 100);
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) {
    return undefined;
  }
  return trimmed;
}

function matchesTarget(
  hw: CloudHomeworkItem,
  batch?: string,
  studentCode?: string
): boolean {
  const hwTargetCode = (hw.studentCode || 'ALL').trim().toUpperCase();
  const reqCode = studentCode?.trim().toUpperCase() || '';
  const reqBatch = batch?.trim() || '';

  // Specific student assignment matches only that student
  if (hwTargetCode && hwTargetCode !== 'ALL') {
    return Boolean(reqCode && hwTargetCode === reqCode);
  }

  // Batch-level assignment matches 'All Batches' or the student's batch (fail closed if reqBatch missing)
  if (hw.batch === 'All Batches') return true;
  if (!reqBatch) return false;
  return hw.batch.toLowerCase() === reqBatch.toLowerCase();
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const requestedStudentCode = req.nextUrl.searchParams.get('studentCode')?.trim().toUpperCase();

    const all = (await getCloudHomeworks()).filter((hw) =>
      isSameAcademy(hw.academyId, sessionAcademyId)
    );

    // Faculty / Admin view returns all homework items for their academy
    if (session.role === 'teacher' || session.role === 'admin') {
      return NextResponse.json(
        { homeworks: all },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const cloud = await getCloudRegistry();

    if (session.role === 'student') {
      const studentRecord = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          isSameAcademy(u.academyId, sessionAcademyId) &&
          (u.email.toLowerCase() === session.email.toLowerCase() || u.id === session.userId)
      );
      const ownCode = studentRecord?.studentCode?.trim().toUpperCase() || '';
      const ownEmailUpper = session.email.trim().toUpperCase();
      const ownBatch = studentRecord?.batch || '';

      const filtered = all.filter((hw) => matchesTarget(hw, ownBatch, ownCode));
      const mapped = filtered.map(({ completedByCodes, ...hw }) => {
        const codes = (completedByCodes || []).map((k) => k.trim().toUpperCase());
        return {
          ...hw,
          completedByCodes: [],
          completed: Boolean((ownCode && codes.includes(ownCode)) || codes.includes(ownEmailUpper)),
        };
      });

      return NextResponse.json(
        { homeworks: mapped },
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
      const linkedCodes = (parentAccount?.linkedStudentCodes || [])
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);

      if (linkedCodes.length === 0) {
        return NextResponse.json(
          { homeworks: [] },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }

      if (requestedStudentCode && !linkedCodes.includes(requestedStudentCode)) {
        return NextResponse.json(
          { error: 'Forbidden: student is not linked to your parent account' },
          { status: 403 }
        );
      }

      const targetCode = requestedStudentCode || linkedCodes[0];
      const linkedStudent = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          isSameAcademy(u.academyId, sessionAcademyId) &&
          u.studentCode?.trim().toUpperCase() === targetCode
      );
      const targetBatch = linkedStudent?.batch || '';

      const filtered = all.filter((hw) => matchesTarget(hw, targetBatch, targetCode));
      const mapped = filtered.map(({ completedByCodes, ...hw }) => {
        const codes = (completedByCodes || []).map((k) => k.trim().toUpperCase());
        return {
          ...hw,
          completedByCodes: [],
          completed: codes.includes(targetCode),
        };
      });

      return NextResponse.json(
        { homeworks: mapped },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch homework assignments', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: only teachers or administrators can assign homework' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 180) : '';
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 600) : '';
    const batch =
      typeof body.batch === 'string' && body.batch.trim()
        ? body.batch.trim().slice(0, 60)
        : 'All Batches';
    const studentCodeRaw =
      typeof body.studentCode === 'string' && body.studentCode.trim()
        ? body.studentCode.trim().toUpperCase().slice(0, 40)
        : 'ALL';
    const studentName =
      typeof body.studentName === 'string' ? body.studentName.trim().slice(0, 100) : undefined;
    const dueDate =
      typeof body.dueDate === 'string' && body.dueDate.trim()
        ? body.dueDate.trim().slice(0, 40)
        : new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });

    if (title.length < 3) {
      return NextResponse.json(
        { error: 'Homework title must be at least 3 characters.' },
        { status: 400 }
      );
    }

    const attachmentCheck = sanitizeAttachmentUrl(body.attachmentUrl);
    if (!attachmentCheck.ok) {
      return NextResponse.json({ error: attachmentCheck.error }, { status: 400 });
    }
    const attachmentUrl = attachmentCheck.url;
    const attachmentTitle = attachmentUrl
      ? sanitizeAttachmentText(body.attachmentTitle, 180)
      : undefined;
    const attachmentFileName = attachmentUrl
      ? sanitizeAttachmentFileName(body.attachmentFileName)
      : undefined;
    const materialId = attachmentUrl ? sanitizeMaterialId(body.materialId) : undefined;

    const sessionAcademyId = resolveSessionAcademyId(session);
    const newItem: CloudHomeworkItem = {
      id: `hw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      academyId: sessionAcademyId,
      title,
      description: description || undefined,
      batch,
      studentCode: studentCodeRaw,
      studentName: studentCodeRaw !== 'ALL' ? studentName : undefined,
      dueDate,
      assignedBy: session.email,
      createdAt: new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      completedByCodes: [],
      ...(attachmentUrl ? { attachmentUrl } : {}),
      ...(attachmentTitle ? { attachmentTitle } : {}),
      ...(attachmentFileName ? { attachmentFileName } : {}),
      ...(materialId ? { materialId } : {}),
    };

    const { homeworks } = await createCloudHomework(newItem);
    const scopedHomeworks = homeworks.filter((hw) =>
      isSameAcademy(hw.academyId, sessionAcademyId)
    );

    return NextResponse.json({
      success: true,
      homework: newItem,
      homeworks: scopedHomeworks,
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to create homework assignment', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role === 'parent') {
      return NextResponse.json(
        { error: 'Forbidden: parent accounts have read-only homework access' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const isStaff = session.role === 'teacher' || session.role === 'admin';
    const requestedKey = typeof body.studentKey === 'string' ? body.studentKey.trim() : '';

    let studentKey = session.email;
    let studentOwnBatch = '';
    let studentOwnCode = '';

    const sessionAcademyId = resolveSessionAcademyId(session);

    if (isStaff) {
      studentKey = requestedKey || session.email;
    } else {
      const cloud = await getCloudRegistry();
      const studentRecord = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          isSameAcademy(u.academyId, sessionAcademyId) &&
          (u.email.toLowerCase() === session.email.toLowerCase() || u.id === session.userId)
      );
      const ownCode = studentRecord?.studentCode?.trim().toUpperCase() || '';
      const ownEmailUpper = session.email.trim().toUpperCase();
      studentOwnBatch = studentRecord?.batch || '';
      studentOwnCode = ownCode;

      if (requestedKey) {
        const reqUpper = requestedKey.toUpperCase();
        if (reqUpper !== ownEmailUpper && (!ownCode || reqUpper !== ownCode)) {
          return NextResponse.json(
            { error: 'Forbidden: you can only update your own homework completion' },
            { status: 403 }
          );
        }
        studentKey = requestedKey;
      } else {
        studentKey = studentRecord?.studentCode || session.email;
      }
    }

    const completed = typeof body.completed === 'boolean' ? body.completed : undefined;

    if (!id || !studentKey) {
      return NextResponse.json(
        { error: 'Homework id and student identifier are required' },
        { status: 400 }
      );
    }

    const allHomeworks = await getCloudHomeworks();
    const targetHw = allHomeworks.find((hw) => hw.id === id);
    if (!targetHw) {
      return NextResponse.json({ error: 'Homework assignment not found' }, { status: 404 });
    }
    if (!isSameAcademy(targetHw.academyId, sessionAcademyId)) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    if (!isStaff) {
      if (!matchesTarget(targetHw, studentOwnBatch, studentOwnCode)) {
        return NextResponse.json(
          { error: 'Forbidden: homework assignment is not assigned to you' },
          { status: 403 }
        );
      }
    }

    const { item } = await toggleCloudHomeworkCompletion({ id, studentKey, completed });
    if (!item) {
      return NextResponse.json({ error: 'Homework assignment not found' }, { status: 404 });
    }

    if (!isStaff) {
      const cleanKey = studentKey.trim().toUpperCase();
      const isCompleted = (item.completedByCodes || [])
        .map((k) => k.trim().toUpperCase())
        .includes(cleanKey);
      const { completedByCodes: _omitted, ...safeItem } = item;
      void _omitted;
      return NextResponse.json({
        success: true,
        homework: {
          ...safeItem,
          completedByCodes: [],
          completed: isCompleted,
        },
      });
    }

    return NextResponse.json({ success: true, homework: item });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to update homework status', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: teacher or admin access required' },
        { status: 403 }
      );
    }

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json({ error: 'Homework id is required' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const existing = await getCloudHomeworks(true);
    const target = existing.find((hw) => hw.id === id);
    if (!target) {
      return NextResponse.json({ error: 'Homework assignment not found' }, { status: 404 });
    }
    if (!isSameAcademy(target.academyId, sessionAcademyId)) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    const { homeworks } = await deleteCloudHomework(id);
    const scopedHomeworks = homeworks.filter((hw) =>
      isSameAcademy(hw.academyId, sessionAcademyId)
    );
    return NextResponse.json({ success: true, homeworks: scopedHomeworks });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to delete homework assignment', 500);
  }
}
