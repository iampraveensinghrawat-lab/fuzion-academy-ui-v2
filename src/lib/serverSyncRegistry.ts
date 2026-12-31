import crypto from 'node:crypto';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { revokeUserSessions, setUserSessionVersion } from '@/lib/security/session';
import { listAcademies } from '@/lib/academiesStore';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';
import {
  DEFAULT_ACADEMY_ID,
  allocateNextAcademyUserCode,
  isValidStudentCode,
  isValidTeacherCode,
} from '@/lib/academyUserIds';

/**
 * Shared server-side registry for cross-route synchronization
 * between /api/auth/*, /api/students, and /api/users.
 *
 * Primary store: Supabase Postgres (`public.user_accounts` + `student_profiles`,
 * `teacher_profiles`, `parent_profiles`).
 * Secondary store: Supabase Storage (`study-materials` -> `system/fuzion-users-sync.json`)
 * for extended LMS fields (`feeStatus`, `feeHistory`, `testMarks`, `remarks`,
 * `linkedStudentCodes`, `deletedKeys`) and fallback cache.
 */

export interface FeePaymentRecord {
  id: string;
  title: string;
  amount: string;
  date: string;
  method?: string;
  status: 'Paid' | 'Unpaid';
}

export interface SyncedUserRecord {
  id: string;
  name: string;
  email: string;
  mobile?: string;
  phone?: string;
  role: 'student' | 'teacher' | 'parent' | 'admin';
  status: string;
  avatar?: string;
  studentCode?: string;
  teacherCode?: string;
  batch?: string;
  cefrLevel?: string;
  course?: string;
  xp?: number;
  level?: number;
  streak?: number;
  attendanceRate?: number;
  attendance?: number;
  testMarks?: string;
  remarks?: string;
  feeStatus?: 'Paid' | 'Unpaid' | 'Partial';
  feeHistory?: FeePaymentRecord[];
  qualification?: string;
  experienceYears?: string;
  specialisation?: string;
  invitationCodeUsed?: string;
  relationship?: string;
  linkedStudentCodes?: string[];
  courseDurationMonths?: 3 | 6 | 12;
  enrolledAt?: string;
  certificateReleased?: boolean;
  certificateReleasedBy?: string;
  certificateReleasedAt?: string;
  passwordHash?: string;
  sessionVersion?: number;
  academyId?: string;
  academySlug?: string;
  createdDate?: string;
}

export interface StoredResetToken {
  tokenHash: string;
  email: string;
  role: SyncedUserRecord['role'];
  expiresAt: number;
}

export interface CloudSyncPayload {
  users: SyncedUserRecord[];
  deletedKeys: string[];
}

const STORAGE_PATH = 'system/fuzion-users-sync.json';
const RESET_TOKENS_PATH = 'system/fuzion-reset-tokens.json';

export function sanitizeUserRecord<T extends SyncedUserRecord>(
  user: T
): Omit<T, 'passwordHash'> {
  const {
    passwordHash: _omitted,
    password_hash: _omittedSnake,
    ...safeUser
  } = user as T & { password_hash?: unknown };
  void _omitted;
  void _omittedSnake;
  return safeUser as Omit<T, 'passwordHash'>;
}

const INITIAL_SEED_USERS: SyncedUserRecord[] = [
  {
    id: 'usr-student-rahul',
    name: 'Rahul Sharma',
    email: 'student@fuzion.com',
    mobile: '9876543210',
    phone: '+91 98765 43210',
    role: 'student',
    status: 'active',
    studentCode: 'FA-STU-101',
    cefrLevel: 'B1 Intermediate',
    course: 'Spoken English & Communication Skills',
    batch: 'B1-Evening',
    xp: 420,
    level: 4,
    streak: 7,
    attendanceRate: 92,
    attendance: 92,
    testMarks: '88/100',
    remarks:
      'Outstanding fluency and vocabulary usage during roleplay drills. Needs slight focus on past continuous tenses.',
    createdDate: '15 Jan 2026',
  },
  {
    id: 'usr-student-priya',
    name: 'Priya Singh',
    email: 'priya@fuzion.com',
    mobile: '9876543211',
    role: 'student',
    status: 'active',
    studentCode: 'FA-STU-102',
    cefrLevel: 'B2 Upper Intermediate',
    course: 'IELTS Preparation Masterclass',
    batch: 'B1-Evening',
    xp: 680,
    level: 5,
    streak: 12,
    attendanceRate: 96,
    attendance: 96,
    testMarks: '94/100',
    remarks:
      'Consistently top performer in grammar and sentence construction. Exceptional confidence in public speaking.',
    createdDate: '18 Jan 2026',
  },
  {
    id: 'usr-teacher-praveen',
    name: 'Praveen Singh Rawat',
    email: 'teacher@fuzion.com',
    mobile: '9582774387',
    role: 'teacher',
    status: 'active',
    teacherCode: 'FA-TCH_101',
    qualification: 'M.A. English Literature, CELTA Certified',
    experienceYears: '10+ Years',
    specialisation: 'Spoken English, IELTS & Soft Skills',
    createdDate: '01 Jan 2026',
  },
  {
    id: 'usr-teacher-pending-vikram',
    name: 'Vikram Malhotra',
    email: 'vikram.teacher@fuzion.com',
    mobile: '9812345678',
    role: 'teacher',
    status: 'pending_approval',
    teacherCode: 'FA-TCH_102',
    qualification: 'M.A. English, B.Ed',
    experienceYears: '4 Years',
    specialisation: 'Interview Preparation & Corporate Soft Skills',
    invitationCodeUsed: 'FA-TEACH-2026',
    createdDate: '02 Nov 2026',
  },
  {
    id: 'usr-admin-super',
    name: 'Super Administrator',
    email: 'admin@fuzion.com',
    mobile: '9582774387',
    role: 'admin',
    status: 'active',
    createdDate: '01 Jan 2026',
  },
  {
    id: 'usr-parent-sunita',
    name: 'Sunita Sharma',
    email: 'parent@fuzion.com',
    mobile: '9876500001',
    role: 'parent',
    status: 'active',
    relationship: 'Mother',
    linkedStudentCodes: ['FA-STU-101'],
    createdDate: '20 Jan 2026',
  },
  {
    id: 'std-3',
    name: 'Aman Verma',
    email: 'aman.verma@example.com',
    role: 'student',
    status: 'active',
    studentCode: 'FA-STU-103',
    batch: 'A2-Morning',
    attendance: 85,
    attendanceRate: 85,
    testMarks: '76/100',
    xp: 310,
    cefrLevel: 'A2 Elementary',
    remarks:
      'Needs regular practice on prepositions and past tense verb endings. Pronunciation is progressing nicely.',
  },
  {
    id: 'std-4',
    name: 'Neha Gupta',
    email: 'neha.gupta@example.com',
    role: 'student',
    status: 'active',
    studentCode: 'FA-STU-104',
    batch: 'B2-Advanced',
    attendance: 98,
    attendanceRate: 98,
    testMarks: '95/100',
    xp: 850,
    cefrLevel: 'C1 Advanced',
    remarks:
      'Exceptional public speaking and debate skills. Ready for advanced corporate presentation scenarios.',
  },
  {
    id: 'std-5',
    name: 'Deepak Kumar',
    email: 'deepak.kumar@example.com',
    role: 'student',
    status: 'active',
    studentCode: 'FA-STU-105',
    batch: 'A2-Morning',
    attendance: 88,
    attendanceRate: 88,
    testMarks: '80/100',
    xp: 290,
    cefrLevel: 'A2 Elementary',
    remarks:
      'Shows great enthusiasm during interactive games. Recommend daily speaking wheel practice.',
  },
  {
    id: 'std-6',
    name: 'Simran Kaur',
    email: 'simran.kaur@example.com',
    role: 'student',
    status: 'active',
    studentCode: 'FA-STU-106',
    batch: 'IELTS-Batch',
    attendance: 94,
    attendanceRate: 94,
    testMarks: '91/100',
    xp: 720,
    cefrLevel: 'B2 Upper Intermediate',
    remarks:
      'Excellent grasp of phrasal verbs and academic idioms. Band score progression is on target for 7.5+.',
  },
];

const REGISTRY_CACHE_TTL_MS = 15_000;

const globalForSync = globalThis as unknown as {
  __fuzionUsers?: SyncedUserRecord[];
  __fuzionDeletedKeys?: Set<string>;
  __fuzionLock?: Promise<void>;
  __fuzionRegistryCachedAt?: number;
};

if (!globalForSync.__fuzionUsers) {
  globalForSync.__fuzionUsers = [];
}
if (!globalForSync.__fuzionDeletedKeys) {
  globalForSync.__fuzionDeletedKeys = new Set<string>();
}

export const memoryUsersRegistry = globalForSync.__fuzionUsers;
export const deletedUserKeysRegistry = globalForSync.__fuzionDeletedKeys;

function syncMemoryCache(users: SyncedUserRecord[], deletedKeys: string[]) {
  memoryUsersRegistry.splice(0, memoryUsersRegistry.length, ...users);
  deletedUserKeysRegistry.clear();
  for (const k of deletedKeys) {
    if (k) deletedUserKeysRegistry.add(k);
  }
}

function normalizeUserRecord(user: SyncedUserRecord): SyncedUserRecord {
  return {
    ...user,
    email: user.email.trim().toLowerCase(),
  };
}

function filterDeleted(users: SyncedUserRecord[], deletedSet: Set<string>): SyncedUserRecord[] {
  const seenEmails = new Set<string>();
  const result: SyncedUserRecord[] = [];
  for (const raw of users) {
    if (!raw || !raw.email) continue;
    const u = normalizeUserRecord(raw);
    if (deletedSet.has(u.id) || deletedSet.has(u.email)) continue;
    if (seenEmails.has(u.email)) continue;
    seenEmails.add(u.email);
    result.push(u);
  }
  return result;
}

async function withRegistryLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForSync.__fuzionLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForSync.__fuzionLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function readFromStorage(): Promise<
  { status: 'found'; data: CloudSyncPayload } | { status: 'missing' } | { status: 'error' }
> {
  const res = await readPrivateJson<Partial<CloudSyncPayload>>(STORAGE_PATH);
  if (res.ok && Array.isArray(res.data?.users)) {
    return {
      status: 'found',
      data: {
        users: res.data.users,
        deletedKeys: Array.isArray(res.data.deletedKeys) ? res.data.deletedKeys : [],
      },
    };
  }
  if (!res.ok && res.notFound) {
    return { status: 'missing' };
  }
  return { status: 'error' };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toDeterministicUuid(seed: string): string {
  const hex = crypto.createHash('sha256').update(seed).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function ensureUuid(id: string | undefined, email: string): string {
  const trimmed = id?.trim() || '';
  if (UUID_RE.test(trimmed)) return trimmed.toLowerCase();
  return toDeterministicUuid(`fuzion-user:${email.trim().toLowerCase()}`);
}

function toSqlStatus(status?: string): 'active' | 'pending_approval' | 'disabled' | 'unverified' {
  const s = (status || '').trim().toLowerCase();
  if (s === 'active') return 'active';
  if (s === 'pending_approval' || s.includes('pending')) return 'pending_approval';
  if (s === 'unverified') return 'unverified';
  return 'disabled';
}

function toSqlRelationship(
  rel?: string
): 'Father' | 'Mother' | 'Guardian' | 'Other authorised guardian' {
  const r = (rel || '').trim();
  if (r === 'Father' || r === 'Mother' || r === 'Guardian' || r === 'Other authorised guardian') {
    return r;
  }
  return 'Guardian';
}

interface SqlUserAccountRow {
  id: string;
  full_name: string;
  email: string;
  mobile: string | null;
  password_hash: string;
  role: 'student' | 'teacher' | 'parent' | 'admin';
  status: 'active' | 'pending_approval' | 'suspended' | 'rejected';
  avatar_url: string | null;
  session_version?: number | null;
  academy_id?: string | null;
  created_at: string;
}

interface SqlStudentProfileRow {
  id: string;
  student_code: string;
  cefr_level: string;
  course_selection: string;
  batch: string | null;
  xp: number;
  level: number;
  streak: number;
  attendance_rate: number;
}

interface SqlTeacherProfileRow {
  id: string;
  teacher_code?: string | null;
  qualification: string;
  experience_years: string;
  specialisation: string;
  invitation_code_used: string | null;
}

interface SqlParentProfileRow {
  id: string;
  relationship: string;
}

async function readFromSql(): Promise<
  { status: 'found'; users: SyncedUserRecord[] } | { status: 'empty' } | { status: 'error' }
> {
  try {
    let accountsRes = await supabaseServer
      .from('user_accounts')
      .select('id, full_name, email, mobile, password_hash, role, status, avatar_url, session_version, academy_id, created_at')
      .order('created_at', { ascending: false });

    if (accountsRes.error && accountsRes.error.message?.toLowerCase().includes('academy_id')) {
      accountsRes = await supabaseServer
        .from('user_accounts')
        .select('id, full_name, email, mobile, password_hash, role, status, avatar_url, session_version, created_at')
        .order('created_at', { ascending: false }) as typeof accountsRes;
    }

    const [studentsRes, initialTeachersRes, parentsRes] = await Promise.all([
      supabaseServer
        .from('student_profiles')
        .select('id, student_code, cefr_level, course_selection, batch, xp, level, streak, attendance_rate'),
      supabaseServer
        .from('teacher_profiles')
        .select('id, teacher_code, qualification, experience_years, specialisation, invitation_code_used'),
      supabaseServer.from('parent_profiles').select('id, relationship'),
    ]);

    let teachersRes = initialTeachersRes;
    if (teachersRes.error && teachersRes.error.message?.toLowerCase().includes('teacher_code')) {
      teachersRes = (await supabaseServer
        .from('teacher_profiles')
        .select('id, qualification, experience_years, specialisation, invitation_code_used')) as typeof teachersRes;
    }

    if (accountsRes.error) {
      return { status: 'error' };
    }

    const accounts = (accountsRes.data ?? []) as SqlUserAccountRow[];
    if (accounts.length === 0) {
      return { status: 'empty' };
    }

    const studentMap = new Map<string, SqlStudentProfileRow>();
    for (const row of (studentsRes.data ?? []) as SqlStudentProfileRow[]) {
      studentMap.set(row.id, row);
    }

    const teacherMap = new Map<string, SqlTeacherProfileRow>();
    for (const row of (teachersRes.data ?? []) as SqlTeacherProfileRow[]) {
      teacherMap.set(row.id, row);
    }

    const parentMap = new Map<string, SqlParentProfileRow>();
    for (const row of (parentsRes.data ?? []) as SqlParentProfileRow[]) {
      parentMap.set(row.id, row);
    }

    const users: SyncedUserRecord[] = accounts.map((acc) => {
      const base: SyncedUserRecord = {
        id: acc.id,
        name: acc.full_name,
        email: acc.email.trim().toLowerCase(),
        mobile: acc.mobile ?? undefined,
        phone: acc.mobile ?? undefined,
        role: acc.role,
        status: acc.status,
        avatar: acc.avatar_url ?? undefined,
        passwordHash: acc.password_hash || undefined,
        sessionVersion: typeof acc.session_version === 'number' ? acc.session_version : undefined,
        academyId: acc.academy_id || undefined,
        createdDate: acc.created_at ? acc.created_at.slice(0, 10) : undefined,
      };

      if (acc.role === 'student') {
        const sp = studentMap.get(acc.id);
        if (sp) {
          base.studentCode = sp.student_code;
          base.cefrLevel = sp.cefr_level;
          base.course = sp.course_selection;
          base.batch = sp.batch ?? 'General Batch';
          base.xp = sp.xp;
          base.level = sp.level;
          base.streak = sp.streak;
          base.attendanceRate = sp.attendance_rate;
          base.attendance = sp.attendance_rate;
        }
      } else if (acc.role === 'teacher') {
        const tp = teacherMap.get(acc.id);
        if (tp) {
          base.teacherCode = tp.teacher_code ?? undefined;
          base.qualification = tp.qualification;
          base.experienceYears = tp.experience_years;
          base.specialisation = tp.specialisation;
          base.invitationCodeUsed = tp.invitation_code_used ?? undefined;
        }
      } else if (acc.role === 'parent') {
        const pp = parentMap.get(acc.id);
        if (pp) {
          base.relationship = pp.relationship;
        }
      }

      return base;
    });

    return { status: 'found', users };
  } catch {
    return { status: 'error' };
  }
}

async function writeUsersToSql(users: SyncedUserRecord[], deletedKeys: string[]): Promise<boolean> {
  try {
    if (deletedKeys.length > 0) {
      const uuidKeys = deletedKeys.filter((k) => UUID_RE.test(k));
      const emailKeys = deletedKeys.filter((k) => k.includes('@')).map((k) => k.toLowerCase());
      if (uuidKeys.length > 0) {
        const { error: delIdErr } = await supabaseServer
          .from('user_accounts')
          .delete()
          .in('id', uuidKeys);
        if (delIdErr) {
          console.error('[serverSyncRegistry] user_accounts delete by id error:', delIdErr.message);
          return false;
        }
      }
      if (emailKeys.length > 0) {
        const { error: delEmailErr } = await supabaseServer
          .from('user_accounts')
          .delete()
          .in('email', emailKeys);
        if (delEmailErr) {
          console.error('[serverSyncRegistry] user_accounts delete by email error:', delEmailErr.message);
          return false;
        }
      }
    }

    if (users.length === 0) return true;

    const normalizedUsers = users.map((u) => {
      const emailLower = u.email.trim().toLowerCase();
      return {
        ...u,
        id: ensureUuid(u.id, emailLower),
        email: emailLower,
      };
    });

    const accountRows = normalizedUsers.map((u) => ({
      id: u.id,
      full_name: u.name || u.email.split('@')[0],
      email: u.email,
      mobile: u.mobile || u.phone || null,
      password_hash: u.passwordHash || '',
      role: u.role,
      status: toSqlStatus(u.status),
      avatar_url: u.avatar || null,
      session_version: typeof u.sessionVersion === 'number' && u.sessionVersion > 0 ? u.sessionVersion : 1,
      academy_id: u.academyId || '00000000-0000-4000-8000-000000000001',
    }));

    let { error: accErr } = await supabaseServer
      .from('user_accounts')
      .upsert(accountRows, { onConflict: 'email' });

    if (accErr && accErr.message?.toLowerCase().includes('academy_id')) {
      const legacyRows = accountRows.map(({ academy_id: _omit, ...rest }) => {
        void _omit;
        return rest;
      });
      const fallbackRes = await supabaseServer
        .from('user_accounts')
        .upsert(legacyRows, { onConflict: 'email' });
      accErr = fallbackRes.error;
    }

    if (accErr) {
      console.error('[serverSyncRegistry] user_accounts upsert error:', accErr.message);
      return false;
    }

    // Re-read authoritative IDs by email in case an existing row had a different UUID
    const { data: savedAccs } = await supabaseServer
      .from('user_accounts')
      .select('id, email')
      .in(
        'email',
        normalizedUsers.map((u) => u.email)
      );
    const idByEmail = new Map<string, string>();
    for (const row of savedAccs ?? []) {
      idByEmail.set(String(row.email).toLowerCase(), String(row.id));
    }

    const studentRows: Record<string, unknown>[] = [];
    const teacherRows: Record<string, unknown>[] = [];
    const parentRows: Record<string, unknown>[] = [];

    for (const u of normalizedUsers) {
      const sqlId = idByEmail.get(u.email) || u.id;
      u.id = sqlId;

      if (u.role === 'student') {
        studentRows.push({
          id: sqlId,
          student_code:
            u.studentCode?.trim().toUpperCase() ||
            `FA-STU-${sqlId.slice(0, 6).toUpperCase()}`,
          cefr_level: u.cefrLevel || 'A1 Beginner',
          course_selection: u.course || 'Spoken English',
          batch: u.batch || 'General Batch',
          xp: typeof u.xp === 'number' ? u.xp : 0,
          level: typeof u.level === 'number' ? u.level : 1,
          streak: typeof u.streak === 'number' ? u.streak : 0,
          attendance_rate:
            typeof u.attendanceRate === 'number'
              ? u.attendanceRate
              : typeof u.attendance === 'number'
                ? u.attendance
                : 100,
        });
      } else if (u.role === 'teacher') {
        teacherRows.push({
          id: sqlId,
          teacher_code: u.teacherCode?.trim().toUpperCase() || null,
          qualification: u.qualification || '',
          experience_years: u.experienceYears || '',
          specialisation: u.specialisation || '',
          invitation_code_used: u.invitationCodeUsed || null,
        });
      } else if (u.role === 'parent') {
        parentRows.push({
          id: sqlId,
          relationship: toSqlRelationship(u.relationship),
        });
      }
    }

    if (studentRows.length > 0) {
      const { error: stuErr } = await supabaseServer
        .from('student_profiles')
        .upsert(studentRows, { onConflict: 'id' });
      if (stuErr) console.error('[serverSyncRegistry] student_profiles upsert error:', stuErr.message);
    }
    if (teacherRows.length > 0) {
      let { error: teaErr } = await supabaseServer
        .from('teacher_profiles')
        .upsert(teacherRows, { onConflict: 'id' });
      if (teaErr && teaErr.message?.toLowerCase().includes('teacher_code')) {
        const legacyTeacherRows = teacherRows.map(({ teacher_code: _omit, ...rest }) => {
          void _omit;
          return rest;
        });
        const fallbackRes = await supabaseServer
          .from('teacher_profiles')
          .upsert(legacyTeacherRows, { onConflict: 'id' });
        teaErr = fallbackRes.error;
      }
      if (teaErr) console.error('[serverSyncRegistry] teacher_profiles upsert error:', teaErr.message);
    }
    if (parentRows.length > 0) {
      const { error: parErr } = await supabaseServer
        .from('parent_profiles')
        .upsert(parentRows, { onConflict: 'id' });
      if (parErr) console.error('[serverSyncRegistry] parent_profiles upsert error:', parErr.message);
    }

    return true;
  } catch (err) {
    console.error('[serverSyncRegistry] writeUsersToSql failed:', err);
    return false;
  }
}

export async function saveCloudRegistry(
  users: SyncedUserRecord[],
  deletedKeys: string[]
): Promise<boolean> {
  globalForSync.__fuzionRegistryCachedAt = 0;
  const deletedSet = new Set(deletedKeys.map((k) => k.trim()).filter(Boolean));
  const cleanUsers = filterDeleted(users, deletedSet);
  const cleanDeleted = Array.from(deletedSet);

  const sqlSaved = await writeUsersToSql(cleanUsers, cleanDeleted);
  syncMemoryCache(cleanUsers, cleanDeleted);
  globalForSync.__fuzionRegistryCachedAt = Date.now();

  const payload: CloudSyncPayload = {
    users: cleanUsers,
    deletedKeys: cleanDeleted,
  };
  const storageWrite = await writePrivateJson(STORAGE_PATH, payload);
  const storageSaved = storageWrite.ok;

  if (isSupabaseServerConfigured) {
    return sqlSaved;
  }
  return storageSaved;
}

async function getAcademyNameMap(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  map.set(DEFAULT_ACADEMY_ID, ACADEMY_CONFIG.name || 'Fuzion Academy');
  try {
    const { academies } = await listAcademies({ includeDeleted: true });
    for (const academy of academies) {
      if (academy?.id && academy?.name) {
        map.set(academy.id, academy.name);
      }
    }
  } catch {
    // Safe fallback: default academy name is already populated
  }
  return map;
}

function resolveAcademyNameFromMap(
  academyNameMap: ReadonlyMap<string, string>,
  academyId?: string | null,
  academySlug?: string | null
): string {
  const cleanId = (academyId || '').trim() || DEFAULT_ACADEMY_ID;
  const byId = academyNameMap.get(cleanId);
  if (byId) return byId;
  if (academySlug && academySlug.trim()) {
    return academySlug.trim().replace(/[-_]+/g, ' ');
  }
  return ACADEMY_CONFIG.name || 'Fuzion Academy';
}

export function allocateUniqueStudentCode(
  users: SyncedUserRecord[],
  preferredCode?: string,
  excludeUserIdOrEmail?: string,
  options?: { academyId?: string; academyName?: string }
): string {
  return allocateNextAcademyUserCode({
    users,
    role: 'student',
    academyId: options?.academyId,
    academyName: options?.academyName || ACADEMY_CONFIG.name || 'Fuzion Academy',
    preferredCode,
    excludeUserIdOrEmail,
  });
}

export function allocateUniqueTeacherCode(
  users: SyncedUserRecord[],
  preferredCode?: string,
  excludeUserIdOrEmail?: string,
  options?: { academyId?: string; academyName?: string }
): string {
  return allocateNextAcademyUserCode({
    users,
    role: 'teacher',
    academyId: options?.academyId,
    academyName: options?.academyName || ACADEMY_CONFIG.name || 'Fuzion Academy',
    preferredCode,
    excludeUserIdOrEmail,
  });
}

function ensureUniqueUserCodes(
  users: SyncedUserRecord[],
  academyNameMap: ReadonlyMap<string, string>
): {
  users: SyncedUserRecord[];
  changed: boolean;
} {
  const seenStudentCodesByAcademy = new Map<string, Set<string>>();
  const seenTeacherCodesByAcademy = new Map<string, Set<string>>();
  let changed = false;

  const getSeenSet = (map: Map<string, Set<string>>, academyId?: string) => {
    const key = (academyId || '').trim() || DEFAULT_ACADEMY_ID;
    let set = map.get(key);
    if (!set) {
      set = new Set<string>();
      map.set(key, set);
    }
    return { key, set };
  };

  // Reserve primary flagship seed codes first
  const rahul = users.find((u) => u.email.toLowerCase() === 'student@fuzion.com');
  if (rahul) {
    if (rahul.studentCode !== 'FA-STU-101') {
      rahul.studentCode = 'FA-STU-101';
      changed = true;
    }
    getSeenSet(seenStudentCodesByAcademy, rahul.academyId).set.add('FA-STU-101');
  }
  const priya = users.find((u) => u.email.toLowerCase() === 'priya@fuzion.com');
  if (priya) {
    if (priya.studentCode !== 'FA-STU-102') {
      priya.studentCode = 'FA-STU-102';
      changed = true;
    }
    getSeenSet(seenStudentCodesByAcademy, priya.academyId).set.add('FA-STU-102');
  }

  const normalized = users.map((u) => {
    if (u.role === 'student') {
      const emailLower = u.email.toLowerCase();
      if (emailLower === 'student@fuzion.com' || emailLower === 'priya@fuzion.com') {
        return u;
      }

      const { key: academyKey, set: seenCodes } = getSeenSet(
        seenStudentCodesByAcademy,
        u.academyId
      );
      const existingCode = u.studentCode?.trim().toUpperCase();
      if (existingCode && isValidStudentCode(existingCode) && !seenCodes.has(existingCode)) {
        seenCodes.add(existingCode);
        if (u.studentCode !== existingCode) {
          changed = true;
          return { ...u, studentCode: existingCode };
        }
        return u;
      }

      const nextCode = allocateNextAcademyUserCode({
        users,
        role: 'student',
        academyId: academyKey,
        academyName: resolveAcademyNameFromMap(academyNameMap, u.academyId, u.academySlug),
        excludeUserIdOrEmail: u.id,
        extraUsedCodes: seenCodes,
      });
      seenCodes.add(nextCode);
      changed = true;
      return { ...u, studentCode: nextCode };
    }

    if (u.role === 'teacher') {
      const { key: academyKey, set: seenCodes } = getSeenSet(
        seenTeacherCodesByAcademy,
        u.academyId
      );
      const existingCode = u.teacherCode?.trim().toUpperCase();
      if (existingCode && isValidTeacherCode(existingCode) && !seenCodes.has(existingCode)) {
        seenCodes.add(existingCode);
        if (u.teacherCode !== existingCode) {
          changed = true;
          return { ...u, teacherCode: existingCode };
        }
        return u;
      }

      const nextCode = allocateNextAcademyUserCode({
        users,
        role: 'teacher',
        academyId: academyKey,
        academyName: resolveAcademyNameFromMap(academyNameMap, u.academyId, u.academySlug),
        excludeUserIdOrEmail: u.id,
        extraUsedCodes: seenCodes,
      });
      seenCodes.add(nextCode);
      changed = true;
      return { ...u, teacherCode: nextCode };
    }

    return u;
  });

  return { users: normalized, changed };
}

export async function getCloudRegistry(
  forceRefresh = false
): Promise<CloudSyncPayload & { fromCloud: boolean }> {
  if (
    !forceRefresh &&
    memoryUsersRegistry.length > 0 &&
    Date.now() - (globalForSync.__fuzionRegistryCachedAt ?? 0) < REGISTRY_CACHE_TTL_MS
  ) {
    return {
      users: [...memoryUsersRegistry],
      deletedKeys: Array.from(deletedUserKeysRegistry),
      fromCloud: true,
    };
  }

  const [sqlResult, storageResult, academyNameMap] = await Promise.all([
    readFromSql(),
    readFromStorage(),
    getAcademyNameMap(),
  ]);

  const storageUsersByEmail = new Map<string, SyncedUserRecord>();
  const deletedSet = new Set<string>(deletedUserKeysRegistry);
  if (storageResult.status === 'found') {
    for (const k of storageResult.data.deletedKeys) {
      if (k.trim()) deletedSet.add(k.trim());
    }
    for (const u of storageResult.data.users) {
      if (u?.email) storageUsersByEmail.set(u.email.trim().toLowerCase(), u);
    }
  }

  if (sqlResult.status === 'found') {
    const merged = sqlResult.users.map((sqlUser) => {
      const ext = storageUsersByEmail.get(sqlUser.email.toLowerCase());
      if (!ext) return sqlUser;
      return {
        ...sqlUser,
        studentCode: sqlUser.studentCode ?? ext.studentCode,
        teacherCode: sqlUser.teacherCode ?? ext.teacherCode,
        feeStatus: ext.feeStatus ?? sqlUser.feeStatus,
        feeHistory: ext.feeHistory ?? sqlUser.feeHistory,
        testMarks: ext.testMarks ?? sqlUser.testMarks,
        remarks: ext.remarks ?? sqlUser.remarks,
        courseDurationMonths: ext.courseDurationMonths ?? sqlUser.courseDurationMonths,
        enrolledAt: ext.enrolledAt ?? sqlUser.enrolledAt,
        certificateReleased: ext.certificateReleased ?? sqlUser.certificateReleased,
        certificateReleasedBy: ext.certificateReleasedBy ?? sqlUser.certificateReleasedBy,
        certificateReleasedAt: ext.certificateReleasedAt ?? sqlUser.certificateReleasedAt,
        sessionVersion:
          Math.max(ext.sessionVersion ?? 0, sqlUser.sessionVersion ?? 0) || undefined,
        linkedStudentCodes: ext.linkedStudentCodes ?? sqlUser.linkedStudentCodes,
        createdDate: ext.createdDate ?? sqlUser.createdDate,
      };
    });

    const filtered = filterDeleted(merged, deletedSet);
    const { users: cleanUsers, changed } = ensureUniqueUserCodes(filtered, academyNameMap);
    const cleanDeleted = Array.from(deletedSet);
    for (const u of cleanUsers) {
      if (typeof u.sessionVersion === 'number' && u.sessionVersion > 0) {
        setUserSessionVersion({ userId: u.id, email: u.email }, u.sessionVersion);
      }
    }
    syncMemoryCache(cleanUsers, cleanDeleted);
    globalForSync.__fuzionRegistryCachedAt = Date.now();
    if (changed) {
      await saveCloudRegistry(cleanUsers, cleanDeleted);
    }
    return { users: cleanUsers, deletedKeys: cleanDeleted, fromCloud: true };
  }

  if (sqlResult.status === 'empty') {
    // Migrate existing Storage users (if any) or seed INITIAL_SEED_USERS in non-production only
    const initialList =
      storageResult.status === 'found' && storageResult.data.users.length > 0
        ? storageResult.data.users
        : process.env.NODE_ENV !== 'production'
          ? INITIAL_SEED_USERS
          : [];
    const seeded = filterDeleted(initialList, deletedSet).map((u) => ({
      ...u,
      id: ensureUuid(u.id, u.email),
    }));
    const { users: cleanUsers } = ensureUniqueUserCodes(seeded, academyNameMap);
    const deletedArr = Array.from(deletedSet);
    const saved = cleanUsers.length > 0 ? await saveCloudRegistry(cleanUsers, deletedArr) : true;
    return { users: cleanUsers, deletedKeys: deletedArr, fromCloud: saved };
  }

  if (storageResult.status === 'found') {
    const filtered = filterDeleted(storageResult.data.users, deletedSet);
    const { users: cleanUsers } = ensureUniqueUserCodes(filtered, academyNameMap);
    const cleanDeleted = Array.from(deletedSet);
    for (const u of cleanUsers) {
      if (typeof u.sessionVersion === 'number' && u.sessionVersion > 0) {
        setUserSessionVersion({ userId: u.id, email: u.email }, u.sessionVersion);
      }
    }
    syncMemoryCache(cleanUsers, cleanDeleted);
    globalForSync.__fuzionRegistryCachedAt = Date.now();
    return { users: cleanUsers, deletedKeys: cleanDeleted, fromCloud: true };
  }

  // Storage unreachable: fall back to in-process cache (never auto-seed passwordless accounts in production)
  if (
    process.env.NODE_ENV !== 'production' &&
    memoryUsersRegistry.length === 0 &&
    deletedUserKeysRegistry.size === 0
  ) {
    const seeded = filterDeleted(INITIAL_SEED_USERS, deletedUserKeysRegistry);
    syncMemoryCache(seeded, []);
  }
  return {
    users: [...memoryUsersRegistry],
    deletedKeys: Array.from(deletedUserKeysRegistry),
    fromCloud: false,
  };
}

export async function upsertCloudUser(
  user: SyncedUserRecord,
  options?: { createOnly?: boolean }
): Promise<{
  user: SyncedUserRecord;
  users: SyncedUserRecord[];
  deletedKeys: string[];
  persisted: boolean;
}> {
  return withRegistryLock(async () => {
    const current = await getCloudRegistry(true);
    const emailLower = user.email.trim().toLowerCase();
    const idLower = user.id.trim().toLowerCase();
    const sqlId = ensureUuid(user.id, emailLower);
    const deletedSet = new Set(current.deletedKeys);

    const users = [...current.users];
    const idx = users.findIndex(
      (u) =>
        u.email.toLowerCase() === emailLower ||
        u.id.toLowerCase() === idLower ||
        u.id.toLowerCase() === sqlId.toLowerCase()
    );

    if (options?.createOnly && idx >= 0) {
      const conflictErr = new Error('An account with this email or ID already exists.') as Error & {
        code?: string;
      };
      conflictErr.code = 'CONFLICT';
      throw conflictErr;
    }

    deletedSet.delete(user.id);
    deletedSet.delete(idLower);
    deletedSet.delete(sqlId);
    deletedSet.delete(emailLower);

    const existingUser = idx >= 0 ? users[idx] : null;
    const baseUser: SyncedUserRecord = existingUser
      ? {
          ...existingUser,
          ...user,
          id: existingUser.id,
          email: emailLower,
          passwordHash: user.passwordHash ?? existingUser.passwordHash,
        }
      : { ...user, id: sqlId, email: emailLower };

    if (baseUser.role === 'student' || baseUser.role === 'teacher') {
      const academyNameMap = await getAcademyNameMap();
      const academyName = resolveAcademyNameFromMap(
        academyNameMap,
        baseUser.academyId,
        baseUser.academySlug
      );
      if (baseUser.role === 'student') {
        baseUser.studentCode = allocateNextAcademyUserCode({
          users,
          role: 'student',
          academyId: baseUser.academyId,
          academyName,
          preferredCode: existingUser?.studentCode || baseUser.studentCode,
          excludeUserIdOrEmail: baseUser.id,
        });
      } else if (baseUser.role === 'teacher') {
        baseUser.teacherCode = allocateNextAcademyUserCode({
          users,
          role: 'teacher',
          academyId: baseUser.academyId,
          academyName,
          preferredCode: existingUser?.teacherCode || baseUser.teacherCode,
          excludeUserIdOrEmail: baseUser.id,
        });
      }
    }

    const savedUser: SyncedUserRecord = baseUser;

    if (idx >= 0) {
      users[idx] = savedUser;
    } else {
      users.unshift(savedUser);
    }

    const deletedKeys = Array.from(deletedSet);
    const persisted = await saveCloudRegistry(users, deletedKeys);
    return { user: savedUser, users, deletedKeys, persisted };
  });
}

export async function patchCloudUser(
  match: { id?: string; email?: string },
  updates: Partial<SyncedUserRecord>
): Promise<{
  user: SyncedUserRecord | null;
  users: SyncedUserRecord[];
  deletedKeys: string[];
  persisted: boolean;
}> {
  return withRegistryLock(async () => {
    const current = await getCloudRegistry(true);
    const cleanId = match.id?.trim();
    const cleanIdLower = cleanId?.toLowerCase();
    const cleanEmail = match.email?.trim().toLowerCase();
    const legacySqlId = cleanEmail ? ensureUuid(cleanId, cleanEmail) : undefined;

    const users = [...current.users];
    const idx = users.findIndex(
      (u) =>
        (cleanIdLower && u.id.toLowerCase() === cleanIdLower) ||
        (legacySqlId && u.id.toLowerCase() === legacySqlId.toLowerCase()) ||
        (cleanEmail && u.email.toLowerCase() === cleanEmail)
    );

    if (idx < 0) {
      return { user: null, users, deletedKeys: current.deletedKeys, persisted: false };
    }

    const cleanUpdates: Partial<SyncedUserRecord> = {};
    for (const [k, v] of Object.entries(updates)) {
      if (v !== undefined) {
        (cleanUpdates as Record<string, unknown>)[k] = v;
      }
    }
    if (cleanUpdates.email) {
      cleanUpdates.email = cleanUpdates.email.trim().toLowerCase();
    }

    const existing = users[idx];
    const updated: SyncedUserRecord = { ...existing, ...cleanUpdates };

    const passwordChanged =
      cleanUpdates.passwordHash !== undefined && cleanUpdates.passwordHash !== existing.passwordHash;
    const statusRevoked =
      cleanUpdates.status !== undefined &&
      cleanUpdates.status.toLowerCase() !== 'active' &&
      cleanUpdates.status !== existing.status;

    if (passwordChanged || statusRevoked || cleanUpdates.sessionVersion !== undefined) {
      const nextVersion = Math.max(
        (existing.sessionVersion ?? 0) + 1,
        typeof cleanUpdates.sessionVersion === 'number' ? cleanUpdates.sessionVersion : 0
      );
      updated.sessionVersion = nextVersion;
      revokeUserSessions({ userId: updated.id, email: updated.email }, nextVersion);
    }

    users[idx] = updated;

    const persisted = await saveCloudRegistry(users, current.deletedKeys);
    return { user: updated, users, deletedKeys: current.deletedKeys, persisted };
  });
}

export async function deleteCloudUser(
  match: { id?: string; email?: string }
): Promise<{ users: SyncedUserRecord[]; deletedKeys: string[]; persisted: boolean }> {
  return withRegistryLock(async () => {
    const current = await getCloudRegistry(true);
    const cleanId = match.id?.trim();
    const cleanIdLower = cleanId?.toLowerCase();
    const cleanEmail = match.email?.trim().toLowerCase();

    const deletedSet = new Set(current.deletedKeys);
    if (cleanId) deletedSet.add(cleanId);
    if (cleanIdLower) deletedSet.add(cleanIdLower);
    if (cleanEmail) deletedSet.add(cleanEmail);

    const matchedUsers = current.users.filter(
      (u) =>
        (cleanIdLower && u.id.toLowerCase() === cleanIdLower) ||
        (cleanEmail && u.email.toLowerCase() === cleanEmail)
    );
    for (const u of matchedUsers) {
      revokeUserSessions({ userId: u.id, email: u.email }, (u.sessionVersion ?? 0) + 1);
    }
    if (matchedUsers.length === 0 && (cleanId || cleanEmail)) {
      revokeUserSessions({ userId: cleanId, email: cleanEmail }, Date.now());
    }

    const remaining = current.users.filter(
      (u) =>
        !(
          (cleanIdLower && u.id.toLowerCase() === cleanIdLower) ||
          (cleanEmail && u.email.toLowerCase() === cleanEmail)
        )
    );
    const deletedKeys = Array.from(deletedSet);
    const persisted = await saveCloudRegistry(remaining, deletedKeys);
    return { users: remaining, deletedKeys, persisted };
  });
}

export function upsertMemoryUser(user: SyncedUserRecord) {
  const emailLower = user.email.trim().toLowerCase();
  deletedUserKeysRegistry.delete(user.id);
  deletedUserKeysRegistry.delete(emailLower);

  const idx = memoryUsersRegistry.findIndex(
    (u) => u.email.toLowerCase() === emailLower || u.id === user.id
  );
  if (idx >= 0) {
    memoryUsersRegistry[idx] = { ...memoryUsersRegistry[idx], ...user, email: emailLower };
  } else {
    memoryUsersRegistry.unshift({ ...user, email: emailLower });
  }
}

export function deleteMemoryUser(id?: string, email?: string) {
  const cleanId = id?.trim();
  const cleanEmail = email?.trim().toLowerCase();
  if (cleanId) deletedUserKeysRegistry.add(cleanId);
  if (cleanEmail) deletedUserKeysRegistry.add(cleanEmail);

  for (let i = memoryUsersRegistry.length - 1; i >= 0; i--) {
    const u = memoryUsersRegistry[i];
    if ((cleanId && u.id === cleanId) || (cleanEmail && u.email.toLowerCase() === cleanEmail)) {
      memoryUsersRegistry.splice(i, 1);
    }
  }
}

const globalForResetCache = globalThis as typeof globalThis & {
  __fuzionPersistentResetTokens?: StoredResetToken[];
};

function getMemoryResetTokens(): StoredResetToken[] {
  if (!globalForResetCache.__fuzionPersistentResetTokens) {
    globalForResetCache.__fuzionPersistentResetTokens = [];
  }
  return globalForResetCache.__fuzionPersistentResetTokens;
}

async function readResetTokensFromStorage(failOnError = false): Promise<StoredResetToken[]> {
  const res = await readPrivateJson<{ tokens?: StoredResetToken[] }>(RESET_TOKENS_PATH);
  if (res.ok && Array.isArray(res.data?.tokens)) {
    globalForResetCache.__fuzionPersistentResetTokens = res.data.tokens;
    return res.data.tokens;
  }
  if (!res.ok && res.notFound) {
    return getMemoryResetTokens();
  }
  if (!res.ok && failOnError) {
    throw new Error(res.error || 'Failed to read password reset tokens');
  }
  return getMemoryResetTokens();
}

async function writeResetTokensToStorage(tokens: StoredResetToken[]): Promise<boolean> {
  const now = Date.now();
  const active = tokens.filter((t) => t.expiresAt > now);
  globalForResetCache.__fuzionPersistentResetTokens = active;
  const res = await writePrivateJson(RESET_TOKENS_PATH, { tokens: active });
  return res.ok;
}

/**
 * Persist a hashed password reset token in cloud storage so it works across
 * serverless invocations and browser sessions.
 */
export async function savePasswordResetToken(record: StoredResetToken): Promise<boolean> {
  return withRegistryLock(async () => {
    const existing = await readResetTokensFromStorage(true);
    const now = Date.now();
    // Replace any older pending tokens for the same email + role
    const filtered = existing.filter(
      (t) =>
        t.expiresAt > now &&
        !(t.email.toLowerCase() === record.email.toLowerCase() && t.role === record.role)
    );
    filtered.push(record);
    return writeResetTokensToStorage(filtered);
  });
}

/**
 * Atomically validate and consume a single-use password reset token.
 */
export async function consumePasswordResetToken(
  tokenHash: string
): Promise<StoredResetToken | null> {
  return withRegistryLock(async () => {
    const existing = await readResetTokensFromStorage(true);
    const now = Date.now();
    const match = existing.find((t) => t.tokenHash === tokenHash && t.expiresAt > now) || null;
    if (!match) {
      return null;
    }
    const remaining = existing.filter((t) => t.expiresAt > now && t.tokenHash !== tokenHash);
    const persisted = await writeResetTokensToStorage(remaining);
    if (!persisted) {
      return null;
    }
    return match;
  });
}
