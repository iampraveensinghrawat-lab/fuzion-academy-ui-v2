import { NextRequest, NextResponse } from 'next/server';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { getSessionFromRequest } from '@/lib/security/session';
import { getCloudRegistry, patchCloudUser, type SyncedUserRecord } from '@/lib/serverSyncRegistry';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { supabaseServer } from '@/lib/supabaseServer';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

export interface QuizAttemptRecord {
  id: string;
  quizId: string;
  quizTitle: string;
  score: number;
  total: number;
  percentage: number;
  completedAt: string;
  completedAtIso?: string;
}

export interface GamePlayedRecord {
  gameId: string;
  gameTitle: string;
  xpEarned: number;
  playedAt: string;
  sessionId?: string;
  claimed?: boolean;
  playedAtIso?: string;
}

export interface StudentActivityRecord {
  studentKey: string;
  studentId?: string;
  studentCode?: string;
  studentEmail?: string;
  studentName?: string;
  totalTimeSeconds: number;
  todayTimeSeconds: number;
  todayDate: string;
  gamesPlayedCount: number;
  recentGames: GamePlayedRecord[];
  quizzesSolvedCount: number;
  avgQuizScorePct: number;
  quizAttempts: QuizAttemptRecord[];
  lastActiveAt: string;
  totalXpEarned?: number;
  lastPracticeDate?: string;
  streakDays?: number;
  lastHeartbeatAtMs?: number;
}

import crypto from 'node:crypto';
import {
  BASE_XP,
  QUIZ_XP,
  STUDENT_ACTIVITY_DIR,
  STUDENT_ACTIVITY_STORAGE_PATH,
  computeEarnedXp,
  computeLevelFromXp,
  computeUpdatedStreak,
  findMatchingActivity,
  getAcademyTodayDate,
} from '@/lib/xpEngine';
import { PRIVATE_STATE_BUCKET } from '@/lib/security/privateStorage';
import { isSupabaseServerConfigured } from '@/lib/supabaseServer';

interface StudentProfileSnapshot {
  xp: number;
  level: number;
  streak: number;
}

/**
 * Ensures the student's stored XP/level/streak match real earned activity from games & quizzes.
 * Removes legacy hardcoded 200 XP inflation and backfills students stuck at 0 XP.
 */
async function reconcileStudentProfile(
  studentRecord: SyncedUserRecord | undefined,
  activity: StudentActivityRecord | null,
  fallback: { id?: string; email?: string }
): Promise<StudentProfileSnapshot> {
  const storedXp = typeof studentRecord?.xp === 'number' ? studentRecord.xp : BASE_XP;
  const storedLevel = typeof studentRecord?.level === 'number' ? studentRecord.level : 1;
  const storedStreak = typeof studentRecord?.streak === 'number' ? studentRecord.streak : 0;

  const targetXp = computeEarnedXp(activity);
  const targetLevel = computeLevelFromXp(targetXp);
  const targetStreak = activity?.streakDays ?? (targetXp > 0 ? Math.max(1, storedStreak) : 0);

  const needsUpdate =
    targetXp !== storedXp ||
    targetLevel !== storedLevel ||
    targetStreak !== storedStreak;

  const id = studentRecord?.id || fallback.id;
  const email = (studentRecord?.email || fallback.email || '').trim().toLowerCase();

  if (needsUpdate && (id || email)) {
    try {
      await patchCloudUser(
        { id, email: email || undefined },
        { xp: targetXp, level: targetLevel, streak: targetStreak }
      );
      if (email) {
        await supabaseServer.from('students').update({ xp: targetXp }).eq('email', email);
      }
    } catch (err) {
      console.error('[student-activity] XP profile sync failed:', err);
    }
  }

  return { xp: targetXp, level: targetLevel, streak: targetStreak };
}

const STORAGE_PATH = STUDENT_ACTIVITY_STORAGE_PATH;
const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf']);
const CACHE_TTL_MS = 10_000;

const globalForActivity = globalThis as unknown as {
  __fuzionStudentActivity?: Record<string, StudentActivityRecord>;
  __fuzionStudentActivityAt?: number;
  __fuzionStudentActivityLock?: Promise<void>;
};

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForActivity.__fuzionStudentActivityLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForActivity.__fuzionStudentActivityLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function readActivities(
  force = false,
  failOnError = false
): Promise<Record<string, StudentActivityRecord>> {
  if (
    !force &&
    globalForActivity.__fuzionStudentActivity &&
    Date.now() - (globalForActivity.__fuzionStudentActivityAt ?? 0) < CACHE_TTL_MS
  ) {
    return globalForActivity.__fuzionStudentActivity;
  }

  const res = await readPrivateJson<{ activities?: Record<string, StudentActivityRecord> }>(
    STORAGE_PATH
  );
  if (res.ok && res.data?.activities && typeof res.data.activities === 'object') {
    const safeMap = Object.create(null) as Record<string, StudentActivityRecord>;
    for (const [k, v] of Object.entries(res.data.activities)) {
      if (!RESERVED_KEYS.has(k) && v && typeof v === 'object') {
        safeMap[k] = v;
      }
    }
    globalForActivity.__fuzionStudentActivity = safeMap;
    globalForActivity.__fuzionStudentActivityAt = Date.now();
    return safeMap;
  }
  if (!res.ok && res.notFound) {
    const emptyMap = Object.create(null) as Record<string, StudentActivityRecord>;
    globalForActivity.__fuzionStudentActivity = emptyMap;
    globalForActivity.__fuzionStudentActivityAt = Date.now();
    return emptyMap;
  }
  if (!res.ok && failOnError) {
    throw new Error(res.error || 'Failed to read student activity registry');
  }

  if (globalForActivity.__fuzionStudentActivity) {
    return globalForActivity.__fuzionStudentActivity;
  }
  const emptyMap = Object.create(null) as Record<string, StudentActivityRecord>;
  globalForActivity.__fuzionStudentActivity = emptyMap;
  return emptyMap;
}

async function writeActivities(map: Record<string, StudentActivityRecord>): Promise<boolean> {
  const res = await writePrivateJson(STORAGE_PATH, { activities: map });
  if (res.ok) {
    globalForActivity.__fuzionStudentActivity = map;
    globalForActivity.__fuzionStudentActivityAt = Date.now();
    return true;
  }
  return false;
}

function resolveStudentKey(opts: {
  studentCode?: string;
  studentEmail?: string;
  studentId?: string;
}): string {
  const code = (opts.studentCode || '').trim().toUpperCase();
  if (code) return code;
  const email = (opts.studentEmail || '').trim().toLowerCase();
  if (email) return email;
  return (opts.studentId || '').trim();
}

function getPerStudentPath(key: string): string {
  const safe = key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .slice(0, 48);
  const hash = crypto.createHash('sha1').update(key.trim().toLowerCase()).digest('hex').slice(0, 10);
  return `${STUDENT_ACTIVITY_DIR}/${safe || 'student'}-${hash}.json`;
}

async function readPerStudentRecord(key: string): Promise<StudentActivityRecord | null> {
  const res = await readPrivateJson<StudentActivityRecord>(getPerStudentPath(key));
  if (res.ok && res.data && typeof res.data === 'object') {
    return res.data;
  }
  return null;
}

async function writePerStudentRecord(key: string, record: StudentActivityRecord): Promise<boolean> {
  const res = await writePrivateJson(getPerStudentPath(key), record);
  return res.ok;
}

function mergeActivityRecord(
  summary: StudentActivityRecord | undefined,
  perStudent: StudentActivityRecord | null
): StudentActivityRecord | null {
  if (!summary && !perStudent) return null;
  if (!summary) return perStudent;
  if (!perStudent) return summary;

  const sTime = Number(summary.totalTimeSeconds) || 0;
  const pTime = Number(perStudent.totalTimeSeconds) || 0;
  const sGames = Number(summary.gamesPlayedCount) || 0;
  const pGames = Number(perStudent.gamesPlayedCount) || 0;
  const sQuizzes = Number(summary.quizzesSolvedCount) || 0;
  const pQuizzes = Number(perStudent.quizzesSolvedCount) || 0;

  const summaryLast = Date.parse(summary.lastActiveAt || '') || 0;
  const perLast = Date.parse(perStudent.lastActiveAt || '') || 0;
  const base = perLast >= summaryLast ? perStudent : summary;

  const todayDate = getAcademyTodayDate();
  const sToday = summary.todayDate === todayDate ? Number(summary.todayTimeSeconds) || 0 : 0;
  const pToday = perStudent.todayDate === todayDate ? Number(perStudent.todayTimeSeconds) || 0 : 0;

  return {
    ...base,
    totalTimeSeconds: Math.max(sTime, pTime),
    todayTimeSeconds: Math.max(sToday, pToday),
    todayDate,
    gamesPlayedCount: Math.max(sGames, pGames),
    quizzesSolvedCount: Math.max(sQuizzes, pQuizzes),
    totalXpEarned: Math.max(computeEarnedXp(summary), computeEarnedXp(perStudent)),
    lastHeartbeatAtMs: Math.max(summary.lastHeartbeatAtMs || 0, perStudent.lastHeartbeatAtMs || 0) || undefined,
  };
}

async function overlayPerStudentRecords(
  baseMap: Record<string, StudentActivityRecord>
): Promise<Record<string, StudentActivityRecord>> {
  if (!isSupabaseServerConfigured) return baseMap;
  try {
    const { data: files, error } = await supabaseServer.storage
      .from(PRIVATE_STATE_BUCKET)
      .list(STUDENT_ACTIVITY_DIR, { limit: 200 });
    if (error || !Array.isArray(files) || files.length === 0) return baseMap;

    const jsonFiles = files.filter((f) => f.name && f.name.endsWith('.json'));
    const reads = await Promise.all(
      jsonFiles.map((f) =>
        readPrivateJson<StudentActivityRecord>(`${STUDENT_ACTIVITY_DIR}/${f.name}`)
      )
    );
    const merged: Record<string, StudentActivityRecord> = Object.assign(Object.create(null), baseMap);
    for (const r of reads) {
      if (!r.ok || !r.data || !r.data.studentKey || RESERVED_KEYS.has(r.data.studentKey)) continue;
      const k = r.data.studentKey;
      const combined = mergeActivityRecord(merged[k], r.data);
      if (combined) merged[k] = combined;
    }
    return merged;
  } catch {
    return baseMap;
  }
}

function normalizeTodayRecord(record: StudentActivityRecord): StudentActivityRecord {
  const todayDate = getAcademyTodayDate();
  if (record.todayDate !== todayDate) {
    return {
      ...record,
      todayDate,
      todayTimeSeconds: 0,
    };
  }
  return record;
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const activities = await readActivities();

    const codeParam = (req.nextUrl.searchParams.get('studentCode') || '').trim().toUpperCase();
    const emailParam = (req.nextUrl.searchParams.get('email') || '').trim().toLowerCase();
    const idParam = (req.nextUrl.searchParams.get('studentId') || '').trim();

    if (session.role === 'admin' || session.role === 'teacher') {
      const sessionAcademyId = resolveSessionAcademyId(session);
      const [cloud, freshActivities] = await Promise.all([
        getCloudRegistry(),
        overlayPerStudentRecords(await readActivities(true)),
      ]);

      const allowedIds = new Set<string>();
      const allowedEmails = new Set<string>();
      const allowedCodes = new Set<string>();
      for (const u of cloud.users) {
        if (u.role !== 'student' || !isSameAcademy(u.academyId, sessionAcademyId)) continue;
        if (u.id) allowedIds.add(u.id.trim().toLowerCase());
        if (u.email) allowedEmails.add(u.email.trim().toLowerCase());
        if (u.studentCode) allowedCodes.add(u.studentCode.trim().toUpperCase());
      }

      const belongsToAcademy = (rec: StudentActivityRecord): boolean => {
        if (rec.studentId && allowedIds.has(rec.studentId.trim().toLowerCase())) return true;
        if (rec.studentEmail && allowedEmails.has(rec.studentEmail.trim().toLowerCase())) return true;
        if (rec.studentCode && allowedCodes.has(rec.studentCode.trim().toUpperCase())) return true;
        if (rec.studentKey) {
          const keyLower = rec.studentKey.trim().toLowerCase();
          const keyUpper = rec.studentKey.trim().toUpperCase();
          if (allowedIds.has(keyLower) || allowedEmails.has(keyLower) || allowedCodes.has(keyUpper)) {
            return true;
          }
        }
        return false;
      };

      if (!codeParam && !emailParam && !idParam) {
        const scopedActivities: Record<string, StudentActivityRecord> = Object.create(null);
        for (const [key, rec] of Object.entries(freshActivities)) {
          if (belongsToAcademy(rec)) {
            scopedActivities[key] = rec;
          }
        }
        const normalizedList = Object.values(scopedActivities).map((rec) => {
          const norm = normalizeTodayRecord(rec);
          return {
            ...norm,
            totalXpEarned: computeEarnedXp(norm),
          };
        });
        return NextResponse.json(
          { activities: scopedActivities, list: normalizedList },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }

      const matched = findMatchingActivity(freshActivities, {
        studentCode: codeParam || undefined,
        email: emailParam || undefined,
        id: idParam || undefined,
      });
      const scopedMatch = matched && belongsToAcademy(matched) ? matched : null;

      return NextResponse.json(
        {
          activity: scopedMatch
            ? { ...normalizeTodayRecord(scopedMatch), totalXpEarned: computeEarnedXp(scopedMatch) }
            : null,
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (session.role === 'student') {
      const [cloud, freshActivities] = await Promise.all([
        getCloudRegistry(true),
        readActivities(true),
      ]);
      const studentRecord = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          (u.id === session.userId || u.email.toLowerCase() === session.email.toLowerCase())
      );
      const ownCode = studentRecord?.studentCode?.trim().toUpperCase() || '';
      const ownEmail = session.email.trim().toLowerCase();
      const ownId = studentRecord?.id || session.userId;

      const summaryMatched = findMatchingActivity(freshActivities, {
        studentCode: ownCode || undefined,
        email: ownEmail || undefined,
        id: ownId || undefined,
      });

      const resolvedKey = resolveStudentKey({
        studentCode: ownCode || undefined,
        studentEmail: ownEmail || undefined,
        studentId: ownId || undefined,
      });
      const perStudentRec =
        (summaryMatched?.studentKey ? await readPerStudentRecord(summaryMatched.studentKey) : null) ||
        (resolvedKey && resolvedKey !== summaryMatched?.studentKey
          ? await readPerStudentRecord(resolvedKey)
          : null);
      const matched = mergeActivityRecord(summaryMatched ?? undefined, perStudentRec);

      const profile = await reconcileStudentProfile(studentRecord, matched ?? null, {
        id: ownId,
        email: ownEmail,
      });

      return NextResponse.json(
        { activity: matched ? normalizeTodayRecord(matched) : null, profile },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (session.role === 'parent') {
      const sessionAcademyId = resolveSessionAcademyId(session);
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
          { activity: null },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }

      let targetStudent = linkedStudents[0];
      if (codeParam || emailParam || idParam) {
        const found = linkedStudents.find(
          (s) =>
            (codeParam && s.studentCode?.trim().toUpperCase() === codeParam) ||
            (emailParam && s.email?.trim().toLowerCase() === emailParam) ||
            (idParam && s.id === idParam)
        );
        if (!found) {
          return NextResponse.json(
            { error: 'Forbidden: student is not linked to this parent account' },
            { status: 403 }
          );
        }
        targetStudent = found;
      }

      const targetCode = targetStudent.studentCode?.trim().toUpperCase() || '';
      const targetEmail = targetStudent.email?.trim().toLowerCase() || '';
      const targetId = targetStudent.id;

      const matched = Object.values(activities).find((rec) => {
        if (targetCode && (rec.studentCode?.trim().toUpperCase() === targetCode || rec.studentKey === targetCode)) {
          return true;
        }
        if (targetEmail && (rec.studentEmail?.trim().toLowerCase() === targetEmail || rec.studentKey === targetEmail)) {
          return true;
        }
        if (targetId && (rec.studentId === targetId || rec.studentKey === targetId)) {
          return true;
        }
        return false;
      });

      return NextResponse.json(
        { activity: matched ? normalizeTodayRecord(matched) : null },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch student activity', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role === 'parent') {
      return NextResponse.json(
        { error: 'Forbidden: parent accounts cannot submit student activity' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    const type = body.type as 'heartbeat' | 'game_played' | 'quiz_completed' | undefined;
    const isStaff = session.role === 'admin' || session.role === 'teacher';

    let studentCode: string | undefined;
    let studentEmail: string | undefined;
    let studentId: string | undefined;
    let studentName: string | undefined;
    let studentRecord: SyncedUserRecord | undefined;

    if (!isStaff) {
      // Strictly resolve owning student identity from verified session + server registry
      const cloud = await getCloudRegistry(true);
      studentRecord = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          (u.id === session.userId || u.email.toLowerCase() === session.email.toLowerCase())
      );
      studentId = studentRecord?.id || session.userId;
      studentEmail = (studentRecord?.email || session.email).trim().toLowerCase();
      studentCode = studentRecord?.studentCode?.trim().toUpperCase() || undefined;
      studentName = studentRecord?.name?.trim().slice(0, 120) || undefined;
    } else {
      const sessionAcademyId = resolveSessionAcademyId(session);
      studentCode =
        typeof body.studentCode === 'string' && body.studentCode.trim()
          ? body.studentCode.trim().toUpperCase().slice(0, 40)
          : undefined;
      studentEmail =
        typeof body.studentEmail === 'string' && body.studentEmail.trim()
          ? body.studentEmail.trim().toLowerCase().slice(0, 180)
          : undefined;
      studentId =
        typeof body.studentId === 'string' && body.studentId.trim()
          ? body.studentId.trim().slice(0, 120)
          : undefined;
      studentName =
        typeof body.studentName === 'string' && body.studentName.trim()
          ? body.studentName.trim().slice(0, 120)
          : undefined;

      const cloud = await getCloudRegistry();
      const targetMatch = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          ((studentId && u.id === studentId) ||
            (studentEmail && u.email.toLowerCase() === studentEmail) ||
            (studentCode && u.studentCode?.trim().toUpperCase() === studentCode))
      );
      if (targetMatch && !isSameAcademy(targetMatch.academyId, sessionAcademyId)) {
        return NextResponse.json(
          { error: 'Forbidden: cross-academy access denied' },
          { status: 403 }
        );
      }
    }

    const key = resolveStudentKey({ studentCode, studentEmail, studentId });
    if (!key || RESERVED_KEYS.has(key) || key.length > 180) {
      return NextResponse.json({ error: 'Valid student identifier is required.' }, { status: 400 });
    }

    if (type !== 'heartbeat' && type !== 'game_played' && type !== 'quiz_completed') {
      return NextResponse.json({ error: 'Unsupported activity type.' }, { status: 400 });
    }

    let deltaXp = 0;
    const updatedRecord = await withLock(async () => {
      const map = await readActivities(true, true);
      const todayDate = getAcademyTodayDate();
      const nowMs = Date.now();

      // Find an existing record by key or cross-identifier match
      let targetKey = key;
      let existing = Object.prototype.hasOwnProperty.call(map, targetKey)
        ? map[targetKey]
        : undefined;
      if (!existing) {
        const matchEntry = Object.entries(map).find(([, rec]) => {
          if (studentCode && rec.studentCode?.toUpperCase() === studentCode) return true;
          if (studentEmail && rec.studentEmail?.toLowerCase() === studentEmail) return true;
          if (studentId && rec.studentId === studentId) return true;
          return false;
        });
        if (matchEntry && !RESERVED_KEYS.has(matchEntry[0])) {
          targetKey = matchEntry[0];
          existing = matchEntry[1];
        }
      }

      if (RESERVED_KEYS.has(targetKey)) {
        throw new Error('Invalid activity key');
      }

      // Merge authoritative per-student file so concurrent serverless writes never lose time
      const perStudent = await readPerStudentRecord(targetKey);
      const mergedExisting = mergeActivityRecord(existing, perStudent);

      const base: StudentActivityRecord = mergedExisting
        ? normalizeTodayRecord(mergedExisting)
        : {
            studentKey: targetKey,
            studentId,
            studentCode,
            studentEmail,
            studentName,
            totalTimeSeconds: 0,
            todayTimeSeconds: 0,
            todayDate,
            gamesPlayedCount: 0,
            recentGames: [],
            quizzesSolvedCount: 0,
            avgQuizScorePct: 0,
            quizAttempts: [],
            lastActiveAt: new Date().toISOString(),
          };

      const baseEarned = computeEarnedXp(base);
      const next: StudentActivityRecord = {
        ...base,
        studentId: studentId || base.studentId,
        studentCode: studentCode || base.studentCode,
        studentEmail: studentEmail || base.studentEmail,
        studentName: studentName || base.studentName,
        totalXpEarned: baseEarned,
        lastActiveAt: new Date().toISOString(),
      };
      const nowIso = new Date().toISOString();
      const playedAtLabel = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });

      if (type === 'heartbeat') {
        const rawDelta = Number(body.deltaSeconds) || 0;
        let delta = Math.max(0, Math.min(120, Math.round(rawDelta)));

        // Deduplicate multi-tab/overlapping heartbeats using wall-clock elapsed time
        if (typeof base.lastHeartbeatAtMs === 'number' && base.lastHeartbeatAtMs > 0) {
          const elapsedSec = Math.floor((nowMs - base.lastHeartbeatAtMs) / 1000);
          if (elapsedSec <= 0) {
            delta = 0;
          } else if (elapsedSec < delta) {
            delta = elapsedSec;
          }
        }

        if (delta > 0) {
          next.totalTimeSeconds += delta;
          next.todayTimeSeconds += delta;
          next.lastHeartbeatAtMs = nowMs;
        }
      } else if (type === 'game_played') {
        const gameId = typeof body.gameId === 'string' ? body.gameId.trim().slice(0, 80) : 'game';
        const gameTitle =
          typeof body.gameTitle === 'string' && body.gameTitle.trim()
            ? body.gameTitle.trim().slice(0, 120)
            : 'Interactive Game';
        const xpEarned = Math.min(1000, Math.max(0, Math.round(Number(body.xpEarned) || 0)));
        const claimed = body.claimed === true && xpEarned > 0;
        const sessionId =
          typeof body.sessionId === 'string' && body.sessionId.trim()
            ? body.sessionId.trim().slice(0, 120)
            : undefined;
        const recent = [...(next.recentGames || [])];
        const existingIdx = sessionId ? recent.findIndex((g) => g.sessionId === sessionId) : -1;

        if (existingIdx >= 0) {
          const prev = recent[existingIdx];
          if (claimed && !prev.claimed) {
            recent[existingIdx] = {
              ...prev,
              xpEarned,
              claimed: true,
              playedAt: playedAtLabel,
              playedAtIso: nowIso,
            };
            deltaXp = xpEarned;
          }
          next.recentGames = recent;
        } else {
          next.gamesPlayedCount += 1;
          next.recentGames = [
            {
              gameId,
              gameTitle,
              xpEarned: claimed ? xpEarned : 0,
              claimed,
              sessionId,
              playedAt: playedAtLabel,
              playedAtIso: nowIso,
            },
            ...recent,
          ].slice(0, 20);
          deltaXp = claimed ? xpEarned : 0;
        }
      } else if (type === 'quiz_completed') {
        const quizId = typeof body.quizId === 'string' ? body.quizId.trim().slice(0, 80) : 'quiz';
        const quizTitle =
          typeof body.quizTitle === 'string' && body.quizTitle.trim()
            ? body.quizTitle.trim().slice(0, 140)
            : 'Quiz';
        const total = Math.min(500, Math.max(1, Math.round(Number(body.total) || 15)));
        const score = Math.max(0, Math.min(total, Math.round(Number(body.score) || 0)));
        const percentage = Math.round((score / total) * 100);

        const attempt: QuizAttemptRecord = {
          id: `qa-${Date.now()}`,
          quizId,
          quizTitle,
          score,
          total,
          percentage,
          completedAt: new Date().toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
          }),
          completedAtIso: nowIso,
        };
        deltaXp = QUIZ_XP;

        const attempts = [attempt, ...(next.quizAttempts || [])].slice(0, 25);
        next.quizAttempts = attempts;
        next.quizzesSolvedCount += 1;
        next.avgQuizScorePct = Math.round(
          attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length
        );
      }

      if (deltaXp > 0) {
        next.totalXpEarned = baseEarned + deltaXp;
        next.streakDays = computeUpdatedStreak(
          base.lastPracticeDate,
          base.streakDays || 0,
          todayDate
        );
        next.lastPracticeDate = todayDate;
      }

      // Persist atomic per-student file first (zero cross-student race condition on serverless)
      await writePerStudentRecord(targetKey, next);

      // Keep shared summary snapshot in sync (re-read merge to minimize overwrite risk)
      map[targetKey] = next;
      await writeActivities(map);
      return next;
    });

    let profile: StudentProfileSnapshot | null = null;
    if (!isStaff) {
      profile = await reconcileStudentProfile(studentRecord, updatedRecord, {
        id: studentId,
        email: studentEmail,
      });
    }

    return NextResponse.json({ success: true, activity: updatedRecord, profile });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to record student activity', 500);
  }
}
