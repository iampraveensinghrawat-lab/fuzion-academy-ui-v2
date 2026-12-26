import { getAcademyById, listAcademies } from '@/lib/academiesStore';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { DEFAULT_ACADEMY_ID, isSameAcademy, resolveEffectiveAcademyId } from '@/lib/tenantContext';

export interface AcademyQuotaUsage {
  academyId: string;
  academyName: string;
  plan: string;
  studentsCurrent: number;
  studentsLimit: number;
  teachersCurrent: number;
  teachersLimit: number;
  studentsPct: number;
  teachersPct: number;
  studentsAtWarning: boolean;
  studentsAtLimit: boolean;
  teachersAtWarning: boolean;
  teachersAtLimit: boolean;
  subscriptionEndsAt: string | null;
  gracePeriodDays: number;
}

export type QuotaCheckResult =
  | { allowed: true; current: number; limit: number }
  | { allowed: false; code: 'QUOTA_EXCEEDED'; current: number; limit: number; error: string };

function isCountedAccount(status?: string): boolean {
  const s = (status || '').trim().toLowerCase();
  return s !== 'disabled' && s !== 'rejected';
}

export async function getAllAcademiesUsageMap(): Promise<
  Record<string, { students: number; teachers: number }>
> {
  const registry = await getCloudRegistry(true);
  const map: Record<string, { students: number; teachers: number }> = {};

  for (const user of registry.users) {
    if (!isCountedAccount(user.status)) continue;
    const aid = resolveEffectiveAcademyId(user.academyId);
    if (!map[aid]) {
      map[aid] = { students: 0, teachers: 0 };
    }
    if (user.role === 'student') {
      map[aid].students += 1;
    } else if (user.role === 'teacher') {
      map[aid].teachers += 1;
    }
  }

  return map;
}

export async function getAcademyUsage(rawAcademyId?: string | null): Promise<AcademyQuotaUsage> {
  const academyId = resolveEffectiveAcademyId(rawAcademyId);
  const [{ academies }, registry] = await Promise.all([
    listAcademies({ includeDeleted: true }),
    getCloudRegistry(true),
  ]);

  const academy =
    academies.find((a) => a.id === academyId) ||
    academies.find((a) => a.id === DEFAULT_ACADEMY_ID) ||
    null;

  let studentsCurrent = 0;
  let teachersCurrent = 0;

  for (const user of registry.users) {
    if (!isCountedAccount(user.status)) continue;
    if (!isSameAcademy(user.academyId, academyId)) continue;
    if (user.role === 'student') studentsCurrent += 1;
    else if (user.role === 'teacher') teachersCurrent += 1;
  }

  const studentsLimit = academy?.studentLimit ?? 200;
  const teachersLimit = academy?.teacherLimit ?? 10;
  const studentsPct = Math.min(100, Math.round((studentsCurrent / Math.max(1, studentsLimit)) * 100));
  const teachersPct = Math.min(100, Math.round((teachersCurrent / Math.max(1, teachersLimit)) * 100));

  return {
    academyId,
    academyName: academy?.name || 'Academy',
    plan: academy?.plan || 'pro',
    studentsCurrent,
    studentsLimit,
    teachersCurrent,
    teachersLimit,
    studentsPct,
    teachersPct,
    studentsAtWarning: studentsPct >= 80 && studentsCurrent < studentsLimit,
    studentsAtLimit: studentsCurrent >= studentsLimit,
    teachersAtWarning: teachersPct >= 80 && teachersCurrent < teachersLimit,
    teachersAtLimit: teachersCurrent >= teachersLimit,
    subscriptionEndsAt: academy?.subscriptionEndsAt ?? null,
    gracePeriodDays: academy?.gracePeriodDays ?? 5,
  };
}

export async function checkStudentQuota(rawAcademyId?: string | null): Promise<QuotaCheckResult> {
  const academyId = resolveEffectiveAcademyId(rawAcademyId);
  const academy = await getAcademyById(academyId);
  const limit = academy?.studentLimit ?? 200;
  const registry = await getCloudRegistry(true);
  const current = registry.users.filter(
    (u) =>
      u.role === 'student' &&
      isCountedAccount(u.status) &&
      isSameAcademy(u.academyId, academyId)
  ).length;

  if (current >= limit) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      current,
      limit,
      error: `Student quota reached (${current}/${limit}). Please upgrade your plan to add more students.`,
    };
  }
  return { allowed: true, current, limit };
}

export async function checkTeacherQuota(rawAcademyId?: string | null): Promise<QuotaCheckResult> {
  const academyId = resolveEffectiveAcademyId(rawAcademyId);
  const academy = await getAcademyById(academyId);
  const limit = academy?.teacherLimit ?? 10;
  const registry = await getCloudRegistry(true);
  const current = registry.users.filter(
    (u) =>
      u.role === 'teacher' &&
      isCountedAccount(u.status) &&
      isSameAcademy(u.academyId, academyId)
  ).length;

  if (current >= limit) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      current,
      limit,
      error: `Teacher quota reached (${current}/${limit}). Please upgrade your plan to add more teachers.`,
    };
  }
  return { allowed: true, current, limit };
}
