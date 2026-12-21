import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  CounselorRecord,
  readCounselors,
  sanitizeCounselor,
  verifyActiveCrmActor,
  withCounselorsLock,
  writeCounselors,
} from '@/lib/crmAuth';
import { hashPassword } from '@/lib/security/password';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function requireAdminSession(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }
  if (session.role !== 'admin') {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Forbidden: administrator access required' },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const, session };
}

export async function GET(req: NextRequest) {
  try {
    const actor = await verifyActiveCrmActor(req);
    if (!actor.authenticated) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const counselors = await readCounselors();
    const scoped = counselors.filter((c) =>
      isSameAcademy(c.academyId, actor.academyId)
    );
    return NextResponse.json(
      { counselors: scoped.map(sanitizeCounselor) },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to fetch counselors', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const adminCheck = requireAdminSession(req);
    if (!adminCheck.ok) {
      return adminCheck.response;
    }

    const body = await req.json().catch(() => null);
    const name = sanitizeText(body?.name, 80);
    const email = sanitizeText(body?.email, 120).toLowerCase();
    const password = typeof body?.password === 'string' ? body.password : '';
    const phone = sanitizeText(body?.phone, 30);

    if (name.length < 2) {
      return NextResponse.json(
        { error: 'Counselor name must be at least 2 characters.' },
        { status: 400 }
      );
    }
    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: 'Please provide a valid email address.' },
        { status: 400 }
      );
    }
    if (password.length < 6 || password.length > 128) {
      return NextResponse.json(
        { error: 'Password must be between 6 and 128 characters.' },
        { status: 400 }
      );
    }

    const academyId = resolveSessionAcademyId(adminCheck.session);
    const result = await withCounselorsLock(async () => {
      const existing = await readCounselors(true);
      const duplicate = existing.some(
        (c) => c.email.trim().toLowerCase() === email
      );
      if (duplicate) {
        return { duplicate: true as const };
      }

      const counselor: CounselorRecord = {
        id: `cns-${crypto.randomUUID().slice(0, 8)}`,
        academyId,
        name,
        email,
        ...(phone ? { phone } : {}),
        passwordHash: hashPassword(password),
        createdAt: new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      };

      const updated = [...existing, counselor];
      const saved = await writeCounselors(updated);
      if (!saved) {
        return { saveError: true as const };
      }

      const scopedUpdated = updated.filter((c) =>
        isSameAcademy(c.academyId, academyId)
      );
      return {
        duplicate: false as const,
        saveError: false as const,
        counselor: sanitizeCounselor(counselor),
        counselors: scopedUpdated.map(sanitizeCounselor),
      };
    });

    if (result.duplicate) {
      return NextResponse.json(
        { error: `A counselor with email "${email}" already exists.` },
        { status: 409 }
      );
    }
    if (result.saveError) {
      return NextResponse.json(
        { error: 'Unable to persist counselor changes. Please try again.' },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        counselor: result.counselor,
        counselors: result.counselors,
      },
      { status: 201 }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to create counselor', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const adminCheck = requireAdminSession(req);
    if (!adminCheck.ok) {
      return adminCheck.response;
    }

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json(
        { error: 'Counselor id is required.' },
        { status: 400 }
      );
    }

    const academyId = resolveSessionAcademyId(adminCheck.session);
    const result = await withCounselorsLock(async () => {
      const existing = await readCounselors(true);
      const target = existing.find((c) => c.id === id);
      if (!target) {
        return { notFound: true as const };
      }
      if (!isSameAcademy(target.academyId, academyId)) {
        return { forbidden: true as const };
      }

      const filtered = existing.filter((c) => c.id !== id);
      const remainingInAcademy = filtered.filter((c) =>
        isSameAcademy(c.academyId, academyId)
      );
      if (remainingInAcademy.length === 0) {
        return { lastCounselorError: true as const };
      }

      const saved = await writeCounselors(filtered);
      if (!saved) {
        return { saveError: true as const };
      }
      return {
        notFound: false as const,
        forbidden: false as const,
        lastCounselorError: false as const,
        saveError: false as const,
        counselors: remainingInAcademy.map(sanitizeCounselor),
      };
    });

    if (result.notFound) {
      return NextResponse.json({ error: 'Counselor not found.' }, { status: 404 });
    }
    if ('forbidden' in result && result.forbidden) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }
    if (result.lastCounselorError) {
      return NextResponse.json(
        { error: 'At least one active counselor must remain.' },
        { status: 400 }
      );
    }
    if (result.saveError) {
      return NextResponse.json(
        { error: 'Unable to persist counselor changes. Please try again.' },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      counselors: result.counselors,
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to delete counselor', 500);
  }
}
