import { NextRequest, NextResponse } from 'next/server';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { getSessionFromRequest } from '@/lib/security/session';
import {
  checkAccountBackoff,
  checkSharedRateLimit,
  recordAuthAttempt,
} from '@/lib/security/rateLimit';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isValidStudentCode } from '@/lib/academyUserIds';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ valid: false, error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'parent' && session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { valid: false, error: 'Forbidden: parent or staff access required' },
        { status: 403 }
      );
    }

    const backoffKey = `verify-code:${session.userId || session.email}`;
    const sharedLimit = await checkSharedRateLimit(backoffKey, 10, 3600);
    if (sharedLimit.ok && !sharedLimit.allowed) {
      return NextResponse.json(
        {
          valid: false,
          error: `Too many lookup attempts. Please wait ${sharedLimit.retryAfterSeconds}s before retrying.`,
        },
        { status: 429, headers: { 'Retry-After': String(sharedLimit.retryAfterSeconds) } }
      );
    }
    const backoff = checkAccountBackoff(backoffKey);
    if (!backoff.allowed) {
      return NextResponse.json(
        {
          valid: false,
          error: `Too many lookup attempts. Please wait ${backoff.retryAfterSeconds}s before retrying.`,
        },
        { status: 429, headers: { 'Retry-After': String(backoff.retryAfterSeconds) } }
      );
    }

    const rawCode = req.nextUrl.searchParams.get('code')?.trim().toUpperCase() || '';
    if (!rawCode || !isValidStudentCode(rawCode)) {
      return NextResponse.json(
        { valid: false, error: 'Please enter a valid Student ID Code (e.g. WA-STU_101 or FA-STU-101).' },
        { status: 400 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const cloud = await getCloudRegistry();
    const matched = cloud.users.find(
      (u) =>
        u.role === 'student' &&
        isSameAcademy(u.academyId, sessionAcademyId) &&
        u.studentCode?.trim().toUpperCase() === rawCode
    );

    if (!matched) {
      recordAuthAttempt(backoffKey, false);
      return NextResponse.json(
        {
          valid: false,
          error: 'Could not verify this Student ID Code.',
        },
        { status: 404 }
      );
    }

    // Do not reset backoff on valid codes to prevent sequential enumeration
    const isStaff = session.role === 'admin' || session.role === 'teacher';

    return NextResponse.json(
      {
        valid: true,
        student: isStaff
          ? {
              id: matched.id,
              name: matched.name,
              studentCode: matched.studentCode,
              batch: matched.batch || 'B1-Evening',
              cefrLevel: matched.cefrLevel || 'B1 Intermediate',
            }
          : {
              studentCode: matched.studentCode,
            },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to verify student code', 500);
  }
}
