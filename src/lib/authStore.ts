import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useAppStore } from './store';

export const CLIENT_STUDENT_CODE_RE = /^(?:[A-Z0-9]{2,12}-STU_\d{2,8}|FA-STU-\d{2,8})$/;
export const CLIENT_TEACHER_CODE_RE = /^[A-Z0-9]{2,12}-TCH_\d{2,8}$/;

export function isValidClientStudentCode(code: string): boolean {
  return CLIENT_STUDENT_CODE_RE.test(code.trim().toUpperCase());
}

export function getAcademyCodePrefixFromName(academyName?: string | null): string {
  const raw = (academyName || '').trim();
  if (!raw) return 'AC';
  const words = raw
    .split(/[^A-Za-z0-9]+/)
    .map((w) => w.trim())
    .filter(Boolean);
  if (words.length >= 2) {
    const initials = words.map((w) => w[0]).join('').toUpperCase().slice(0, 12);
    if (initials.length >= 2) return initials;
  }
  const alnum = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (alnum.length >= 2) return alnum.slice(0, 2);
  if (alnum.length === 1) return `${alnum}A`;
  return 'AC';
}

export type UserRole = 'student' | 'teacher' | 'admin' | 'parent';
export type AccountStatus = 'active' | 'pending_approval' | 'disabled' | 'unverified';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  status: AccountStatus;
  avatar?: string;
  createdDate: string;
  // Student specific
  studentCode?: string;
  ageOrDob?: string;
  cefrLevel?: string;
  course?: string;
  batch?: string;
  xp?: number;
  level?: number;
  streak?: number;
  attendanceRate?: number;
  courseDurationMonths?: 3 | 6 | 12;
  enrolledAt?: string;
  certificateReleased?: boolean;
  certificateReleasedBy?: string;
  certificateReleasedAt?: string;
  // Teacher specific
  teacherCode?: string;
  qualification?: string;
  experienceYears?: string;
  specialisation?: string;
  invitationCodeUsed?: string;
  // Parent specific
  relationship?: 'Father' | 'Mother' | 'Guardian' | 'Other authorised guardian';
  linkedStudentCodes?: string[];
  // Multi-tenant scope
  academyId?: string;
  academySlug?: string;
}

export interface AuditLog {
  id: string;
  email: string;
  role: UserRole | 'unknown';
  action: 'LOGIN_SUCCESS' | 'LOGIN_FAILED' | 'SIGNUP_PENDING' | 'SIGNUP_SUCCESS' | 'TEACHER_APPROVED' | 'TEACHER_REJECTED' | 'PASSWORD_RESET_REQ' | 'PASSWORD_RESET_DONE' | 'CHILD_LINKED';
  details: string;
  timestamp: string;
}

export interface PasswordResetToken {
  token: string;
  email: string;
  role: UserRole;
  expiresAt: number; // Unix timestamp
}

export interface AuthState {
  currentUser: UserAccount | null;
  accounts: UserAccount[];
  accountsHydrated: boolean;
  auditLogs: AuditLog[];
  resetTokens: PasswordResetToken[];

  // Actions
  login: (emailOrMobile: string, password: string, requiredRole: UserRole) => { success: boolean; message: string; user?: UserAccount };
  loginWithSync: (emailOrMobile: string, password: string, requiredRole: UserRole, academySlug?: string) => Promise<{ success: boolean; message: string; user?: UserAccount }>;
  logout: () => Promise<void>;
  registerStudent: (data: {
    id?: string;
    studentCode?: string;
    academyName?: string;
    name: string;
    email: string;
    mobile: string;
    password: string;
    ageOrDob: string;
    cefrLevel: string;
    course: string;
    batchCode: string;
  }) => { success: boolean; message: string; user?: UserAccount };
  registerTeacher: (data: {
    id?: string;
    teacherCode?: string;
    name: string;
    email: string;
    mobile: string;
    password: string;
    qualification: string;
    experienceYears: string;
    specialisation: string;
    invitationCode: string;
  }) => { success: boolean; message: string; status: AccountStatus };
  registerParent: (data: {
    name: string;
    email: string;
    mobile: string;
    password: string;
    relationship: 'Father' | 'Mother' | 'Guardian' | 'Other authorised guardian';
    studentCode: string;
    verifiedStudent?: {
      id?: string;
      name: string;
      studentCode: string;
      batch?: string;
      cefrLevel?: string;
    };
  }) => { success: boolean; message: string; user?: UserAccount };
  approveTeacher: (teacherId: string) => void;
  rejectTeacher: (teacherId: string) => void;
  requestPasswordReset: (email: string) => { success: boolean; message: string; token?: string };
  resetPassword: (token: string, newPassword: string) => { success: boolean; message: string };
  linkChildToParent: (parentId: string, studentCode: string) => { success: boolean; message: string };
  removeStudentAccount: (id: string, email?: string) => void;
  deletedAccountKeys: string[];
  syncRemoteAccounts: (remoteUsers: Partial<UserAccount>[], remoteDeletedKeys?: string[]) => void;
  applyRemoteAccountDeletions: (deletedKeys: string[]) => void;
}

const INITIAL_ACCOUNTS: UserAccount[] = [];

const INITIAL_LOGS: AuditLog[] = [];

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      currentUser: null,
      accounts: INITIAL_ACCOUNTS,
      accountsHydrated: false,
      auditLogs: INITIAL_LOGS,
      resetTokens: [],
      deletedAccountKeys: [],

      login: () => ({
        success: false,
        message: 'Server authentication is required. Please sign in through the portal.',
      }),

      loginWithSync: async (emailOrMobile, password, requiredRole, academySlug) => {
        try {
          const authRes = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              emailOrMobile,
              password,
              role: requiredRole,
              academySlug: academySlug || undefined,
            }),
          }).catch(() => null);

          let serverUser: Partial<UserAccount> | null = null;
          if (!authRes) {
            return {
              success: false,
              message: 'Unable to reach authentication server. Please try again.',
            };
          }
          if (!authRes.ok) {
            const data = await authRes.json().catch(() => ({}));
            return {
              success: false,
              message: data.error || 'Authentication failed',
            };
          }
          const loginData = await authRes.json().catch(() => ({}));
          if (loginData?.user) {
            serverUser = loginData.user;
          } else {
            return {
              success: false,
              message: 'Invalid authentication response from server.',
            };
          }

          const ts = Date.now();
          const [usersRes, studentsRes] = await Promise.all([
            requiredRole === 'admin'
              ? fetch(`/api/users?t=${ts}`, { cache: 'no-store' }).catch(() => null)
              : Promise.resolve(null),
            requiredRole === 'student'
              ? fetch(`/api/students?t=${ts}`, { cache: 'no-store' }).catch(() => null)
              : Promise.resolve(null),
          ]);

          const mergedRemote: Partial<UserAccount>[] = [];
          const mergedDeleted: string[] = [];

          if (usersRes && usersRes.ok) {
            const uData = await usersRes.json().catch(() => ({}));
            if (Array.isArray(uData.users)) mergedRemote.push(...uData.users);
            if (Array.isArray(uData.deletedKeys)) mergedDeleted.push(...uData.deletedKeys);
          }

          if (studentsRes && studentsRes.ok) {
            const sData = await studentsRes.json().catch(() => ({}));
            if (Array.isArray(sData.students)) {
              for (const s of sData.students) {
                mergedRemote.push({ ...s, role: 'student' });
              }
            }
            if (Array.isArray(sData.deletedKeys)) mergedDeleted.push(...sData.deletedKeys);
          }

          if (serverUser && serverUser.email) {
            const existsInMerged = mergedRemote.some(
              (u) => u.email?.toLowerCase() === serverUser!.email!.toLowerCase()
            );
            if (!existsInMerged) {
              mergedRemote.unshift(serverUser);
            }
          }

          if (mergedRemote.length > 0 || mergedDeleted.length > 0) {
            get().syncRemoteAccounts(mergedRemote, mergedDeleted);
          }

          if (serverUser && serverUser.email) {
            const normalizedEmail = serverUser.email.trim().toLowerCase();
            const resolvedUser: UserAccount = {
              id: serverUser.id || `usr-${Date.now()}`,
              name: serverUser.name || normalizedEmail.split('@')[0],
              email: normalizedEmail,
              mobile: serverUser.mobile ?? '',
              role: (serverUser.role as UserRole) || requiredRole,
              status: ((serverUser.status as AccountStatus) || 'active'),
              avatar: serverUser.avatar,
              studentCode: serverUser.studentCode,
              teacherCode: serverUser.teacherCode,
              batch: serverUser.batch,
              cefrLevel: serverUser.cefrLevel,
              course: serverUser.course,
              xp: serverUser.xp,
              level: serverUser.level,
              streak: serverUser.streak,
              attendanceRate: serverUser.attendanceRate,
              courseDurationMonths: serverUser.courseDurationMonths,
              enrolledAt: serverUser.enrolledAt,
              certificateReleased: serverUser.certificateReleased,
              certificateReleasedBy: serverUser.certificateReleasedBy,
              certificateReleasedAt: serverUser.certificateReleasedAt,
              qualification: serverUser.qualification,
              experienceYears: serverUser.experienceYears,
              specialisation: serverUser.specialisation,
              invitationCodeUsed: serverUser.invitationCodeUsed,
              relationship: serverUser.relationship,
              linkedStudentCodes: serverUser.linkedStudentCodes,
              academyId: serverUser.academyId,
              academySlug: serverUser.academySlug,
              createdDate:
                serverUser.createdDate ||
                new Date().toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                }),
            };

            set((state) => ({
              currentUser: resolvedUser,
              accounts: state.accounts.some(
                (a) => a.email.toLowerCase() === normalizedEmail
              )
                ? state.accounts.map((a) =>
                    a.email.toLowerCase() === normalizedEmail ? resolvedUser : a
                  )
                : [resolvedUser, ...state.accounts],
              deletedAccountKeys: (state.deletedAccountKeys || []).filter(
                (k) =>
                  k.toLowerCase() !== normalizedEmail &&
                  k.toLowerCase() !== resolvedUser.id.toLowerCase()
              ),
              auditLogs: [
                {
                  id: `log-${Date.now()}`,
                  email: resolvedUser.email,
                  role: resolvedUser.role,
                  action: 'LOGIN_SUCCESS',
                  details: `User logged in to ${requiredRole} portal`,
                  timestamp: new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                },
                ...state.auditLogs,
              ],
            }));

            if (typeof window !== 'undefined') {
              try {
                if (resolvedUser.academySlug && resolvedUser.academySlug !== 'fuzion-academy') {
                  window.sessionStorage.setItem('fa_active_academy_slug', resolvedUser.academySlug);
                } else {
                  window.sessionStorage.removeItem('fa_active_academy_slug');
                }
              } catch {}
            }

            return { success: true, message: 'Login successful!', user: resolvedUser };
          }
        } catch {
          return {
            success: false,
            message: 'Authentication service is unavailable. Please try again.',
          };
        }

        return {
          success: false,
          message: 'Authentication failed. Please check your credentials and try again.',
        };
      },

      logout: async () => {
        const activeSlug =
          get().currentUser?.academySlug ||
          (typeof window !== 'undefined'
            ? window.sessionStorage.getItem('fa_active_academy_slug')
            : null);
        try {
          await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
        } catch {
          // Ignore network errors during logout
        }
        set({
          currentUser: null,
          accounts: [],
          accountsHydrated: false,
          auditLogs: [],
          resetTokens: [],
          deletedAccountKeys: [],
        });
        useAppStore.getState().clearSessionState();
        if (typeof window !== 'undefined') {
          const storageKeys = [
            'fuzion-auth-storage',
            'fuzion-academy-storage',
            'ip_api_key',
            'linguaquest_api_key',
            'sq_api_key',
          ];
          for (const keyName of storageKeys) {
            try {
              window.sessionStorage.removeItem(keyName);
            } catch {}
            try {
              window.localStorage.removeItem(keyName);
            } catch {}
          }
          try {
            if (activeSlug && activeSlug !== 'fuzion-academy') {
              window.sessionStorage.setItem('fa_active_academy_slug', activeSlug);
            } else if (activeSlug === 'fuzion-academy') {
              window.sessionStorage.removeItem('fa_active_academy_slug');
            }
          } catch {}
        }
      },

      registerStudent: (data) => {
        const { accounts, auditLogs } = get();
        const emailLower = data.email.trim().toLowerCase();

        // Check duplicate
        if (accounts.some((a) => a.email.toLowerCase() === emailLower)) {
          return { success: false, message: 'This email is already registered. Please log in instead.' };
        }

        let newStudentCode = data.studentCode?.trim().toUpperCase();
        if (!newStudentCode) {
          const prefix = getAcademyCodePrefixFromName(data.academyName || 'FA');
          let maxNum = 100;
          const usedCodes = new Set<string>();
          const codeNumRe = new RegExp(`^(?:${prefix}-STU_|FA-STU-)(\\d+)$`, 'i');
          for (const a of accounts) {
            if (a.studentCode) {
              usedCodes.add(a.studentCode.toUpperCase());
              const m = codeNumRe.exec(a.studentCode);
              if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
            }
          }
          let candidateNum = maxNum + 1;
          while (usedCodes.has(`${prefix}-STU_${candidateNum}`)) {
            candidateNum++;
          }
          newStudentCode = `${prefix}-STU_${candidateNum}`;
        }

        const newStudent: UserAccount = {
          id: data.id || `usr-stu-${Date.now()}`,
          name: data.name.trim(),
          email: emailLower,
          mobile: data.mobile.trim(),
          role: 'student',
          status: 'active',
          studentCode: newStudentCode,
          ageOrDob: data.ageOrDob,
          cefrLevel: data.cefrLevel,
          course: data.course,
          batch: data.batchCode || 'B1-Evening',
          xp: 0,
          level: 1,
          streak: 0,
          attendanceRate: 100,
          createdDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        };

        const log: AuditLog = {
          id: `log-${Date.now()}`,
          email: newStudent.email,
          role: 'student',
          action: 'SIGNUP_SUCCESS',
          details: `Student ${newStudent.name} enrolled in ${newStudent.course} (${newStudent.studentCode})`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        set({
          accounts: [...accounts, newStudent],
          currentUser: newStudent,
          auditLogs: [log, ...auditLogs],
        });

        return { success: true, message: 'Registration successful! Welcome to your learning portal.', user: newStudent };
      },

      registerTeacher: (data) => {
        const { accounts, auditLogs } = get();
        const emailLower = data.email.trim().toLowerCase();

        if (accounts.some((a) => a.email.toLowerCase() === emailLower)) {
          return { success: false, message: 'An account with this email address already exists.', status: 'disabled' };
        }

        // Server /api/users validates the invitation code authoritatively; client only requires non-empty input
        if (!data.invitationCode || !data.invitationCode.trim()) {
          return {
            success: false,
            message: 'Please enter the Teacher Invitation Code provided by your academy administration.',
            status: 'disabled',
          };
        }

        const newTeacher: UserAccount = {
          id: data.id || `usr-teach-${Date.now()}`,
          name: data.name.trim(),
          email: emailLower,
          mobile: data.mobile.trim(),
          role: 'teacher',
          status: 'pending_approval', // Strictly pending administrator approval
          teacherCode: data.teacherCode?.trim().toUpperCase() || undefined,
          qualification: data.qualification.trim(),
          experienceYears: data.experienceYears.trim(),
          specialisation: data.specialisation.trim(),
          invitationCodeUsed: data.invitationCode.trim().toUpperCase(),
          createdDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        };

        const log: AuditLog = {
          id: `log-${Date.now()}`,
          email: newTeacher.email,
          role: 'teacher',
          action: 'SIGNUP_PENDING',
          details: `Teacher ${newTeacher.name} applied for faculty role (Pending Super Admin approval)`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        set({
          accounts: [...accounts, newTeacher],
          auditLogs: [log, ...auditLogs],
        });

        return {
          success: true,
          message: 'Teacher application submitted successfully! Your account is currently pending Super Administrator review.',
          status: 'pending_approval',
        };
      },

      registerParent: (data) => {
        const { accounts, auditLogs } = get();
        const emailLower = data.email.trim().toLowerCase();
        const cleanCode = data.studentCode.trim().toUpperCase();

        if (accounts.some((a) => a.email.toLowerCase() === emailLower)) {
          return { success: false, message: 'An account with this email address already exists.' };
        }

        // Verify Student Code exists (either locally or verified by server API)
        const localMatch = accounts.find(
          (a) => a.role === 'student' && a.studentCode?.toUpperCase() === cleanCode
        );
        const verifiedMatch =
          data.verifiedStudent &&
          data.verifiedStudent.studentCode?.toUpperCase() === cleanCode
            ? data.verifiedStudent
            : undefined;
        const matchedStudent = localMatch || verifiedMatch;

        if (!matchedStudent) {
          return {
            success: false,
            message: `No student was found with Student ID "${cleanCode}". Please verify your child's student admission code.`,
          };
        }

        const resolvedCode = (matchedStudent.studentCode || cleanCode).toUpperCase();
        const newParent: UserAccount = {
          id: `usr-parent-${Date.now()}`,
          name: data.name.trim(),
          email: emailLower,
          mobile: data.mobile.trim(),
          role: 'parent',
          status: 'active',
          relationship: data.relationship,
          linkedStudentCodes: [resolvedCode],
          createdDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        };

        const log: AuditLog = {
          id: `log-${Date.now()}`,
          email: newParent.email,
          role: 'parent',
          action: 'CHILD_LINKED',
          details: `Parent ${newParent.name} (${newParent.relationship}) linked to student ${matchedStudent.name} (${resolvedCode})`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        set({
          accounts: [...accounts, newParent],
          currentUser: newParent,
          auditLogs: [log, ...auditLogs],
        });

        return {
          success: true,
          message: `Parent account verified! Successfully linked to ${matchedStudent.name}.`,
          user: newParent,
        };
      },

      approveTeacher: (teacherId) => {
        const { accounts, auditLogs } = get();
        const teacher = accounts.find((a) => a.id === teacherId);
        if (!teacher) return;

        const updated = accounts.map((a) =>
          a.id === teacherId ? { ...a, status: 'active' as AccountStatus } : a
        );

        const log: AuditLog = {
          id: `log-${Date.now()}`,
          email: teacher.email,
          role: 'admin',
          action: 'TEACHER_APPROVED',
          details: `Super Admin approved faculty account for ${teacher.name}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        set({ accounts: updated, auditLogs: [log, ...auditLogs] });
      },

      rejectTeacher: (teacherId) => {
        const { accounts, auditLogs } = get();
        const teacher = accounts.find((a) => a.id === teacherId);
        if (!teacher) return;

        const updated = accounts.map((a) =>
          a.id === teacherId ? { ...a, status: 'disabled' as AccountStatus } : a
        );

        const log: AuditLog = {
          id: `log-${Date.now()}`,
          email: teacher.email,
          role: 'admin',
          action: 'TEACHER_REJECTED',
          details: `Super Admin declined faculty registration for ${teacher.name}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        set({ accounts: updated, auditLogs: [log, ...auditLogs] });
      },

      requestPasswordReset: () => ({
        success: false,
        message: 'Please use the Forgot Password page to request a reset link.',
      }),

      resetPassword: () => ({
        success: false,
        message: 'Please use the password reset link sent to your email.',
      }),

      linkChildToParent: (parentId, studentCode) => {
        const { accounts, auditLogs } = get();
        const cleanCode = studentCode.trim().toUpperCase();

        const student = accounts.find((a) => a.role === 'student' && a.studentCode === cleanCode);
        if (!student) {
          return { success: false, message: `No student record found with code "${cleanCode}".` };
        }

        const updated = accounts.map((a) => {
          if (a.id === parentId) {
            const currentCodes = a.linkedStudentCodes || [];
            if (!currentCodes.includes(cleanCode)) {
              return { ...a, linkedStudentCodes: [...currentCodes, cleanCode] };
            }
          }
          return a;
        });

        const log: AuditLog = {
          id: `log-${Date.now()}`,
          email: student.email,
          role: 'parent',
          action: 'CHILD_LINKED',
          details: `Parent linked additional student ${student.name} (${cleanCode})`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        set({ accounts: updated, auditLogs: [log, ...auditLogs] });
        return { success: true, message: `Successfully linked ${student.name} (${cleanCode}) to your parent account!` };
      },

      removeStudentAccount: (id, email) => set((state) => {
        const emailLower = email?.trim().toLowerCase();
        const keysToAdd = [id];
        if (emailLower) keysToAdd.push(emailLower);

        const isCurrentDeleted =
          state.currentUser &&
          (state.currentUser.id === id ||
            (emailLower && state.currentUser.email.toLowerCase() === emailLower));

        return {
          accounts: state.accounts.filter((a) => {
            if (a.id === id) return false;
            if (emailLower && a.email.toLowerCase() === emailLower) return false;
            return true;
          }),
          currentUser: isCurrentDeleted ? null : state.currentUser,
          deletedAccountKeys: [...new Set([...(state.deletedAccountKeys || []), ...keysToAdd])],
        };
      }),

      syncRemoteAccounts: (remoteUsers, remoteDeletedKeys = []) => set((state) => {
        const mergedDeleted = new Set([
          ...(state.deletedAccountKeys || []).map((k) => k.toLowerCase()),
          ...remoteDeletedKeys.map((k) => k.toLowerCase()),
        ]);

        const existingByEmail = new Map<string, UserAccount>();
        for (const a of state.accounts) {
          if (a.email) existingByEmail.set(a.email.trim().toLowerCase(), a);
        }

        const reconciled: UserAccount[] = [];
        const seenEmails = new Set<string>();
        const seenIds = new Set<string>();

        for (const r of remoteUsers) {
          const emailLower = r.email?.trim().toLowerCase();
          if (!emailLower || !r.name) continue;
          if ((r.id && mergedDeleted.has(r.id.toLowerCase())) || mergedDeleted.has(emailLower)) continue;
          if (seenEmails.has(emailLower) || (r.id && seenIds.has(r.id))) continue;

          seenEmails.add(emailLower);
          if (r.id) seenIds.add(r.id);

          const existing = existingByEmail.get(emailLower);
          const isCurrentUserMatch =
            Boolean(state.currentUser) &&
            (state.currentUser!.email.trim().toLowerCase() === emailLower ||
              (Boolean(r.id) && state.currentUser!.id === r.id));

          reconciled.push({
            id: r.id || existing?.id || `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: r.name,
            email: emailLower,
            mobile: r.mobile ?? existing?.mobile ?? '',
            role: (r.role as UserRole) || existing?.role || 'student',
            status: (r.status as AccountStatus) || existing?.status || 'active',
            avatar: r.avatar ?? existing?.avatar,
            studentCode: r.studentCode ?? existing?.studentCode,
            teacherCode: r.teacherCode ?? existing?.teacherCode,
            batch: r.batch ?? existing?.batch,
            cefrLevel: r.cefrLevel ?? existing?.cefrLevel,
            course: r.course ?? existing?.course,
            xp: r.xp ?? existing?.xp,
            level: r.level ?? existing?.level,
            streak: r.streak ?? existing?.streak,
            attendanceRate: r.attendanceRate ?? existing?.attendanceRate,
            courseDurationMonths: r.courseDurationMonths ?? existing?.courseDurationMonths,
            enrolledAt: r.enrolledAt ?? existing?.enrolledAt,
            certificateReleased: r.certificateReleased ?? existing?.certificateReleased,
            certificateReleasedBy: r.certificateReleasedBy ?? existing?.certificateReleasedBy,
            certificateReleasedAt: r.certificateReleasedAt ?? existing?.certificateReleasedAt,
            qualification: r.qualification ?? existing?.qualification,
            experienceYears: r.experienceYears ?? existing?.experienceYears,
            specialisation: r.specialisation ?? existing?.specialisation,
            invitationCodeUsed: r.invitationCodeUsed ?? existing?.invitationCodeUsed,
            relationship: r.relationship ?? existing?.relationship,
            linkedStudentCodes: r.linkedStudentCodes ?? existing?.linkedStudentCodes,
            academyId:
              r.academyId ??
              existing?.academyId ??
              (isCurrentUserMatch ? state.currentUser?.academyId : undefined),
            academySlug:
              r.academySlug ??
              existing?.academySlug ??
              (isCurrentUserMatch ? state.currentUser?.academySlug : undefined),
            createdDate:
              r.createdDate ||
              existing?.createdDate ||
              new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          });
        }

        const DEFAULT_ACADEMY_UUID = '00000000-0000-4000-8000-000000000001';
        let nextCurrentUser = state.currentUser;
        if (nextCurrentUser) {
          const currEmail = nextCurrentUser.email.trim().toLowerCase();
          if (mergedDeleted.has(nextCurrentUser.id.toLowerCase()) || mergedDeleted.has(currEmail)) {
            nextCurrentUser = null;
          } else {
            const matched = reconciled.find(
              (u) => u.email.toLowerCase() === currEmail || u.id === nextCurrentUser!.id
            );
            if (matched) {
              const curHasNonDefault =
                Boolean(nextCurrentUser.academyId) &&
                nextCurrentUser.academyId !== DEFAULT_ACADEMY_UUID;
              const incomingIsDefault =
                !matched.academyId ||
                matched.academyId === DEFAULT_ACADEMY_UUID ||
                matched.academySlug === 'fuzion-academy';

              nextCurrentUser = {
                ...matched,
                // Never allow a stale/default fallback response to downgrade a non-default academy session to Fuzion
                academyId:
                  curHasNonDefault && incomingIsDefault
                    ? nextCurrentUser.academyId
                    : matched.academyId || nextCurrentUser.academyId,
                academySlug:
                  curHasNonDefault && incomingIsDefault
                    ? nextCurrentUser.academySlug
                    : matched.academySlug || nextCurrentUser.academySlug,
              };
            }
          }
        }

        return {
          accounts: reconciled,
          accountsHydrated: true,
          currentUser: nextCurrentUser,
          deletedAccountKeys: Array.from(mergedDeleted),
        };
      }),

      applyRemoteAccountDeletions: (deletedKeys) => set((state) => {
        if (!deletedKeys || deletedKeys.length === 0) return state;
        const delSet = new Set(deletedKeys.map((k) => k.toLowerCase()));
        return {
          accounts: state.accounts.filter((a) => {
            const e = a.email.trim().toLowerCase();
            return !delSet.has(a.id.toLowerCase()) && !delSet.has(e);
          }),
          deletedAccountKeys: [...new Set([...(state.deletedAccountKeys || []), ...deletedKeys])],
        };
      }),
    }),
    {
      name: 'fuzion-auth-storage',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined'
          ? window.sessionStorage
          : ({
              getItem: () => null,
              setItem: () => {},
              removeItem: () => {},
            } as unknown as Storage)
      ),
      partialize: (state) => ({
        currentUser: state.currentUser,
      }),
    }
  )
);
