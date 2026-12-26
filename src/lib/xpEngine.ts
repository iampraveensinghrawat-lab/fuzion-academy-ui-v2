import { readPrivateJson } from '@/lib/security/privateStorage';

export const STUDENT_ACTIVITY_STORAGE_PATH = 'system/fuzion-student-activity.json';
export const STUDENT_ACTIVITY_DIR = 'system/student-activity';

export function getAcademyTodayDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export const BASE_XP = 0;
export const XP_PER_LEVEL = 150;
export const LEGACY_GAME_XP = 50;
export const QUIZ_XP = 30;

export interface XpActivityEntry {
  studentKey?: string;
  studentId?: string;
  studentCode?: string;
  studentEmail?: string;
  gamesPlayedCount?: number;
  quizzesSolvedCount?: number;
  totalXpEarned?: number;
  streakDays?: number;
  lastPracticeDate?: string;
}

export function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.max(0, xp) / XP_PER_LEVEL) + 1);
}

export function computeEarnedXp(activity: XpActivityEntry | null | undefined): number {
  if (!activity) return 0;
  if (typeof activity.totalXpEarned === 'number' && Number.isFinite(activity.totalXpEarned) && activity.totalXpEarned >= 0) {
    return Math.round(activity.totalXpEarned);
  }
  const games = Math.max(0, Math.round(Number(activity.gamesPlayedCount) || 0));
  const quizzes = Math.max(0, Math.round(Number(activity.quizzesSolvedCount) || 0));
  return games * LEGACY_GAME_XP + quizzes * QUIZ_XP;
}

export function findMatchingActivity<T extends XpActivityEntry>(
  activities: Record<string, T> | T[],
  student: { id?: string; email?: string; studentCode?: string }
): T | null {
  const list = Array.isArray(activities) ? activities : Object.values(activities);
  const code = (student.studentCode || '').trim().toUpperCase();
  const email = (student.email || '').trim().toLowerCase();
  const id = (student.id || '').trim();

  for (const rec of list) {
    if (!rec || typeof rec !== 'object') continue;
    if (code && (rec.studentCode?.trim().toUpperCase() === code || rec.studentKey?.trim().toUpperCase() === code)) {
      return rec;
    }
    if (email && (rec.studentEmail?.trim().toLowerCase() === email || rec.studentKey?.trim().toLowerCase() === email)) {
      return rec;
    }
    if (id && (rec.studentId?.trim() === id || rec.studentKey?.trim() === id)) {
      return rec;
    }
  }
  return null;
}

export function computeUpdatedStreak(
  prevDate: string | undefined,
  prevStreak: number,
  todayDate: string = getAcademyTodayDate()
): number {
  if (prevDate === todayDate) return Math.max(1, prevStreak);
  const yesterday = new Date(`${todayDate}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  if (prevDate === yesterday.toISOString().slice(0, 10)) return Math.max(1, prevStreak) + 1;
  return 1;
}

export async function readActivityMapFresh(): Promise<Record<string, XpActivityEntry>> {
  try {
    const res = await readPrivateJson<{ activities?: Record<string, XpActivityEntry> }>(
      STUDENT_ACTIVITY_STORAGE_PATH
    );
    if (res.ok && res.data?.activities && typeof res.data.activities === 'object') {
      return res.data.activities;
    }
  } catch {
    // Non-fatal: callers gracefully fall back to 0 XP if storage is temporarily unreachable
  }
  return {};
}
