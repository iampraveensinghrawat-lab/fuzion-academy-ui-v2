import { NextRequest, NextResponse } from 'next/server';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { getSessionFromRequest } from '@/lib/security/session';
import { getCloudRegistry, patchCloudUser, type SyncedUserRecord } from '@/lib/serverSyncRegistry';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { supabaseServer } from '@/lib/supabaseServer';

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
}

const BASE_XP = 200;
const XP_PER_LEVEL = 150;
const LEGACY_GAME_XP = 50;
const QUIZ_XP = 30;

function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor((Math.max(0, xp) - BASE_XP) / XP_PER_LEVEL) + 1);
}

function computeUpdatedStreak(
  prevDate: string | undefined,
  prevStreak: number,
  todayDate: string
): number {
  if (prevDate === todayDate) return Math.max(1, prevStreak);
  const yesterday = new Date(`${todayDate}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  if (prevDate === yesterday.toISOString().slice(0, 10)) return Math.max(1, prevStreak) + 1;
  return 1;
}

function getEarnedXp(record: StudentActivityRecord): number {
  if (typeof record.totalXpEarned === 'number') return record.totalXpEarned;
  return (record.gamesPlayedCount || 0) * LEGACY_GAME_XP + (record.quizzesSolvedCount || 0) * QUIZ_XP;
}

interface StudentProfileSnapshot {
  xp: number;
  level: number;
  streak: number;
}

/**
 * Ensures the student's stored XP/level/streak reflect everything earned in the activity log.
 * Persists to the cloud registry (student_profiles) and public.students when stale.
 */
async function reconcileStudentProfile(
  studentRecord: SyncedUserRecord | undefined,
  activity: StudentActivityRecord | null,
  fallback: { id?: string; email?: string },
  extraXp = 0
): Promise<StudentProfileSnapshot> {
  const storedXp = typeof studentRecord?.xp === 'number' ? studentRecord.xp : BASE_XP;
  const storedStreak = typeof studentRecord?.streak === 'number' ? studentRecord.streak : 0;
  const earned = activity ? getEarnedXp(activity) : 0;
  const targetXp = Math.max(storedXp + extraXp, BASE_XP + earned);
  const targetLevel = computeLevelFromXp(targetXp);
  const targetStreak = Math.max(storedStreak, activity?.streakDays || 0);

  const needsUpdate =
    targetXp !== storedXp ||
    targetLevel !== (studentRecord?.level ?? 1) ||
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

const STORAGE_PATH = 'system/fuzion-student-activity.json';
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

function normalizeTodayRecord(record: StudentActivityRecord): StudentActivityRecord {
  const todayDate = new Date().toISOString().slice(0, 10);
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
      if (!codeParam && !emailParam && !idParam) {
        const normalizedList = Object.values(activities).map(normalizeTodayRecord);
        return NextResponse.json(
          { activities, list: normalizedList },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }

      const matched = Object.values(activities).find((rec) => {
        if (codeParam && rec.studentCode?.trim().toUpperCase() === codeParam) return true;
        if (codeParam && rec.studentKey === codeParam) return true;
        if (emailParam && rec.studentEmail?.trim().toLowerCase() === emailParam) return true;
        if (emailParam && rec.studentKey === emailParam) return true;
        if (idParam && rec.studentId === idParam) return true;
        if (idParam && rec.studentKey === idParam) return true;
        return false;
      });

      return NextResponse.json(
        { activity: matched ? normalizeTodayRecord(matched) : null },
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

      const matched = Object.values(freshActivities).find((rec) => {
        if (ownCode && (rec.studentCode?.trim().toUpperCase() === ownCode || rec.studentKey === ownCode)) {
          return true;
        }
        if (ownEmail && (rec.studentEmail?.trim().toLowerCase() === ownEmail || rec.studentKey === ownEmail)) {
          return true;
        }
        if (ownId && (rec.studentId === ownId || rec.studentKey === ownId)) {
          return true;
        }
        return false;
      });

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
      const cloud = await getCloudRegistry();
      const parentAccount = cloud.users.find(
        (u) =>
          u.role === 'parent' &&
          (u.id === session.userId || u.email.toLowerCase() === session.email.toLowerCase())
      );
      const linkedCodes = new Set(
        (parentAccount?.linkedStudentCodes || []).map((c) => c.trim().toUpperCase()).filter(Boolean)
      );
      const linkedStudents = cloud.users.filter(
        (u) =>
          u.role === 'student' &&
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
      const todayDate = new Date().toISOString().slice(0, 10);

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

      const base: StudentActivityRecord = existing
        ? normalizeTodayRecord(existing)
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

      const baseEarned = getEarnedXp(base);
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
        const rawDelta = Number(body.deltaSeconds) || 30;
        const delta = Math.max(1, Math.min(120, Math.round(rawDelta)));
        next.totalTimeSeconds += delta;
        next.todayTimeSeconds += delta;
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
