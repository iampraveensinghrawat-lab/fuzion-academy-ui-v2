import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { resolveSessionAcademyId } from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

export interface StudentNotificationPreferences {
  sessionReminders: boolean;
  homeworkAlerts: boolean;
  batchAnnouncements: boolean;
}

interface StoredPrefRow {
  daily_practice_reminders: boolean;
  homework_quiz_alerts: boolean;
  live_class_reminders: boolean;
  role_prefs?: Record<string, boolean>;
  updated_at: string;
}

interface PrivatePrefsPayload {
  preferencesByUser?: Record<string, StoredPrefRow>;
}

function sanitizeRolePrefs(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = k.trim();
    if (!cleanKey || cleanKey.length > 64 || RESERVED_KEYS.has(cleanKey)) continue;
    if (typeof v === 'boolean') {
      out[cleanKey] = v;
    }
  }
  return out;
}

const DEFAULT_PREFERENCES: StudentNotificationPreferences = {
  sessionReminders: true,
  homeworkAlerts: true,
  batchAnnouncements: true,
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf']);

const globalForPrefs = globalThis as unknown as {
  __sysNotifPrefsLock?: Promise<void>;
};

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForPrefs.__sysNotifPrefsLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForPrefs.__sysNotifPrefsLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function getStoragePath(academyId: string): string {
  const safeId = academyId.replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
  return `academies/${safeId}/notif-prefs.json`;
}

function rowToPreferences(row?: Partial<StoredPrefRow> | null): StudentNotificationPreferences {
  return {
    sessionReminders:
      typeof row?.daily_practice_reminders === 'boolean'
        ? row.daily_practice_reminders
        : DEFAULT_PREFERENCES.sessionReminders,
    homeworkAlerts:
      typeof row?.homework_quiz_alerts === 'boolean'
        ? row.homework_quiz_alerts
        : DEFAULT_PREFERENCES.homeworkAlerts,
    batchAnnouncements:
      typeof row?.live_class_reminders === 'boolean'
        ? row.live_class_reminders
        : DEFAULT_PREFERENCES.batchAnnouncements,
  };
}

function preferencesToRow(prefs: StudentNotificationPreferences): StoredPrefRow {
  return {
    daily_practice_reminders: prefs.sessionReminders,
    homework_quiz_alerts: prefs.homeworkAlerts,
    live_class_reminders: prefs.batchAnnouncements,
    updated_at: new Date().toISOString(),
  };
}

async function readFromPrivateStorage(
  academyId: string,
  userKey: string
): Promise<StudentNotificationPreferences | null> {
  if (!userKey || RESERVED_KEYS.has(userKey)) return null;
  const res = await readPrivateJson<PrivatePrefsPayload>(getStoragePath(academyId));
  if (!res.ok || !res.data?.preferencesByUser || typeof res.data.preferencesByUser !== 'object') {
    return null;
  }
  const map = res.data.preferencesByUser;
  if (!Object.prototype.hasOwnProperty.call(map, userKey)) {
    return null;
  }
  return rowToPreferences(map[userKey]);
}

async function readRolePrefsFromPrivateStorage(
  academyId: string,
  userKey: string
): Promise<Record<string, boolean>> {
  if (!userKey || RESERVED_KEYS.has(userKey)) return {};
  const res = await readPrivateJson<PrivatePrefsPayload>(getStoragePath(academyId));
  if (!res.ok || !res.data?.preferencesByUser || typeof res.data.preferencesByUser !== 'object') {
    return {};
  }
  const map = res.data.preferencesByUser;
  if (!Object.prototype.hasOwnProperty.call(map, userKey)) {
    return {};
  }
  return sanitizeRolePrefs(map[userKey]?.role_prefs);
}

async function writeToPrivateStorage(
  academyId: string,
  userKey: string,
  prefs: StudentNotificationPreferences,
  rolePrefsPatch?: Record<string, boolean>
): Promise<Record<string, boolean>> {
  if (!userKey || RESERVED_KEYS.has(userKey)) return {};
  return withLock(async () => {
    const path = getStoragePath(academyId);
    const existing = await readPrivateJson<PrivatePrefsPayload>(path);
    const nextMap: Record<string, StoredPrefRow> = Object.create(null);

    if (existing.ok && existing.data?.preferencesByUser && typeof existing.data.preferencesByUser === 'object') {
      for (const [k, v] of Object.entries(existing.data.preferencesByUser)) {
        if (!RESERVED_KEYS.has(k) && v && typeof v === 'object') {
          nextMap[k] = v;
        }
      }
    }

    const prevRolePrefs = sanitizeRolePrefs(nextMap[userKey]?.role_prefs);
    const mergedRolePrefs = rolePrefsPatch
      ? { ...prevRolePrefs, ...sanitizeRolePrefs(rolePrefsPatch) }
      : prevRolePrefs;

    nextMap[userKey] = {
      ...preferencesToRow(prefs),
      ...(Object.keys(mergedRolePrefs).length > 0 ? { role_prefs: mergedRolePrefs } : {}),
    };
    await writePrivateJson(path, { preferencesByUser: nextMap });
    return mergedRolePrefs;
  });
}

async function loadUserPreferences(
  userId: string,
  academyId: string
): Promise<{
  preferences: StudentNotificationPreferences;
  rolePrefs: Record<string, boolean>;
  storageMode: 'postgres' | 'storage';
}> {
  const rolePrefs = await readRolePrefsFromPrivateStorage(academyId, userId);
  const canUsePostgres =
    isSupabaseServerConfigured && UUID_RE.test(userId) && UUID_RE.test(academyId);

  if (canUsePostgres) {
    try {
      const { data, error } = await supabaseServer
        .from('user_notification_preferences')
        .select('daily_practice_reminders, homework_quiz_alerts, live_class_reminders, updated_at')
        .eq('user_id', userId)
        .eq('academy_id', academyId)
        .maybeSingle();

      if (!error) {
        if (data) {
          return {
            preferences: rowToPreferences(data as Partial<StoredPrefRow>),
            rolePrefs,
            storageMode: 'postgres',
          };
        }
        // Table exists but no row yet — check private storage fallback before returning defaults
        const fallback = await readFromPrivateStorage(academyId, userId);
        return {
          preferences: fallback ?? { ...DEFAULT_PREFERENCES },
          rolePrefs,
          storageMode: fallback ? 'storage' : 'postgres',
        };
      }
    } catch {
      // Fall through gracefully to Private Storage fallback
    }
  }

  const stored = await readFromPrivateStorage(academyId, userId);
  return {
    preferences: stored ?? { ...DEFAULT_PREFERENCES },
    rolePrefs,
    storageMode: 'storage',
  };
}

async function saveUserPreferences(
  userId: string,
  academyId: string,
  prefs: StudentNotificationPreferences,
  rolePrefsPatch?: Record<string, boolean>
): Promise<{
  preferences: StudentNotificationPreferences;
  rolePrefs: Record<string, boolean>;
  storageMode: 'postgres' | 'storage';
}> {
  const canUsePostgres =
    isSupabaseServerConfigured && UUID_RE.test(userId) && UUID_RE.test(academyId);

  let savedRolePrefs: Record<string, boolean> = {};
  if (rolePrefsPatch && Object.keys(rolePrefsPatch).length > 0) {
    savedRolePrefs = await writeToPrivateStorage(academyId, userId, prefs, rolePrefsPatch);
  } else {
    savedRolePrefs = await readRolePrefsFromPrivateStorage(academyId, userId);
  }

  if (canUsePostgres) {
    try {
      const row = preferencesToRow(prefs);
      const { error } = await supabaseServer
        .from('user_notification_preferences')
        .upsert(
          {
            user_id: userId,
            academy_id: academyId,
            daily_practice_reminders: row.daily_practice_reminders,
            homework_quiz_alerts: row.homework_quiz_alerts,
            live_class_reminders: row.live_class_reminders,
            updated_at: row.updated_at,
          },
          { onConflict: 'user_id' }
        );

      if (!error) {
        return { preferences: prefs, rolePrefs: savedRolePrefs, storageMode: 'postgres' };
      }
    } catch {
      // Fall through gracefully to Private Storage fallback
    }
  }

  if (!rolePrefsPatch || Object.keys(rolePrefsPatch).length === 0) {
    savedRolePrefs = await writeToPrivateStorage(academyId, userId, prefs);
  }
  return { preferences: prefs, rolePrefs: savedRolePrefs, storageMode: 'storage' };
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const academyId = resolveSessionAcademyId(session);
    const userKey = session.userId || session.email.trim().toLowerCase();
    const { preferences, rolePrefs, storageMode } = await loadUserPreferences(userKey, academyId);

    return NextResponse.json(
      { preferences, rolePrefs, storageMode },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: unknown) {
    return safeErrorResponse(err, 'Failed to fetch notification preferences', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const academyId = resolveSessionAcademyId(session);
    const userKey = session.userId || session.email.trim().toLowerCase();
    const { preferences: current } = await loadUserPreferences(userKey, academyId);

    const payload = body as Record<string, unknown>;
    const nextPrefs: StudentNotificationPreferences = {
      sessionReminders:
        typeof payload.sessionReminders === 'boolean'
          ? payload.sessionReminders
          : typeof payload.daily_practice_reminders === 'boolean'
            ? payload.daily_practice_reminders
            : current.sessionReminders,
      homeworkAlerts:
        typeof payload.homeworkAlerts === 'boolean'
          ? payload.homeworkAlerts
          : typeof payload.homework_quiz_alerts === 'boolean'
            ? payload.homework_quiz_alerts
            : current.homeworkAlerts,
      batchAnnouncements:
        typeof payload.batchAnnouncements === 'boolean'
          ? payload.batchAnnouncements
          : typeof payload.live_class_reminders === 'boolean'
            ? payload.live_class_reminders
            : current.batchAnnouncements,
    };

    const rolePrefsPatch =
      payload.rolePrefs && typeof payload.rolePrefs === 'object'
        ? sanitizeRolePrefs(payload.rolePrefs)
        : undefined;

    const saved = await saveUserPreferences(userKey, academyId, nextPrefs, rolePrefsPatch);

    return NextResponse.json(
      {
        success: true,
        preferences: saved.preferences,
        rolePrefs: saved.rolePrefs,
        storageMode: saved.storageMode,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: unknown) {
    return safeErrorResponse(err, 'Failed to save notification preferences', 500);
  }
}
