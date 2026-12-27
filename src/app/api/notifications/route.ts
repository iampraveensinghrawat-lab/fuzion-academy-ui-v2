import { NextRequest, NextResponse } from 'next/server';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  DEFAULT_ACADEMY_ID,
  resolveAcademyBySlugOrId,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

export interface CloudNotificationRecord {
  id: string;
  title: string;
  message: string;
  mode: 'online' | 'offline' | 'hybrid';
  timing?: string;
  createdAt: string;
}

const DEFAULT_STORAGE_PATH = 'system/fuzion-notifications.json';
const CACHE_TTL_MS = 15_000;

function getStoragePath(academyId: string): string {
  if (!academyId || academyId === DEFAULT_ACADEMY_ID) {
    return DEFAULT_STORAGE_PATH;
  }
  const safeId = academyId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `academies/${safeId}/notifications.json`;
}

async function resolveNotificationAcademyId(req: NextRequest): Promise<string> {
  const session = getSessionFromRequest(req);
  if (session) {
    return resolveSessionAcademyId(session);
  }
  const academySlug = req.nextUrl.searchParams.get('academy')?.trim();
  if (academySlug) {
    const resolved = await resolveAcademyBySlugOrId({ academySlug });
    return resolved.academyId;
  }
  return DEFAULT_ACADEMY_ID;
}

const DEFAULT_NOTIFICATIONS: CloudNotificationRecord[] = [
  {
    id: 'notif-online-1',
    title: 'New Online Spoken English & IELTS Batch (B1–B2)',
    message:
      'Live interactive online classes starting Monday. Includes daily speaking drills, interactive practice & 200+ games access.',
    mode: 'online',
    timing: 'Mon–Fri • 7:00 PM – 8:00 PM IST',
    createdAt: 'Today',
  },
  {
    id: 'notif-offline-1',
    title: 'New Offline Classroom Batch — Pratap Vihar',
    message:
      'Admissions open for Morning & Evening classroom batches at Sector-11, Pratap Vihar, Ghaziabad. Limited 12 seats.',
    mode: 'offline',
    timing: '10:00 AM & 5:30 PM • Ghaziabad Center',
    createdAt: 'Today',
  },
  {
    id: 'notif-hybrid-1',
    title: 'Weekend Fluency & Group Discussion Club',
    message:
      'Special roleplay, debate & interview prep workshop available both in-center (Offline) and via Zoom (Online).',
    mode: 'hybrid',
    timing: 'Saturday • 11:00 AM IST',
    createdAt: 'Yesterday',
  },
];

const globalForNotifs = globalThis as unknown as {
  __fuzionNotifsByAcademy?: Map<string, { items: CloudNotificationRecord[]; at: number }>;
  __fuzionNotifsLock?: Promise<void>;
};

function getCacheMap(): Map<string, { items: CloudNotificationRecord[]; at: number }> {
  if (!globalForNotifs.__fuzionNotifsByAcademy) {
    globalForNotifs.__fuzionNotifsByAcademy = new Map();
  }
  return globalForNotifs.__fuzionNotifsByAcademy;
}

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForNotifs.__fuzionNotifsLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForNotifs.__fuzionNotifsLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function readNotifications(
  academyId: string,
  force = false,
  failOnError = false
): Promise<CloudNotificationRecord[]> {
  const key = academyId || DEFAULT_ACADEMY_ID;
  const isDefault = key === DEFAULT_ACADEMY_ID;
  const cache = getCacheMap();
  const cached = cache.get(key);

  if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.items;
  }

  const res = await readPrivateJson<{ notifications?: CloudNotificationRecord[] }>(
    getStoragePath(key)
  );
  if (res.ok && Array.isArray(res.data?.notifications)) {
    cache.set(key, { items: res.data.notifications, at: Date.now() });
    return res.data.notifications;
  }
  if (!res.ok && res.notFound) {
    if (isDefault) {
      await writeNotifications(key, DEFAULT_NOTIFICATIONS);
      return DEFAULT_NOTIFICATIONS;
    }
    cache.set(key, { items: [], at: Date.now() });
    return [];
  }
  if (!res.ok && failOnError) {
    throw new Error(res.error || 'Failed to read notifications registry');
  }

  if (cached) {
    return cached.items;
  }
  const fallback = isDefault ? DEFAULT_NOTIFICATIONS : [];
  cache.set(key, { items: fallback, at: Date.now() });
  return fallback;
}

async function writeNotifications(
  academyId: string,
  list: CloudNotificationRecord[]
): Promise<boolean> {
  const key = academyId || DEFAULT_ACADEMY_ID;
  const res = await writePrivateJson(getStoragePath(key), { notifications: list });
  if (res.ok) {
    getCacheMap().set(key, { items: list, at: Date.now() });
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
    const academyId = await resolveNotificationAcademyId(req);
    const notifications = await readNotifications(academyId);
    return NextResponse.json(
      { notifications },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch notifications', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = isAuthorizedStaff(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const academyId = resolveSessionAcademyId(auth.session);

    const body = await req.json().catch(() => null);
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 140) : '';
    const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 500) : '';
    const timing = typeof body?.timing === 'string' ? body.timing.trim().slice(0, 120) : '';
    const modeRaw = body?.mode;
    const mode: CloudNotificationRecord['mode'] =
      modeRaw === 'online' || modeRaw === 'offline' || modeRaw === 'hybrid' ? modeRaw : 'online';

    if (!title || !message) {
      return NextResponse.json(
        { error: 'Title and message are required.' },
        { status: 400 }
      );
    }

    const created = await withLock(async () => {
      const existing = await readNotifications(academyId, true, true);
      const item: CloudNotificationRecord = {
        id: `notif-${Date.now()}`,
        title,
        message,
        mode,
        timing: timing || undefined,
        createdAt: new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
        }),
      };
      const updated = [item, ...existing];
      await writeNotifications(academyId, updated);
      return { item, notifications: updated };
    });

    return NextResponse.json({ success: true, ...created }, { status: 201 });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to publish notification', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = isAuthorizedStaff(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const academyId = resolveSessionAcademyId(auth.session);

    const body = await req.json().catch(() => null);
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!id) {
      return NextResponse.json({ error: 'Notification ID is required' }, { status: 400 });
    }

    const result = await withLock(async () => {
      const existing = await readNotifications(academyId, true, true);
      const idx = existing.findIndex((n) => n.id === id);
      if (idx < 0) return null;

      const cur = existing[idx];
      const next: CloudNotificationRecord = {
        ...cur,
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 140) : cur.title,
        message:
          typeof body.message === 'string' && body.message.trim()
            ? body.message.trim().slice(0, 500)
            : cur.message,
        mode:
          body.mode === 'online' || body.mode === 'offline' || body.mode === 'hybrid'
            ? body.mode
            : cur.mode,
        timing:
          typeof body.timing === 'string' ? body.timing.trim().slice(0, 120) || undefined : cur.timing,
      };
      const updated = [...existing];
      updated[idx] = next;
      await writeNotifications(academyId, updated);
      return { item: next, notifications: updated };
    });

    if (!result) {
      return NextResponse.json({ error: 'Notification not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to update notification', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = isAuthorizedStaff(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const academyId = resolveSessionAcademyId(auth.session);

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json({ error: 'Notification ID is required' }, { status: 400 });
    }

    const notifications = await withLock(async () => {
      const existing = await readNotifications(academyId, true, true);
      const filtered = existing.filter((n) => n.id !== id);
      await writeNotifications(academyId, filtered);
      return filtered;
    });

    return NextResponse.json({ success: true, notifications });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to delete notification', 500);
  }
}
