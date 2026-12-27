import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getCloudRegistry, patchCloudUser } from '@/lib/serverSyncRegistry';
import { getSessionFromRequest } from '@/lib/security/session';
import { checkAccountBackoff, recordAuthAttempt } from '@/lib/security/rateLimit';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';
import { isValidStudentCode } from '@/lib/academyUserIds';

export const dynamic = 'force-dynamic';

const PARENT_LINKS_PATH = 'system/fuzion-parent-links.json';

export interface ParentLinkRequest {
  id: string;
  academyId?: string;
  parentId: string;
  parentName: string;
  parentEmail: string;
  studentCode: string;
  studentName: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

const globalForParentLinks = globalThis as unknown as {
  __fuzionParentLinks?: ParentLinkRequest[];
  __fuzionParentLinksLock?: Promise<void>;
};

async function withLinksLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForParentLinks.__fuzionParentLinksLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForParentLinks.__fuzionParentLinksLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function readLinkRequests(failOnError = false): Promise<ParentLinkRequest[]> {
  const res = await readPrivateJson<{ requests?: ParentLinkRequest[] }>(PARENT_LINKS_PATH);
  if (res.ok && Array.isArray(res.data?.requests)) {
    globalForParentLinks.__fuzionParentLinks = res.data.requests;
    return res.data.requests;
  }
  if (!res.ok && res.notFound) {
    globalForParentLinks.__fuzionParentLinks = [];
    return [];
  }
  if (!res.ok && failOnError) {
    throw new Error(res.error || 'Failed to load parent link requests');
  }
  return globalForParentLinks.__fuzionParentLinks || [];
}

async function writeLinkRequests(requests: ParentLinkRequest[]): Promise<boolean> {
  const res = await writePrivateJson(PARENT_LINKS_PATH, { requests });
  if (res.ok) {
    globalForParentLinks.__fuzionParentLinks = requests;
    return true;
  }
  return false;
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Please sign in again.' }, { status: 401 });
    }
    if (session.role !== 'parent' && session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: Parent access required.' }, { status: 403 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const [cloud, allRequests] = await Promise.all([
      getCloudRegistry(),
      readLinkRequests(),
    ]);

    const parentAccount = cloud.users.find(
      (u) =>
        u.role === 'parent' &&
        isSameAcademy(u.academyId, sessionAcademyId) &&
        u.email.toLowerCase() === session.email.toLowerCase()
    );

    const requestedCodesParam = req.nextUrl.searchParams.get('codes') || '';
    const requestedCodes = requestedCodesParam
      .split(',')
      .map((c) => c.trim().toUpperCase())
      .filter(Boolean);

    // Parent's authoritative linkedStudentCodes from cloud record (strict isolation, no ?codes= fallback)
    const authoritativeCodes =
      session.role === 'admin' && requestedCodes.length > 0
        ? requestedCodes
        : (parentAccount?.linkedStudentCodes || [])
            .map((c) => c.trim().toUpperCase())
            .filter(Boolean);

    const codeSet = new Set(authoritativeCodes);
    const children =
      authoritativeCodes.length === 0
        ? []
        : cloud.users
            .filter(
              (u) =>
                u.role === 'student' &&
                isSameAcademy(u.academyId, sessionAcademyId) &&
                u.studentCode &&
                codeSet.has(u.studentCode.trim().toUpperCase())
            )
            .map((s) => ({
              id: s.id,
              name: s.name,
              studentCode: s.studentCode,
              batch: s.batch || 'B1-Evening',
              cefrLevel: s.cefrLevel || 'B1 Intermediate',
              course: s.course || 'Spoken English & Communication Skills',
              xp: s.xp ?? 200,
              level: s.level ?? Math.floor((s.xp ?? 200) / 150) + 1,
              streak: s.streak ?? 1,
              attendanceRate: s.attendanceRate ?? s.attendance ?? 100,
              testMarks: s.testMarks || 'Pending',
              feeStatus: s.feeStatus || 'Unpaid',
              feeHistory: Array.isArray(s.feeHistory) ? s.feeHistory : [],
              remarks:
                s.remarks ||
                `${s.name} is actively progressing in ${s.batch || 'B1-Evening'}. Encourage daily speaking practice and interactive games.`,
            }));

    const pendingRequests =
      session.role === 'admin'
        ? allRequests.filter(
            (r) => r.status === 'pending' && isSameAcademy(r.academyId, sessionAcademyId)
          )
        : allRequests.filter(
            (r) =>
              r.status === 'pending' &&
              isSameAcademy(r.academyId, sessionAcademyId) &&
              (r.parentId === session.userId ||
                r.parentEmail.toLowerCase() === session.email.toLowerCase())
          );

    return NextResponse.json(
      { children, pendingRequests },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to load linked student records', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Please sign in again.' }, { status: 401 });
    }
    if (session.role !== 'parent' && session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: Parent access required.' }, { status: 403 });
    }

    const backoffKey = `parent-link:${session.userId || session.email}`;
    if (session.role !== 'admin') {
      const backoff = checkAccountBackoff(backoffKey);
      if (!backoff.allowed) {
        return NextResponse.json(
          {
            error: `Too many failed verification attempts. Please wait ${backoff.retryAfterSeconds}s before retrying.`,
          },
          { status: 429, headers: { 'Retry-After': String(backoff.retryAfterSeconds) } }
        );
      }
    }

    const body = await req.json();
    const cleanCode = typeof body.studentCode === 'string' ? body.studentCode.trim().toUpperCase() : '';
    if (!cleanCode || !isValidStudentCode(cleanCode)) {
      return NextResponse.json(
        { error: 'Please enter a valid Student ID Code (e.g. WA-STU_101 or FA-STU-101).' },
        { status: 400 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const cloud = await getCloudRegistry(true);
    const matchedStudent = cloud.users.find(
      (u) =>
        u.role === 'student' &&
        isSameAcademy(u.academyId, sessionAcademyId) &&
        u.studentCode?.trim().toUpperCase() === cleanCode
    );

    if (!matchedStudent) {
      if (session.role !== 'admin') {
        recordAuthAttempt(backoffKey, false);
        return NextResponse.json(
          {
            error:
              'Guardian verification failed: invalid Student ID Code or registered student contact details.',
          },
          { status: 403 }
        );
      }
      return NextResponse.json(
        { error: `No student found with ID Code "${cleanCode}".` },
        { status: 404 }
      );
    }

    if (session.role !== 'admin') {
      const providedEmail =
        typeof body.studentEmail === 'string' ? body.studentEmail.trim().toLowerCase() : '';
      const providedMobileDigits =
        typeof body.studentMobile === 'string' ? body.studentMobile.replace(/\D/g, '').slice(-10) : '';

      const studentEmail = (matchedStudent.email || '').trim().toLowerCase();
      const studentMobileDigits = (matchedStudent.mobile || matchedStudent.phone || '')
        .replace(/\D/g, '')
        .slice(-10);

      const hasEmailOnFile = Boolean(studentEmail);
      const hasMobileOnFile = studentMobileDigits.length >= 10;

      const emailMatches = !hasEmailOnFile || Boolean(providedEmail && providedEmail === studentEmail);
      const mobileMatches =
        !hasMobileOnFile ||
        Boolean(providedMobileDigits.length >= 10 && providedMobileDigits === studentMobileDigits);

      if ((!hasEmailOnFile && !hasMobileOnFile) || !emailMatches || !mobileMatches) {
        recordAuthAttempt(backoffKey, false);
        return NextResponse.json(
          {
            error:
              'Guardian verification failed: invalid Student ID Code or registered student contact details.',
          },
          { status: 403 }
        );
      }

      recordAuthAttempt(backoffKey, true);
    }

    const targetParentEmail =
      session.role === 'admin' && typeof body.parentEmail === 'string' && body.parentEmail.trim()
        ? body.parentEmail.trim().toLowerCase()
        : session.email.toLowerCase();

    const parentAccount = cloud.users.find(
      (u) =>
        u.role === 'parent' &&
        isSameAcademy(u.academyId, sessionAcademyId) &&
        u.email.toLowerCase() === targetParentEmail
    );

    // Admin links immediately without approval queue
    if (session.role === 'admin') {
      if (parentAccount) {
        const existingCodes = (parentAccount.linkedStudentCodes || []).map((c) =>
          c.trim().toUpperCase()
        );
        const updatedCodes = Array.from(new Set([...existingCodes, cleanCode]));
        await patchCloudUser({ email: parentAccount.email }, { linkedStudentCodes: updatedCodes });
      }
      return NextResponse.json({
        success: true,
        message: `Successfully linked ${matchedStudent.name} (${cleanCode})!`,
        studentCode: cleanCode,
        studentName: matchedStudent.name,
      });
    }

    // Parent already linked to this child
    const alreadyLinked = (parentAccount?.linkedStudentCodes || [])
      .map((c) => c.trim().toUpperCase())
      .includes(cleanCode);
    if (alreadyLinked) {
      return NextResponse.json({
        success: true,
        alreadyLinked: true,
        message: `${matchedStudent.name} (${cleanCode}) is already linked to your parent account.`,
        studentCode: cleanCode,
        studentName: matchedStudent.name,
      });
    }

    // Create/dedupe pending administrator approval request
    const requestRecord = await withLinksLock(async () => {
      const existing = await readLinkRequests(true);
      const existingPending = existing.find(
        (r) =>
          r.status === 'pending' &&
          isSameAcademy(r.academyId, sessionAcademyId) &&
          r.parentEmail.toLowerCase() === session.email.toLowerCase() &&
          r.studentCode === cleanCode
      );
      if (existingPending) {
        return existingPending;
      }

      const nextReq: ParentLinkRequest = {
        id: `plink-${crypto.randomUUID().slice(0, 8)}`,
        academyId: sessionAcademyId,
        parentId: parentAccount?.id || session.userId,
        parentName: parentAccount?.name || 'Parent Guardian',
        parentEmail: session.email.toLowerCase(),
        studentCode: cleanCode,
        studentName: matchedStudent.name,
        status: 'pending',
        requestedAt: new Date().toISOString(),
      };

      const saved = await writeLinkRequests([nextReq, ...existing]);
      if (!saved) {
        throw new Error('Could not save guardian verification request');
      }
      return nextReq;
    });

    return NextResponse.json(
      {
        success: true,
        pendingApproval: true,
        request: requestRecord,
        message: `Verification submitted for ${matchedStudent.name} (${cleanCode})! Your child link request is pending Super Administrator approval.`,
        studentCode: cleanCode,
        studentName: matchedStudent.name,
      },
      { status: 202 }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to process child link request', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: administrator access required' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const requestId = typeof body?.requestId === 'string' ? body.requestId.trim() : '';
    const action = body?.action === 'approve' || body?.action === 'reject' ? body.action : '';

    if (!requestId || !action) {
      return NextResponse.json(
        { error: 'requestId and action ("approve" | "reject") are required.' },
        { status: 400 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const outcome = await withLinksLock(async () => {
      const existing = await readLinkRequests(true);
      const idx = existing.findIndex((r) => r.id === requestId);
      if (idx === -1) {
        return { notFound: true as const };
      }

      const targetReq = existing[idx];
      if (!isSameAcademy(targetReq.academyId, sessionAcademyId)) {
        return { notFound: true as const };
      }
      const nextStatus: ParentLinkRequest['status'] =
        action === 'approve' ? 'approved' : 'rejected';

      const updatedReq: ParentLinkRequest = {
        ...targetReq,
        status: nextStatus,
        reviewedAt: new Date().toISOString(),
        reviewedBy: session.email,
      };

      const nextList = [...existing];
      nextList[idx] = updatedReq;

      if (action === 'approve') {
        const cloud = await getCloudRegistry(true);
        const parentAccount = cloud.users.find(
          (u) =>
            u.role === 'parent' &&
            isSameAcademy(u.academyId, sessionAcademyId) &&
            (u.id === targetReq.parentId ||
              u.email.toLowerCase() === targetReq.parentEmail.toLowerCase())
        );
        if (parentAccount) {
          const existingCodes = (parentAccount.linkedStudentCodes || []).map((c) =>
            c.trim().toUpperCase()
          );
          const updatedCodes = Array.from(new Set([...existingCodes, targetReq.studentCode]));
          await patchCloudUser(
            { id: parentAccount.id, email: parentAccount.email },
            { linkedStudentCodes: updatedCodes }
          );
        }
      }

      await writeLinkRequests(nextList);
      return {
        notFound: false as const,
        request: updatedReq,
        pendingRequests: nextList.filter(
          (r) => r.status === 'pending' && isSameAcademy(r.academyId, sessionAcademyId)
        ),
      };
    });

    if (outcome.notFound) {
      return NextResponse.json({ error: 'Parent link request not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      request: outcome.request,
      pendingRequests: outcome.pendingRequests,
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to review parent link request', 500);
  }
}
