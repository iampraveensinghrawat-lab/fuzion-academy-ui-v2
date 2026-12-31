import { NextRequest, NextResponse } from 'next/server';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  ALLOWED_CRM_COURSES,
  AllowedCrmCourse,
  calculateEnquiryAiScore,
  ENQUIRY_STATUSES,
  EnquiryRecord,
  EnquiryStatus,
  verifyActiveCrmActor,
} from '@/lib/crmAuth';
import {
  DEFAULT_ACADEMY_ID,
  isSameAcademy,
  resolveAcademyBySlugOrId,
} from '@/lib/tenantContext';
import {
  checkAcademyAccessById,
  formatAcademyBlockMessage,
} from '@/lib/academyAccessGuard';

export const dynamic = 'force-dynamic';

const STORAGE_PATH = 'system/fuzion-enquiries.json';
const CACHE_TTL_MS = 10_000;
const MAX_ENQUIRIES = 2000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ALLOWED_COURSES_SET = new Set<string>(ALLOWED_CRM_COURSES);
const ALLOWED_STATUSES_SET = new Set<string>(ENQUIRY_STATUSES);

function buildDefaultEnquiries(): EnquiryRecord[] {
  const now = Date.now();
  const seeds: Array<Omit<EnquiryRecord, 'aiScore' | 'aiLabel'>> = [
    {
      id: 'FZ-1001',
      name: 'Aarav Malhotra',
      phone: '9811045210',
      email: 'aarav.m@gmail.com',
      course: 'IELTS Prep',
      background: 'Working Professional (Study Abroad / Visa Target 7.5 Band)',
      source: 'Walk-in',
      status: 'Counselling',
      staff: 'Admissions Counselor',
      followUp: 'Tomorrow, 11:00 AM',
      notes: 'Needs weekend evening mock speaking sessions.',
      createdAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'FZ-1002',
      name: 'Sneha Nair',
      phone: '9871234901',
      email: 'sneha.nair@outlook.com',
      course: 'Spoken English',
      background: 'College Graduate preparing for corporate communication',
      source: 'WhatsApp Bot',
      status: 'Interested',
      staff: 'Rahul Sharma',
      followUp: 'Today, 5:30 PM',
      notes: 'Requested B1-Evening batch demo link.',
      createdAt: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'FZ-1003',
      name: 'Rohan Deshmukh',
      phone: '9910388412',
      email: 'rohan.d@yahoo.com',
      course: 'Job Readiness',
      background: 'Final-year B.Tech Student targeting campus placements',
      source: 'Website',
      status: 'New Enquiry',
      staff: 'Priya Verma',
      followUp: 'Today, 6:00 PM',
      notes: 'Submitted form for resume + mock interview track.',
      createdAt: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'FZ-1004',
      name: 'Meera Kapoor',
      phone: '9818765409',
      email: 'meera.kapoor@gmail.com',
      course: 'Public Speaking',
      background: 'Team Lead seeking executive stage confidence',
      source: 'Referral',
      status: 'Enrolled',
      staff: 'Admissions Counselor',
      notes: 'Completed fee payment; ready for onboarding.',
      createdAt: new Date(now - 48 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'FZ-1005',
      name: 'Kabir Joshi',
      phone: '9711567823',
      course: 'Soft Skills & Interview Prep',
      background: 'MBA Fresher preparing for HR interview rounds',
      source: 'Instagram',
      status: 'Contacted',
      staff: 'Rahul Sharma',
      followUp: 'In 2 days',
      notes: 'Sent brochure on WhatsApp; awaiting demo slot confirmation.',
      createdAt: new Date(now - 72 * 60 * 60 * 1000).toISOString(),
    },
  ];

  return seeds.map((entry) => ({
    ...entry,
    ...calculateEnquiryAiScore({
      background: entry.background,
      source: entry.source,
      status: entry.status,
    }),
  }));
}

const globalForEnquiries = globalThis as unknown as {
  __fuzionEnquiries?: EnquiryRecord[];
  __fuzionEnquiriesAt?: number;
  __fuzionEnquiriesLock?: Promise<void>;
};

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForEnquiries.__fuzionEnquiriesLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForEnquiries.__fuzionEnquiriesLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function writeEnquiries(list: EnquiryRecord[]): Promise<boolean> {
  const res = await writePrivateJson(STORAGE_PATH, { enquiries: list });
  if (res.ok) {
    globalForEnquiries.__fuzionEnquiries = list;
    globalForEnquiries.__fuzionEnquiriesAt = Date.now();
    return true;
  }
  return false;
}

async function readEnquiries(force = false, failOnError = false): Promise<EnquiryRecord[]> {
  if (
    !force &&
    Array.isArray(globalForEnquiries.__fuzionEnquiries) &&
    Date.now() - (globalForEnquiries.__fuzionEnquiriesAt ?? 0) < CACHE_TTL_MS
  ) {
    return globalForEnquiries.__fuzionEnquiries;
  }

  const res = await readPrivateJson<{ enquiries?: EnquiryRecord[] }>(STORAGE_PATH);
  if (res.ok && Array.isArray(res.data?.enquiries)) {
    globalForEnquiries.__fuzionEnquiries = res.data.enquiries;
    globalForEnquiries.__fuzionEnquiriesAt = Date.now();
    return res.data.enquiries;
  }
  if (!res.ok && res.notFound) {
    if (process.env.NODE_ENV === 'production') {
      globalForEnquiries.__fuzionEnquiries = [];
      globalForEnquiries.__fuzionEnquiriesAt = Date.now();
      return [];
    }
    const seeded = buildDefaultEnquiries();
    await writeEnquiries(seeded);
    return seeded;
  }
  if (!res.ok && failOnError) {
    throw new Error(res.error || 'Failed to load CRM enquiries');
  }

  if (Array.isArray(globalForEnquiries.__fuzionEnquiries)) {
    return globalForEnquiries.__fuzionEnquiries;
  }
  if (process.env.NODE_ENV === 'production') {
    return [];
  }
  const seeded = buildDefaultEnquiries();
  globalForEnquiries.__fuzionEnquiries = seeded;
  globalForEnquiries.__fuzionEnquiriesAt = Date.now();
  return seeded;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits.slice(0, 15);
}

function nextEnquiryId(existing: EnquiryRecord[]): string {
  let maxNum = 1000;
  for (const item of existing) {
    const match = /^FZ-(\d+)$/i.exec(item.id.trim());
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `FZ-${maxNum + 1}`;
}

export async function GET(req: NextRequest) {
  try {
    const actor = await verifyActiveCrmActor(req);
    if (!actor.authenticated) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const allEnquiries = await readEnquiries();
    const enquiries = allEnquiries.filter((e) => isSameAcademy(e.academyId, actor.academyId));
    return NextResponse.json(
      { enquiries },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to fetch enquiries', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await verifyActiveCrmActor(req);
    const isStaff = actor.authenticated;

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
    }

    const name = sanitizeText(body.name, 80);
    const phone = normalizePhone(body.phone);
    const rawEmail = sanitizeText(body.email, 120).toLowerCase();
    const rawCourse = sanitizeText(body.course, 60);
    const background = sanitizeText(body.background, 200) || 'Learner';
    const rawSource = sanitizeText(body.source, 60);
    const rawStatus = sanitizeText(body.status, 40);
    const notes = sanitizeText(body.notes, 500);

    if (name.length < 2) {
      return NextResponse.json(
        { error: 'Lead name must be at least 2 characters.' },
        { status: 400 }
      );
    }

    if (phone.length < 10 || phone.length > 15) {
      return NextResponse.json(
        { error: 'Please provide a valid 10-digit mobile number.' },
        { status: 400 }
      );
    }

    if (rawEmail && !EMAIL_REGEX.test(rawEmail)) {
      return NextResponse.json(
        { error: 'Please provide a valid email address.' },
        { status: 400 }
      );
    }

    let course: AllowedCrmCourse = 'Spoken English';
    if (rawCourse) {
      if (!ALLOWED_COURSES_SET.has(rawCourse)) {
        return NextResponse.json(
          { error: 'Selected course is not supported.' },
          { status: 400 }
        );
      }
      course = rawCourse as AllowedCrmCourse;
    }

    let status: EnquiryStatus = 'New Enquiry';
    if (isStaff && rawStatus) {
      if (!ALLOWED_STATUSES_SET.has(rawStatus)) {
        return NextResponse.json(
          { error: 'Invalid enquiry status.' },
          { status: 400 }
        );
      }
      status = rawStatus as EnquiryStatus;
    }

    const source = isStaff
      ? rawSource || 'Walk-in'
      : rawSource && ['Website', 'WhatsApp Bot', 'Landing Page', 'English Level Test'].includes(rawSource)
        ? rawSource
        : 'Website';

    const staff = isStaff
      ? sanitizeText(body.staff, 80) || actor.counselor?.name || 'Admissions Counselor'
      : 'Admissions Desk';

    const followUp = isStaff ? sanitizeText(body.followUp, 60) : '';

    const { aiScore, aiLabel } = calculateEnquiryAiScore({
      background,
      source,
      status,
    });

    const result = await withLock(async () => {
      const existing = await readEnquiries(true, true);
      if (!isStaff && existing.length >= MAX_ENQUIRIES) {
        return { capacityFull: true as const };
      }

      const targetAcademyId = isStaff
        ? actor.academyId
        : (
            await resolveAcademyBySlugOrId({
              academySlug: typeof body.academySlug === 'string' ? body.academySlug : undefined,
              academyId: typeof body.academyId === 'string' ? body.academyId : undefined,
            })
          ).academyId || DEFAULT_ACADEMY_ID;

      if (!isStaff) {
        const access = await checkAcademyAccessById(targetAcademyId);
        if (!access.allowed) {
          return {
            capacityFull: false as const,
            saveError: false as const,
            blockedAccess: access,
          };
        }
      }

      const enquiry: EnquiryRecord = {
        id: nextEnquiryId(existing),
        academyId: targetAcademyId,
        name,
        phone,
        ...(rawEmail ? { email: rawEmail } : {}),
        course,
        background,
        source,
        status,
        staff,
        ...(followUp ? { followUp } : {}),
        ...(notes ? { notes } : {}),
        aiScore,
        aiLabel,
        createdAt: new Date().toISOString(),
      };

      const updated = [enquiry, ...existing];
      const saved = await writeEnquiries(updated);
      if (!saved) {
        return { saveError: true as const };
      }
      return {
        capacityFull: false as const,
        saveError: false as const,
        enquiry,
        enquiries: updated.filter((e) => isSameAcademy(e.academyId, targetAcademyId)),
      };
    });

    if ('blockedAccess' in result && result.blockedAccess) {
      return NextResponse.json(
        {
          error: formatAcademyBlockMessage(
            result.blockedAccess.reason,
            result.blockedAccess.academyName
          ),
          code: 'ACADEMY_PAUSED',
          reason: result.blockedAccess.reason,
        },
        { status: 403 }
      );
    }
    if (result.capacityFull) {
      return NextResponse.json(
        { error: 'Enquiry inbox is temporarily full. Please call our helpline.' },
        { status: 503 }
      );
    }
    if (result.saveError) {
      return NextResponse.json(
        { error: 'Unable to save enquiry right now. Please try again.' },
        { status: 503 }
      );
    }

    if (isStaff) {
      return NextResponse.json(
        {
          success: true,
          enquiry: result.enquiry,
          enquiries: result.enquiries,
        },
        { status: 201 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        enquiry: {
          id: result.enquiry.id,
          name: result.enquiry.name,
          course: result.enquiry.course,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to create enquiry', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await verifyActiveCrmActor(req);
    if (!actor.authenticated) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const id = sanitizeText(body?.id, 40);
    if (!id) {
      return NextResponse.json({ error: 'Enquiry id is required.' }, { status: 400 });
    }

    const result = await withLock(async () => {
      const existing = await readEnquiries(true, true);
      const idx = existing.findIndex((item) => item.id === id);
      if (idx === -1) {
        return { errorStatus: 404 as const, errorMsg: 'Enquiry not found.' };
      }

      const current = existing[idx];
      if (!isSameAcademy(current.academyId, actor.academyId)) {
        return { errorStatus: 403 as const, errorMsg: 'Forbidden: cross-academy access denied.' };
      }

      let nextName = current.name;
      if (body.name !== undefined) {
        const sanitized = sanitizeText(body.name, 80);
        if (sanitized.length < 2) {
          return {
            errorStatus: 400 as const,
            errorMsg: 'Lead name must be at least 2 characters.',
          };
        }
        nextName = sanitized;
      }

      let nextPhone = current.phone;
      if (body.phone !== undefined) {
        const normalized = normalizePhone(body.phone);
        if (normalized.length < 10 || normalized.length > 15) {
          return {
            errorStatus: 400 as const,
            errorMsg: 'Please provide a valid 10-digit mobile number.',
          };
        }
        nextPhone = normalized;
      }

      let nextEmail = current.email;
      if (body.email !== undefined) {
        const sanitizedEmail = sanitizeText(body.email, 120).toLowerCase();
        if (sanitizedEmail && !EMAIL_REGEX.test(sanitizedEmail)) {
          return {
            errorStatus: 400 as const,
            errorMsg: 'Please provide a valid email address.',
          };
        }
        nextEmail = sanitizedEmail || undefined;
      }

      let nextCourse = current.course;
      if (body.course !== undefined) {
        const sanitizedCourse = sanitizeText(body.course, 60);
        if (!ALLOWED_COURSES_SET.has(sanitizedCourse)) {
          return {
            errorStatus: 400 as const,
            errorMsg: 'Selected course is not supported.',
          };
        }
        nextCourse = sanitizedCourse as AllowedCrmCourse;
      }

      let nextStatus = current.status;
      if (body.status !== undefined) {
        const sanitizedStatus = sanitizeText(body.status, 40);
        if (!ALLOWED_STATUSES_SET.has(sanitizedStatus)) {
          return {
            errorStatus: 400 as const,
            errorMsg: 'Invalid enquiry status.',
          };
        }
        nextStatus = sanitizedStatus as EnquiryStatus;
      }

      const nextBackground =
        body.background !== undefined
          ? sanitizeText(body.background, 200) || current.background
          : current.background;

      const nextSource =
        body.source !== undefined
          ? sanitizeText(body.source, 60) || current.source
          : current.source;

      const nextStaff =
        body.staff !== undefined
          ? sanitizeText(body.staff, 80) || current.staff
          : current.staff;

      const nextFollowUp =
        body.followUp !== undefined
          ? sanitizeText(body.followUp, 60) || undefined
          : current.followUp;

      const nextNotes =
        body.notes !== undefined
          ? sanitizeText(body.notes, 500) || undefined
          : current.notes;

      const { aiScore, aiLabel } = calculateEnquiryAiScore({
        background: nextBackground,
        source: nextSource,
        status: nextStatus,
      });

      const updatedEnquiry: EnquiryRecord = {
        ...current,
        name: nextName,
        phone: nextPhone,
        ...(nextEmail ? { email: nextEmail } : { email: undefined }),
        course: nextCourse,
        background: nextBackground,
        source: nextSource,
        status: nextStatus,
        staff: nextStaff,
        ...(nextFollowUp ? { followUp: nextFollowUp } : { followUp: undefined }),
        ...(nextNotes ? { notes: nextNotes } : { notes: undefined }),
        aiScore,
        aiLabel,
      };
      if (!nextEmail) delete updatedEnquiry.email;
      if (!nextFollowUp) delete updatedEnquiry.followUp;
      if (!nextNotes) delete updatedEnquiry.notes;

      const updated = [...existing];
      updated[idx] = updatedEnquiry;
      const saved = await writeEnquiries(updated);
      if (!saved) {
        return { errorStatus: 503, errorMsg: 'Unable to persist enquiry update. Please try again.' };
      }

      return {
        enquiry: updatedEnquiry,
        enquiries: updated.filter((e) => isSameAcademy(e.academyId, actor.academyId)),
      };
    });

    if ('errorStatus' in result) {
      return NextResponse.json({ error: result.errorMsg }, { status: result.errorStatus });
    }

    return NextResponse.json({
      success: true,
      enquiry: result.enquiry,
      enquiries: result.enquiries,
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update enquiry', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const actor = await verifyActiveCrmActor(req);
    if (!actor.authenticated) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json({ error: 'Enquiry id is required.' }, { status: 400 });
    }

    const result = await withLock(async () => {
      const existing = await readEnquiries(true, true);
      const target = existing.find((e) => e.id === id);
      if (!target) {
        return { notFound: true as const, forbidden: false as const };
      }
      if (!isSameAcademy(target.academyId, actor.academyId)) {
        return { notFound: false as const, forbidden: true as const };
      }

      const filtered = existing.filter((e) => e.id !== id);
      const saved = await writeEnquiries(filtered);
      if (!saved) {
        return { notFound: false as const, forbidden: false as const, saveError: true as const };
      }
      return {
        notFound: false as const,
        forbidden: false as const,
        saveError: false as const,
        enquiries: filtered.filter((e) => isSameAcademy(e.academyId, actor.academyId)),
      };
    });

    if (result.forbidden) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied.' },
        { status: 403 }
      );
    }
    if (result.notFound) {
      return NextResponse.json({ error: 'Enquiry not found.' }, { status: 404 });
    }
    if (result.saveError) {
      return NextResponse.json(
        { error: 'Unable to persist enquiry deletion. Please try again.' },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      enquiries: result.enquiries,
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to delete enquiry', 500);
  }
}
