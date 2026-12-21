import { NextRequest, NextResponse } from 'next/server';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  DEFAULT_ACADEMY_ID,
  isSameAcademy,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

export interface BatchRecord {
  id: string;
  academyId?: string;
  name: string;
  mode: 'online' | 'offline' | 'hybrid';
  timing?: string;
  level?: string;
  createdAt: string;
}

const STORAGE_PATH = 'system/fuzion-batches.json';
const CACHE_TTL_MS = 10_000;

const DEFAULT_BATCHES: BatchRecord[] = [
  {
    id: 'batch-b1-evening',
    academyId: DEFAULT_ACADEMY_ID,
    name: 'B1-Evening',
    mode: 'hybrid',
    timing: 'Mon–Fri • 6:00 PM',
    level: 'B1 Intermediate',
    createdAt: 'Default',
  },
  {
    id: 'batch-a2-morning',
    academyId: DEFAULT_ACADEMY_ID,
    name: 'A2-Morning',
    mode: 'offline',
    timing: 'Mon–Fri • 10:00 AM',
    level: 'A2 Elementary',
    createdAt: 'Default',
  },
  {
    id: 'batch-b2-advanced',
    academyId: DEFAULT_ACADEMY_ID,
    name: 'B2-Advanced',
    mode: 'hybrid',
    timing: 'Mon–Fri • 7:30 PM',
    level: 'B2 Upper-Intermediate',
    createdAt: 'Default',
  },
  {
    id: 'batch-ielts',
    academyId: DEFAULT_ACADEMY_ID,
    name: 'IELTS-Batch',
    mode: 'online',
    timing: 'Mon–Sat • 8:00 PM',
    level: 'IELTS 7.0+ Target',
    createdAt: 'Default',
  },
];

const globalForBatches = globalThis as unknown as {
  __fuzionBatches?: BatchRecord[];
  __fuzionBatchesAt?: number;
  __fuzionBatchesLock?: Promise<void>;
};

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForBatches.__fuzionBatchesLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForBatches.__fuzionBatchesLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function readBatches(force = false, failOnError = false): Promise<BatchRecord[]> {
  if (
    !force &&
    Array.isArray(globalForBatches.__fuzionBatches) &&
    Date.now() - (globalForBatches.__fuzionBatchesAt ?? 0) < CACHE_TTL_MS
  ) {
    return globalForBatches.__fuzionBatches;
  }

  const res = await readPrivateJson<{ batches?: BatchRecord[] }>(STORAGE_PATH);
  if (res.ok && Array.isArray(res.data?.batches) && res.data.batches.length > 0) {
    globalForBatches.__fuzionBatches = res.data.batches;
    globalForBatches.__fuzionBatchesAt = Date.now();
    return res.data.batches;
  }
  if (!res.ok && res.notFound) {
    await writeBatches(DEFAULT_BATCHES);
    return DEFAULT_BATCHES;
  }
  if (!res.ok && failOnError) {
    throw new Error(res.error || 'Failed to read batches registry');
  }

  if (Array.isArray(globalForBatches.__fuzionBatches) && globalForBatches.__fuzionBatches.length > 0) {
    return globalForBatches.__fuzionBatches;
  }
  globalForBatches.__fuzionBatches = DEFAULT_BATCHES;
  return DEFAULT_BATCHES;
}

async function writeBatches(list: BatchRecord[]): Promise<boolean> {
  const res = await writePrivateJson(STORAGE_PATH, { batches: list });
  if (res.ok) {
    globalForBatches.__fuzionBatches = list;
    globalForBatches.__fuzionBatchesAt = Date.now();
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
    const auth = isAuthorizedStaff(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const sessionAcademyId = resolveSessionAcademyId(auth.session);
    const allBatches = await readBatches();
    const batches = allBatches.filter((b) => isSameAcademy(b.academyId, sessionAcademyId));
    return NextResponse.json(
      { batches },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch batches', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = isAuthorizedStaff(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json().catch(() => null);
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 60) : '';
    const timing = typeof body?.timing === 'string' ? body.timing.trim().slice(0, 100) : '';
    const level = typeof body?.level === 'string' ? body.level.trim().slice(0, 80) : '';
    const modeRaw = body?.mode;
    const mode: BatchRecord['mode'] =
      modeRaw === 'online' || modeRaw === 'offline' || modeRaw === 'hybrid' ? modeRaw : 'hybrid';

    if (name.length < 2) {
      return NextResponse.json(
        { error: 'Batch name must be at least 2 characters.' },
        { status: 400 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(auth.session);
    const result = await withLock(async () => {
      const existing = await readBatches(true, true);
      const duplicate = existing.some(
        (b) =>
          isSameAcademy(b.academyId, sessionAcademyId) &&
          b.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (duplicate) {
        return { duplicate: true as const };
      }

      const batch: BatchRecord = {
        id: `batch-${Date.now()}`,
        academyId: sessionAcademyId,
        name,
        mode,
        timing: timing || undefined,
        level: level || undefined,
        createdAt: new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      };

      const updated = [...existing, batch];
      const saved = await writeBatches(updated);
      if (!saved) {
        return { duplicate: false as const, saveError: true as const };
      }
      return {
        duplicate: false as const,
        saveError: false as const,
        batch,
        batches: updated.filter((b) => isSameAcademy(b.academyId, sessionAcademyId)),
      };
    });

    if (result.duplicate) {
      return NextResponse.json(
        { error: `Batch "${name}" already exists.` },
        { status: 409 }
      );
    }
    if (result.saveError) {
      return NextResponse.json(
        { error: 'Unable to persist batch. Please try again.' },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { success: true, batch: result.batch, batches: result.batches },
      { status: 201 }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to create batch', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = isAuthorizedStaff(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    const name = req.nextUrl.searchParams.get('name')?.trim().toLowerCase() || '';

    if (!id && !name) {
      return NextResponse.json({ error: 'Batch id or name is required.' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(auth.session);
    const result = await withLock(async () => {
      const existing = await readBatches(true, true);
      const target = existing.find((b) => {
        if (id && b.id === id) return true;
        if (name && b.name.trim().toLowerCase() === name) return true;
        return false;
      });
      if (target && !isSameAcademy(target.academyId, sessionAcademyId)) {
        return { forbidden: true as const, lastBatchError: false as const, saveError: false as const };
      }

      const filtered = existing.filter((b) => {
        if (!isSameAcademy(b.academyId, sessionAcademyId)) return true;
        if (id && b.id === id) return false;
        if (name && b.name.trim().toLowerCase() === name) return false;
        return true;
      });

      const academyRemaining = filtered.filter((b) => isSameAcademy(b.academyId, sessionAcademyId));
      if (academyRemaining.length === 0) {
        return { forbidden: false as const, lastBatchError: true as const, saveError: false as const };
      }

      const saved = await writeBatches(filtered);
      if (!saved) {
        return { forbidden: false as const, lastBatchError: false as const, saveError: true as const };
      }
      return {
        forbidden: false as const,
        lastBatchError: false as const,
        saveError: false as const,
        batches: academyRemaining,
      };
    });

    if (result.forbidden) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    if (result.lastBatchError) {
      return NextResponse.json(
        { error: 'At least one active batch must remain.' },
        { status: 400 }
      );
    }
    if (result.saveError) {
      return NextResponse.json(
        { error: 'Unable to persist batch removal. Please try again.' },
        { status: 503 }
      );
    }

    return NextResponse.json({ success: true, batches: result.batches });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to delete batch', 500);
  }
}
