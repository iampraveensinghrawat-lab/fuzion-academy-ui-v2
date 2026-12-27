/**
 * Dynamic Academy-based Student & Teacher ID Code generation and validation.
 *
 * Format:
 * - Students: `[PREFIX]-STU_[NUMBER]` (e.g. `WA-STU_101`, `FA-STU_107`, `ISP-STU_101`)
 * - Teachers: `[PREFIX]-TCH_[NUMBER]` (e.g. `WA-TCH_101`, `FA-TCH_101`, `ISP-TCH_101`)
 * - Legacy students (backwards-compatible): `FA-STU-[NUMBER]` (e.g. `FA-STU-101`)
 *
 * Sequential numbering starts at 101 independently per academyId for students and teachers.
 */

export const DEFAULT_ACADEMY_ID = '00000000-0000-4000-8000-000000000001';
export const DEFAULT_CODE_START_NUMBER = 101;

export const NEW_STUDENT_CODE_RE = /^[A-Z0-9]{2,12}-STU_\d{2,8}$/i;
export const LEGACY_STUDENT_CODE_RE = /^FA-STU-\d{2,8}$/i;
export const STUDENT_CODE_RE = /^(?:[A-Z0-9]{2,12}-STU_\d{2,8}|FA-STU-\d{2,8})$/i;
export const TEACHER_CODE_RE = /^[A-Z0-9]{2,12}-TCH_\d{2,8}$/i;

export type AcademyCodeRole = 'student' | 'teacher';

export interface AcademyCodeUserLike {
  id?: string;
  email?: string;
  role: string;
  academyId?: string | null;
  studentCode?: string | null;
  teacherCode?: string | null;
}

export interface AllocateAcademyUserCodeOptions {
  users: readonly AcademyCodeUserLike[];
  role: AcademyCodeRole;
  academyId?: string | null;
  academyName?: string | null;
  prefix?: string;
  preferredCode?: string | null;
  excludeUserIdOrEmail?: string;
  extraUsedCodes?: ReadonlySet<string>;
  startNumber?: number;
}

/**
 * Derive an uppercase academy prefix from an academy's display name:
 * - Multi-word names: first alphanumeric character of each word (e.g. "Wisdom Academy" -> "WA",
 *   "Fuzion Academy" -> "FA", "Ideal study point" -> "ISP"), capped at 12 chars.
 * - Single-word names: first two alphanumeric characters uppercase (e.g. "Apex" -> "AP").
 * - Fewer than 2 alphanumeric characters: pad with "A" (empty/non-alphanumeric fallback: "AC").
 */
export function getAcademyCodePrefix(academyName?: string | null): string {
  const raw = typeof academyName === 'string' ? academyName.trim() : '';
  if (!raw) return 'AC';

  const words = raw
    .split(/[^a-zA-Z0-9]+/)
    .map((word) => word.trim())
    .filter(Boolean);

  if (words.length === 0) return 'AC';

  if (words.length === 1) {
    const alnum = words[0].replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (alnum.length === 0) return 'AC';
    if (alnum.length === 1) return `${alnum}A`;
    return alnum.slice(0, 2);
  }

  const initials = words
    .map((word) => word[0])
    .join('')
    .toUpperCase()
    .slice(0, 12);

  if (initials.length === 0) return 'AC';
  if (initials.length === 1) return `${initials}A`;
  return initials;
}

function normalizePrefix(prefix?: string | null): string {
  const clean =
    typeof prefix === 'string'
      ? prefix
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 12)
      : '';
  if (clean.length === 0) return 'AC';
  if (clean.length === 1) return `${clean}A`;
  return clean;
}

/**
 * Format an academy user code:
 * - student: `[PREFIX]-STU_[NUMBER]` (e.g. `WA-STU_101`)
 * - teacher: `[PREFIX]-TCH_[NUMBER]` (e.g. `WA-TCH_101`)
 */
export function formatAcademyUserCode(
  prefix: string,
  role: AcademyCodeRole,
  num: number
): string {
  const safePrefix = normalizePrefix(prefix);
  const safeNum = Number.isFinite(num) ? Math.max(1, Math.floor(num)) : DEFAULT_CODE_START_NUMBER;
  const tag = role === 'teacher' ? 'TCH' : 'STU';
  return `${safePrefix}-${tag}_${safeNum}`;
}

export function isValidStudentCode(code?: string | null): boolean {
  if (typeof code !== 'string') return false;
  return STUDENT_CODE_RE.test(code.trim());
}

export function isValidTeacherCode(code?: string | null): boolean {
  if (typeof code !== 'string') return false;
  return TEACHER_CODE_RE.test(code.trim());
}

function normalizeAcademyId(academyId?: string | null): string {
  const clean = typeof academyId === 'string' ? academyId.trim() : '';
  return clean || DEFAULT_ACADEMY_ID;
}

function extractSequenceNumber(
  code: string,
  prefix: string,
  role: AcademyCodeRole
): number | null {
  const upper = code.trim().toUpperCase();
  const tag = role === 'teacher' ? 'TCH' : 'STU';
  const expectedPrefix = `${prefix}-${tag}_`;
  if (upper.startsWith(expectedPrefix)) {
    const rest = upper.slice(expectedPrefix.length);
    if (/^\d{2,8}$/.test(rest)) {
      const n = Number.parseInt(rest, 10);
      return Number.isFinite(n) && n < 90_000_000 ? n : null;
    }
  }

  // Account for legacy Fuzion Academy student codes (FA-STU-101 .. FA-STU-106)
  // so newly allocated FA-STU_xxx codes continue cleanly after existing sequence numbers.
  if (role === 'student' && prefix === 'FA') {
    const legacyMatch = /^FA-STU-(\d{2,8})$/.exec(upper);
    if (legacyMatch) {
      const n = Number.parseInt(legacyMatch[1], 10);
      return Number.isFinite(n) && n < 90_000_000 ? n : null;
    }
  }

  return null;
}

/**
 * Allocate the next sequential student or teacher code for a given academy.
 * - Counts existing codes strictly within the same `academyId` (ignoring other academies).
 * - Starts at 101 independently per academyId for 'student' and 'teacher'.
 * - Preserves `preferredCode` when valid for the role and unused in the same academy.
 */
export function allocateNextAcademyUserCode(options: AllocateAcademyUserCodeOptions): string {
  const {
    users,
    role,
    academyId,
    academyName,
    prefix: explicitPrefix,
    preferredCode,
    excludeUserIdOrEmail,
    extraUsedCodes,
    startNumber = DEFAULT_CODE_START_NUMBER,
  } = options;

  const targetAcademyId = normalizeAcademyId(academyId);
  const resolvedPrefix = explicitPrefix
    ? normalizePrefix(explicitPrefix)
    : getAcademyCodePrefix(academyName);
  const excludeLower = excludeUserIdOrEmail?.trim().toLowerCase();

  const used = new Set<string>();
  let maxSeq = startNumber - 1;

  if (extraUsedCodes) {
    for (const raw of extraUsedCodes) {
      const clean = raw.trim().toUpperCase();
      if (!clean) continue;
      used.add(clean);
      const seq = extractSequenceNumber(clean, resolvedPrefix, role);
      if (seq !== null && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  for (const u of users) {
    if (!u || u.role !== role) continue;
    if (normalizeAcademyId(u.academyId) !== targetAcademyId) continue;

    if (excludeLower) {
      const uId = u.id?.trim().toLowerCase();
      const uEmail = u.email?.trim().toLowerCase();
      if ((uId && uId === excludeLower) || (uEmail && uEmail === excludeLower)) {
        continue;
      }
    }

    const rawCode = role === 'teacher' ? u.teacherCode : u.studentCode;
    const cleanCode = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
    if (!cleanCode) continue;

    used.add(cleanCode);
    const seq = extractSequenceNumber(cleanCode, resolvedPrefix, role);
    if (seq !== null && seq > maxSeq) {
      maxSeq = seq;
    }
  }

  const cleanPreferred =
    typeof preferredCode === 'string' ? preferredCode.trim().toUpperCase() : '';
  const isPreferredValid =
    role === 'teacher'
      ? isValidTeacherCode(cleanPreferred)
      : isValidStudentCode(cleanPreferred);

  if (cleanPreferred && isPreferredValid && !used.has(cleanPreferred)) {
    return cleanPreferred;
  }

  let candidate = Math.max(startNumber, maxSeq + 1);
  let formatted = formatAcademyUserCode(resolvedPrefix, role, candidate);
  while (used.has(formatted)) {
    candidate += 1;
    formatted = formatAcademyUserCode(resolvedPrefix, role, candidate);
  }
  return formatted;
}
