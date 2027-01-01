import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { checkAcademyAccessById } from '@/lib/academyAccessGuard';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';

export const dynamic = 'force-dynamic';

interface ReadLogEntry {
  academyId: string;
  materialId: string;
  studentId: string;
  studentCode: string | null;
  studentName: string | null;
  studentEmail: string | null;
  openCount: number;
  lastOpenedAt: string;
}

interface ReadLogDbRow {
  academy_id: string;
  material_id: string;
  student_id: string;
  student_code?: string | null;
  student_name?: string | null;
  student_email?: string | null;
  open_count?: number | null;
  last_opened_at?: string | null;
}

interface ReaderSummary {
  studentId: string;
  studentCode: string | null;
  studentName: string | null;
  openCount: number;
  lastOpenedAt: string;
}

const globalForReadLogs = globalThis as typeof globalThis & {
  __materialReadLogsLock?: Promise<void>;
};

async function withReadLogsLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForReadLogs.__materialReadLogsLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForReadLogs.__materialReadLogsLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function isMissingReadLogsTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('material_read_logs') ||
    msg.includes('does not exist')
  );
}

function getFallbackPath(academyId: string): string {
  const safeAcademyId = academyId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `system/material-read-logs/${safeAcademyId}.json`;
}

function mapDbRow(row: ReadLogDbRow): ReadLogEntry {
  return {
    academyId: row.academy_id,
    materialId: row.material_id,
    studentId: row.student_id,
    studentCode: row.student_code ?? null,
    studentName: row.student_name ?? null,
    studentEmail: row.student_email ?? null,
    openCount: Number.isFinite(row.open_count) && Number(row.open_count) > 0 ? Number(row.open_count) : 1,
    lastOpenedAt: row.last_opened_at || new Date().toISOString(),
  };
}

async function readFallbackLogs(academyId: string): Promise<ReadLogEntry[]> {
  const res = await readPrivateJson<{ logs?: ReadLogEntry[] }>(getFallbackPath(academyId));
  if (res.ok && Array.isArray(res.data?.logs)) {
    return res.data.logs;
  }
  return [];
}

async function writeFallbackLogs(academyId: string, logs: ReadLogEntry[]): Promise<boolean> {
  const res = await writePrivateJson(getFallbackPath(academyId), { logs });
  return res.ok;
}

export async function GET(req: NextRequest) {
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

    const academyId = resolveSessionAcademyId(session);
    if (!academyId) {
      return NextResponse.json({ error: 'Academy context missing' }, { status: 403 });
    }

    const access = await checkAcademyAccessById(academyId);
    if (!access.allowed) {
      return NextResponse.json({ error: 'Center portal unavailable' }, { status: 403 });
    }

    const materialIdFilter = req.nextUrl.searchParams.get('materialId')?.trim() || '';
    let entries: ReadLogEntry[] = [];
    let usedFallback = !isSupabaseServerConfigured;

    if (isSupabaseServerConfigured) {
      let query = supabaseServer
        .from('material_read_logs')
        .select('academy_id, material_id, student_id, student_code, student_name, student_email, open_count, last_opened_at')
        .eq('academy_id', academyId)
        .order('last_opened_at', { ascending: false });

      if (materialIdFilter) {
        query = query.eq('material_id', materialIdFilter);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        entries = (data as ReadLogDbRow[]).map(mapDbRow);
      } else if (isMissingReadLogsTable(error)) {
        usedFallback = true;
      } else {
        return safeErrorResponse(error, 'Failed to fetch material read logs', 500);
      }
    }

    if (usedFallback) {
      const allFallback = await readFallbackLogs(academyId);
      entries = materialIdFilter
        ? allFallback.filter((e) => e.materialId === materialIdFilter)
        : allFallback;
    }

    const countsByMaterialId: Record<string, number> = {};
    const readersByMaterialId: Record<string, ReaderSummary[]> = {};

    for (const entry of entries) {
      if (!isSameAcademy(entry.academyId, academyId)) continue;
      if (!readersByMaterialId[entry.materialId]) {
        readersByMaterialId[entry.materialId] = [];
      }
      readersByMaterialId[entry.materialId].push({
        studentId: entry.studentId,
        studentCode: entry.studentCode ?? null,
        studentName: entry.studentName ?? null,
        openCount: entry.openCount,
        lastOpenedAt: entry.lastOpenedAt,
      });
    }

    for (const [matId, readers] of Object.entries(readersByMaterialId)) {
      readers.sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
      countsByMaterialId[matId] = readers.length;
    }

    return NextResponse.json(
      { countsByMaterialId, readersByMaterialId },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to fetch material read logs', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'student') {
      return NextResponse.json(
        { error: 'Forbidden: only student accounts can log material reads' },
        { status: 403 }
      );
    }

    const academyId = resolveSessionAcademyId(session);
    if (!academyId) {
      return NextResponse.json({ error: 'Academy context missing' }, { status: 403 });
    }

    const access = await checkAcademyAccessById(academyId);
    if (!access.allowed) {
      return NextResponse.json({ error: 'Center portal unavailable' }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as {
      materialId?: unknown;
      studentCode?: unknown;
      studentName?: unknown;
    } | null;

    const materialId = typeof body?.materialId === 'string' ? body.materialId.trim() : '';
    if (!materialId || materialId.length > 120 || materialId.includes('..') || materialId.includes('\\')) {
      return NextResponse.json({ error: 'Valid materialId is required' }, { status: 400 });
    }

    const cloud = await getCloudRegistry();
    const studentRecord = cloud.users.find(
      (u) =>
        u.role === 'student' &&
        isSameAcademy(u.academyId, academyId) &&
        (u.email.toLowerCase() === session.email.toLowerCase() || u.id === session.userId)
    );

    const studentId = studentRecord?.id || session.userId;
    const studentCode =
      studentRecord?.studentCode?.trim() ||
      (typeof body?.studentCode === 'string' && body.studentCode.trim()
        ? body.studentCode.trim().slice(0, 40)
        : null);
    const studentName =
      studentRecord?.name?.trim() ||
      (typeof body?.studentName === 'string' && body.studentName.trim()
        ? body.studentName.trim().slice(0, 120)
        : null);
    const studentEmail = studentRecord?.email?.trim().toLowerCase() || session.email.toLowerCase();
    const nowIso = new Date().toISOString();

    let savedEntry: ReadLogEntry | null = null;
    let useFallback = !isSupabaseServerConfigured;

    if (isSupabaseServerConfigured) {
      const { data: existing, error: lookupError } = await supabaseServer
        .from('material_read_logs')
        .select('id, open_count')
        .eq('academy_id', academyId)
        .eq('material_id', materialId)
        .eq('student_id', studentId)
        .maybeSingle();

      if (lookupError) {
        if (isMissingReadLogsTable(lookupError)) {
          useFallback = true;
        } else {
          return safeErrorResponse(lookupError, 'Failed to check material read log', 500);
        }
      } else {
        const nextOpenCount =
          existing && Number.isFinite(existing.open_count) ? Number(existing.open_count) + 1 : 1;

        const { data: upserted, error: upsertError } = await supabaseServer
          .from('material_read_logs')
          .upsert(
            {
              academy_id: academyId,
              material_id: materialId,
              student_id: studentId,
              student_code: studentCode,
              student_name: studentName,
              student_email: studentEmail,
              open_count: nextOpenCount,
              last_opened_at: nowIso,
            },
            { onConflict: 'academy_id,material_id,student_id' }
          )
          .select('academy_id, material_id, student_id, student_code, student_name, student_email, open_count, last_opened_at')
          .maybeSingle();

        if (upsertError) {
          if (isMissingReadLogsTable(upsertError)) {
            useFallback = true;
          } else {
            return safeErrorResponse(upsertError, 'Failed to record material read log', 500);
          }
        } else if (upserted) {
          savedEntry = mapDbRow(upserted as ReadLogDbRow);
        }
      }
    }

    if (useFallback) {
      savedEntry = await withReadLogsLock(async () => {
        const logs = await readFallbackLogs(academyId);
        const existingIndex = logs.findIndex(
          (l) => l.materialId === materialId && l.studentId === studentId
        );
        let entry: ReadLogEntry;
        if (existingIndex >= 0) {
          const prev = logs[existingIndex];
          entry = {
            ...prev,
            studentCode: studentCode ?? prev.studentCode,
            studentName: studentName ?? prev.studentName,
            studentEmail: studentEmail ?? prev.studentEmail,
            openCount: (prev.openCount || 0) + 1,
            lastOpenedAt: nowIso,
          };
          logs[existingIndex] = entry;
        } else {
          entry = {
            academyId,
            materialId,
            studentId,
            studentCode,
            studentName,
            studentEmail,
            openCount: 1,
            lastOpenedAt: nowIso,
          };
          logs.unshift(entry);
        }
        await writeFallbackLogs(academyId, logs);
        return entry;
      });
    }

    return NextResponse.json({
      success: true,
      log: {
        materialId: savedEntry?.materialId || materialId,
        studentId: savedEntry?.studentId || studentId,
        studentCode: savedEntry?.studentCode ?? studentCode,
        studentName: savedEntry?.studentName ?? studentName,
        openCount: savedEntry?.openCount ?? 1,
        lastOpenedAt: savedEntry?.lastOpenedAt || nowIso,
      },
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to record material read log', 500);
  }
}
