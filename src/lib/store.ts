import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { StudyMaterial } from '@/lib/materialsData';
import { GameItem } from '@/lib/gamesData';

export type UserRole = 'student' | 'teacher' | 'parent' | 'admin';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  mode: 'online' | 'offline' | 'hybrid';
  timing?: string;
  createdAt: string;
  read: boolean;
}

export interface FeePaymentRecord {
  id: string;
  title: string;
  amount: string;
  date: string;
  method?: string;
  status: 'Paid' | 'Unpaid';
}

export interface StudentRecord {
  id: string;
  name: string;
  batch: string;
  attendance: number;
  testMarks: string;
  xp: number;
  remarks: string;
  status?: 'Active' | 'Pending' | 'Approved';
  avatar?: string;
  email?: string;
  phone?: string;
  studentCode?: string;
  cefrLevel?: string;
  feeStatus?: 'Paid' | 'Unpaid' | 'Partial';
  feeHistory?: FeePaymentRecord[];
  createdDate?: string;
  courseDurationMonths?: 3 | 6 | 12;
  enrolledAt?: string;
  certificateReleased?: boolean;
  certificateReleasedBy?: string;
  certificateReleasedAt?: string;
}

function deduplicateStudentRecords(list: StudentRecord[]): StudentRecord[] {
  const seenEmails = new Set<string>();
  const seenNames = new Set<string>();
  const result: StudentRecord[] = [];

  // Prioritize records with graded marks or primary IDs first
  const sorted = [...list].sort((a, b) => {
    const aScore = (a.testMarks && a.testMarks !== 'Pending' ? 2 : 0) + (a.id.startsWith('std-') ? 1 : 0);
    const bScore = (b.testMarks && b.testMarks !== 'Pending' ? 2 : 0) + (b.id.startsWith('std-') ? 1 : 0);
    return bScore - aScore;
  });

  for (const s of sorted) {
    const emailKey = s.email?.trim().toLowerCase();
    const nameKey = s.name?.trim().toLowerCase();
    if (emailKey && seenEmails.has(emailKey)) continue;
    if (nameKey && (nameKey === 'rahul sharma' || nameKey === 'priya singh') && seenNames.has(nameKey)) continue;

    if (emailKey) seenEmails.add(emailKey);
    if (nameKey) seenNames.add(nameKey);
    result.push({ ...s, status: s.status || 'Active' });
  }
  return result;
}

export interface SpeakingAssessmentRecord {
  id: string;
  promptTitle: string;
  category: string;
  transcript: string;
  overallScore: number;
  ieltsBand?: number;
  cefrLevel?: string;
  fluencyScore: number;
  grammarScore: number;
  vocabScore: number;
  pronunciationScore: number;
  wordCount: number;
  wpm: number;
  date: string;
  strengths: string[];
  weaknesses?: string[];
  corrections: { original: string; corrected: string; grammarRule?: string; explanation: string }[];
  vocabularyUpgrades?: { used: string; betterAlternative: string; contextExample?: string }[];
  pronunciationNotes?: { word: string; phonetic?: string; coachingTip: string }[];
  fillerAnalysis?: { count: number; detected: string[]; impact?: string };
  teacherAdvice?: string;
}

export interface AppState {
  currentRole: UserRole;
  activeTab: 'dashboard' | 'games' | 'speaking' | 'leaderboard' | 'profile' | 'materials' | 'faculty' | 'online-classes' | 'recorded-classes' | 'activities';
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setTheme: (theme: 'light' | 'dark') => void;
  
  // Student Profile Info
  studentName: string;
  studentLevel: number;
  studentBatch: string;
  studentCefr: string;
  studentXp: number;
  studentStreak: number;
  studentAttendance: number;
  
  // Active Game Player Modal
  activePlayingGame: { id: string; title: string; filePath: string; xpReward: number } | null;
  certificateModalOpen: boolean;

  // Management Hub data
  students: StudentRecord[];
  studentsHydrated: boolean;
  speakingHistory: SpeakingAssessmentRecord[];
  
  // Homework & Assignments
  homeworks: { id: string; title: string; batch: string; dueDate: string; completed: boolean }[];
  
  // Custom Uploaded Materials & Games
  customMaterials: StudyMaterial[];
  customGames: GameItem[];
  deletedMaterialIds: string[];
  deletedGameIds: string[];
  deletedStudentKeys: string[];
  
  // Actions
  setRole: (role: UserRole) => void;
  setActiveTab: (tab: AppState['activeTab']) => void;
  addXp: (amount: number) => void;
  openGame: (game: { id: string; title: string; filePath: string; xpReward: number }) => void;
  closeGame: () => void;
  setCertificateModalOpen: (open: boolean) => void;
  
  // Game & Material Upload Actions
  addMaterial: (material: StudyMaterial) => void;
  deleteMaterial: (id: string) => void;
  updateMaterial: (id: string, updated: Partial<StudyMaterial>) => void;
  addGame: (game: GameItem) => void;
  deleteGame: (id: string) => void;
  updateGame: (id: string, updated: Partial<GameItem>) => void;
  applyRemoteGameDeletions: (deletedIds: string[]) => void;
  
  // Student Management Actions
  addStudent: (student: Omit<StudentRecord, 'id'> & { id?: string }) => void;
  updateStudent: (id: string, updates: Partial<StudentRecord>) => void;
  deleteStudent: (id: string) => void;
  reconcileStudentsFromServer: (
    remoteStudents: Array<{
      id: string;
      name: string;
      email?: string;
      mobile?: string;
      phone?: string;
      studentCode?: string;
      batch?: string;
      cefrLevel?: string;
      xp?: number;
      attendanceRate?: number;
      attendance?: number;
      testMarks?: string;
      remarks?: string;
      status?: string;
      feeStatus?: 'Paid' | 'Unpaid' | 'Partial';
      feeHistory?: FeePaymentRecord[];
      createdDate?: string;
      courseDurationMonths?: 3 | 6 | 12;
      enrolledAt?: string;
      certificateReleased?: boolean;
      certificateReleasedBy?: string;
      certificateReleasedAt?: string;
    }>,
    remoteDeletedKeys?: string[]
  ) => void;
  syncEnrolledStudents: (
    enrolled: Array<{
      id: string;
      name: string;
      email?: string;
      mobile?: string;
      phone?: string;
      studentCode?: string;
      batch?: string;
      cefrLevel?: string;
      xp?: number;
      attendanceRate?: number;
      attendance?: number;
      testMarks?: string;
      remarks?: string;
      status?: string;
      feeStatus?: 'Paid' | 'Unpaid' | 'Partial';
      feeHistory?: FeePaymentRecord[];
      createdDate?: string;
      courseDurationMonths?: 3 | 6 | 12;
      enrolledAt?: string;
      certificateReleased?: boolean;
      certificateReleasedBy?: string;
      certificateReleasedAt?: string;
    }>,
    remoteDeletedKeys?: string[]
  ) => void;
  applyRemoteStudentDeletions: (deletedKeys: string[]) => void;
  
  // Speaking Assessments
  saveSpeakingAssessment: (assessment: Omit<SpeakingAssessmentRecord, 'id' | 'date'>) => void;
  
  // Homework Management
  addHomework: (hw: { title: string; batch: string; dueDate: string }) => void;
  toggleHomework: (id: string) => void;

  // Notifications & Batch Updates
  notifications: NotificationItem[];
  addNotification: (item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;

  // Session Cleanup
  clearSessionState: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      currentRole: 'student',
      activeTab: 'dashboard',
      theme: 'light',
      toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      setTheme: (theme) => set({ theme }),

      // Rahul Sharma (From the screenshot)
      studentName: 'Rahul Sharma',
      studentLevel: 4,
      studentBatch: 'B1-Evening',
      studentCefr: 'B1 Intermediate',
      studentXp: 420,
      studentStreak: 7,
      studentAttendance: 0,

      activePlayingGame: null,
      certificateModalOpen: false,
      customMaterials: [],
      customGames: [],
      deletedMaterialIds: [],
      deletedGameIds: [],
      deletedStudentKeys: [],

      // Live student roster hydrated strictly from cloud /api/students (never pre-seeded with mock students)
      students: [],
      studentsHydrated: false,

      speakingHistory: [
        {
          id: 'spk-1',
          promptTitle: 'Introduce yourself and talk about your career goals.',
          category: 'INTERVIEW',
          transcript: "Hello, my name is Rahul Sharma. I have graduated with a degree in computer applications and currently work as a junior analyst. My long-term goal is to lead international product teams. I want to polish my English speaking skills so I can communicate confidently with global stakeholders and deliver persuasive presentations without hesitation.",
          overallScore: 88,
          fluencyScore: 86,
          grammarScore: 90,
          vocabScore: 89,
          pronunciationScore: 87,
          wordCount: 68,
          wpm: 125,
          date: 'Yesterday at 5:30 PM',
          strengths: ['Clear articulate delivery', 'Excellent use of professional vocabulary like "stakeholders" and "persuasive"'],
          corrections: [
            { original: 'graduated with a degree', corrected: 'graduated with a degree in / hold a degree in', explanation: 'Natural phrasing enhancement' }
          ]
        }
      ],

      homeworks: [
        { id: 'hw-1', title: 'Complete Verb Voltage Level 3 (50 Questions)', batch: 'B1-Evening', dueDate: 'Nov 6, 2026', completed: false },
        { id: 'hw-2', title: 'Record 2-Minute Speech: Restaurant Roleplay', batch: 'B1-Evening', dueDate: 'Nov 7, 2026', completed: true },
        { id: 'hw-3', title: 'Read PDF: B1-B2 The Great Debate (Pages 1-4)', batch: 'B1-Evening', dueDate: 'Nov 9, 2026', completed: false },
      ],

      notifications: [
        {
          id: 'notif-online-1',
          title: 'New Online Spoken English & IELTS Batch (B1–B2)',
          message: 'Live interactive online classes starting Monday. Includes daily speaking drills, AI evaluation & 200+ games access.',
          mode: 'online',
          timing: 'Mon–Fri • 7:00 PM – 8:00 PM IST',
          createdAt: 'Today',
          read: false,
        },
        {
          id: 'notif-offline-1',
          title: 'New Offline Classroom Batch — Pratap Vihar',
          message: 'Admissions open for Morning & Evening classroom batches at Sector-11, Pratap Vihar, Ghaziabad. Limited 12 seats.',
          mode: 'offline',
          timing: '10:00 AM & 5:30 PM • Ghaziabad Center',
          createdAt: 'Today',
          read: false,
        },
        {
          id: 'notif-hybrid-1',
          title: 'Weekend Fluency & Group Discussion Club',
          message: 'Special roleplay, debate & interview prep workshop available both in-center (Offline) and via Zoom (Online).',
          mode: 'hybrid',
          timing: 'Saturday • 11:00 AM IST',
          createdAt: 'Yesterday',
          read: false,
        },
      ],

      setRole: (role) => set({
        currentRole: role,
        activeTab: role === 'teacher' ? 'faculty' : 'dashboard'
      }),

      setActiveTab: (tab) => set({ activeTab: tab }),

      addXp: (amount) => set((state) => {
        const newXp = state.studentXp + amount;
        const newLevel = Math.max(1, Math.floor(Math.max(0, newXp) / 150) + 1);
        return { studentXp: newXp, studentLevel: newLevel };
      }),

      openGame: (game) => set({ activePlayingGame: game }),
      closeGame: () => set({ activePlayingGame: null }),
      setCertificateModalOpen: (open) => set({ certificateModalOpen: open }),

      addStudent: (studentData) => set((state) => ({
        students: [
          ...state.students,
          {
            ...studentData,
            id: studentData.id || `std-${Date.now()}`,
          }
        ]
      })),

      updateStudent: (id, updates) => set((state) => ({
        students: state.students.map((s) => s.id === id ? { ...s, ...updates } : s)
      })),

      deleteStudent: (id) => set((state) => {
        const target = state.students.find((s) => s.id === id);
        const keysToAdd = [id];
        if (target?.email) keysToAdd.push(target.email.toLowerCase());
        return {
          students: state.students.filter((s) => s.id !== id),
          deletedStudentKeys: [...new Set([...(state.deletedStudentKeys || []), ...keysToAdd])],
        };
      }),

      reconcileStudentsFromServer: (remoteStudents, remoteDeletedKeys = []) => set((state) => {
        const mergedDeleted = new Set([
          ...(state.deletedStudentKeys || []).map((k) => k.toLowerCase()),
          ...remoteDeletedKeys.map((k) => k.toLowerCase()),
        ]);

        const existingById = new Map<string, StudentRecord>();
        const existingByEmail = new Map<string, StudentRecord>();
        for (const s of state.students) {
          existingById.set(s.id, s);
          if (s.email) existingByEmail.set(s.email.trim().toLowerCase(), s);
        }

        const reconciled: StudentRecord[] = [];
        const seenIds = new Set<string>();
        const seenEmails = new Set<string>();

        for (const u of remoteStudents) {
          const emailLower = u.email?.trim().toLowerCase();
          if (mergedDeleted.has(u.id.toLowerCase()) || (emailLower && mergedDeleted.has(emailLower))) {
            continue;
          }
          if (seenIds.has(u.id) || (emailLower && seenEmails.has(emailLower))) {
            continue;
          }

          seenIds.add(u.id);
          if (emailLower) seenEmails.add(emailLower);

          const existing = existingById.get(u.id) || (emailLower ? existingByEmail.get(emailLower) : undefined);

          const normalizedStatus: 'Active' | 'Pending' | 'Approved' =
            u.status === 'pending_approval' || u.status === 'Pending'
              ? 'Pending'
              : u.status === 'Approved'
              ? 'Approved'
              : 'Active';

          reconciled.push({
            id: u.id,
            name: u.name,
            email: emailLower || existing?.email,
            phone: u.phone ?? u.mobile ?? existing?.phone,
            studentCode: u.studentCode ?? existing?.studentCode,
            batch: u.batch || existing?.batch || 'B1-Evening',
            attendance: u.attendance ?? u.attendanceRate ?? existing?.attendance ?? 0,
            testMarks: u.testMarks ?? existing?.testMarks ?? 'Pending',
            xp: u.xp ?? existing?.xp ?? 0,
            status: normalizedStatus,
            cefrLevel: u.cefrLevel || existing?.cefrLevel || 'B1 Intermediate',
            remarks: u.remarks ?? existing?.remarks ?? 'Newly enrolled student. Ready for interactive speaking & grammar drills.',
            feeStatus: u.feeStatus ?? existing?.feeStatus ?? 'Unpaid',
            feeHistory: Array.isArray(u.feeHistory) ? u.feeHistory : existing?.feeHistory ?? [],
            createdDate: u.createdDate ?? existing?.createdDate,
            courseDurationMonths: u.courseDurationMonths ?? existing?.courseDurationMonths ?? 3,
            enrolledAt: u.enrolledAt ?? existing?.enrolledAt,
            certificateReleased: u.certificateReleased ?? existing?.certificateReleased ?? false,
            certificateReleasedBy: u.certificateReleasedBy ?? existing?.certificateReleasedBy,
            certificateReleasedAt: u.certificateReleasedAt ?? existing?.certificateReleasedAt,
          });
        }

        return {
          students: deduplicateStudentRecords(reconciled),
          studentsHydrated: true,
          deletedStudentKeys: Array.from(mergedDeleted),
        };
      }),

      syncEnrolledStudents: (enrolled, remoteDeletedKeys = []) => {
        get().reconcileStudentsFromServer(enrolled, remoteDeletedKeys);
      },

      applyRemoteStudentDeletions: (deletedKeys) => set((state) => {
        if (!deletedKeys || deletedKeys.length === 0) return state;
        const delSet = new Set(deletedKeys.map((k) => k.toLowerCase()));
        return {
          students: state.students.filter((s) => {
            const e = s.email?.trim().toLowerCase();
            return !delSet.has(s.id.toLowerCase()) && !(e && delSet.has(e));
          }),
          deletedStudentKeys: [...new Set([...(state.deletedStudentKeys || []), ...deletedKeys])],
        };
      }),

      saveSpeakingAssessment: (assessment) => set((state) => ({
        speakingHistory: [
          {
            ...assessment,
            id: `spk-${Date.now()}`,
            date: 'Just now',
          },
          ...state.speakingHistory
        ],
        studentXp: state.studentXp + 60,
      })),

      addHomework: (hw) => set((state) => ({
        homeworks: [
          { ...hw, id: `hw-${Date.now()}`, completed: false },
          ...state.homeworks
        ]
      })),

      toggleHomework: (id) => set((state) => ({
        homeworks: state.homeworks.map((h) => h.id === id ? { ...h, completed: !h.completed } : h)
      })),

      addMaterial: (material) => set((state) => ({
        customMaterials: [material, ...(state.customMaterials || []).filter((m) => m.id !== material.id)],
        deletedMaterialIds: (state.deletedMaterialIds || []).filter((id) => id !== material.id),
      })),

      deleteMaterial: (id) => set((state) => ({
        customMaterials: (state.customMaterials || []).filter((m) => m.id !== id),
        deletedMaterialIds: [...new Set([...(state.deletedMaterialIds || []), id])],
      })),

      updateMaterial: (id, updated) => set((state) => ({
        customMaterials: (state.customMaterials || []).map((m) => m.id === id ? { ...m, ...updated } : m),
      })),

      addGame: (game) => set((state) => ({
        customGames: [game, ...(state.customGames || []).filter((g) => g.id !== game.id)],
        deletedGameIds: (state.deletedGameIds || []).filter((id) => id !== game.id),
      })),

      deleteGame: (id) => set((state) => ({
        customGames: (state.customGames || []).filter((g) => g.id !== id),
        deletedGameIds: [...new Set([...(state.deletedGameIds || []), id])],
      })),

      updateGame: (id, updated) => set((state) => {
        const list = state.customGames || [];
        const exists = list.some((g) => g.id === id);
        return {
          customGames: exists
            ? list.map((g) => (g.id === id ? { ...g, ...updated } : g))
            : [{ ...(updated as GameItem), id }, ...list],
          deletedGameIds: (state.deletedGameIds || []).filter((gid) => gid !== id),
        };
      }),

      applyRemoteGameDeletions: (deletedIds) => set((state) => {
        if (!deletedIds || deletedIds.length === 0) return state;
        const delSet = new Set(deletedIds);
        return {
          customGames: (state.customGames || []).filter((g) => !delSet.has(g.id)),
          deletedGameIds: [...new Set([...(state.deletedGameIds || []), ...deletedIds])],
        };
      }),

      addNotification: (item) => set((state) => ({
        notifications: [
          {
            ...item,
            id: `notif-${Date.now()}`,
            createdAt: 'Just now',
            read: false,
          },
          ...(state.notifications || []),
        ],
      })),

      markNotificationRead: (id) => set((state) => ({
        notifications: (state.notifications || []).map((n) =>
          n.id === id ? { ...n, read: true } : n
        ),
      })),

      markAllNotificationsRead: () => set((state) => ({
        notifications: (state.notifications || []).map((n) => ({ ...n, read: true })),
      })),

      deleteNotification: (id) => set((state) => ({
        notifications: (state.notifications || []).filter((n) => n.id !== id),
      })),

      clearSessionState: () => set({
        currentRole: 'student',
        studentName: '',
        activeTab: 'dashboard',
        activePlayingGame: null,
        certificateModalOpen: false,
        speakingHistory: [],
        customMaterials: [],
        customGames: [],
        students: [],
        studentsHydrated: false,
        deletedStudentKeys: [],
      }),
    }),
    {
      name: 'fuzion-academy-storage',
      partialize: (state) => ({
        theme: state.theme,
      }),
    }
  )
);
