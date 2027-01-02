'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { useModalEscape } from '@/lib/useModalEscape';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import GoogleBusinessCard from '@/components/GoogleBusinessCard';
import ShareAchievementModal from '@/components/ShareAchievementModal';
import {
  BentoBarChartCard,
  BentoTaskListCard,
  type BentoBarChartDatum,
  type BentoBarChartRange,
  type BentoTaskListItem,
} from '@/components/ui/BentoDashboardWidgets';
import {
  CalmlyGoalCard,
  CalmlyHeroBanner,
  CalmlyProgressRingCard,
  CalmlyQuickActionsCard,
  CalmlyRecommendedCard,
  CalmlyResourcesGrid,
  CalmlyUpcomingQuoteCard,
  CalmlyXpStreakCard,
  type CalmlyQuickActionItem,
  type CalmlyResourceCardItem,
  type CalmlyUpcomingItem,
  type CalmlyWeekDayStatus,
} from '@/components/ui/CalmlyStudentWidgets';
import { GAMES_CATALOG } from '@/lib/gamesData';
import { STUDY_MATERIALS, type StudyMaterial } from '@/lib/materialsData';
import { devWarn } from '@/lib/devLog';
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  FileText,
  Gamepad2,
  MessageCircle,
  Mic,
  Phone,
  PlayCircle,
  Receipt,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Trophy,
  Video,
  X,
} from 'lucide-react';

const DAILY_GOALS_STORAGE_KEY = 'sys_student_daily_goals';

const SAFE_WATERMARK_POSITIONS: ReadonlyArray<React.CSSProperties> = [
  { top: '8%', left: '5%' },
  { top: '10%', right: '6%' },
  { top: '26%', right: '8%' },
  { bottom: '20%', left: '6%' },
  { bottom: '22%', right: '7%' },
  { top: '42%', left: '6%' },
  { top: '18%', left: '34%' },
  { bottom: '28%', left: '36%' },
];

const FLUENCY_QUOTES: readonly string[] = [
  'Fluency comes from daily practice, not perfection.',
  'Speak a little every day — confidence follows consistency.',
  'Every sentence you try today makes tomorrow easier.',
  'Progress beats hesitation. Start with one short drill.',
  'Small daily habits build strong English speaking skills.',
];

const ACADEMIC_QUOTES: readonly string[] = [
  'Mastery comes from focused daily study, not last-minute cramming.',
  'Consistent revision turns hard chapters into easy marks.',
  'Every concept you practice today builds confidence for exam day.',
  'Progress beats perfection. Finish one focused session today.',
  'Small daily study habits create extraordinary results.',
];

interface DailyGoalsConfig {
  speakingMinutes: number;
  gamesTarget: number;
}

interface RealAttendanceSummary {
  presentDays: number;
  absentDays: number;
  lateDays: number;
  totalDays: number;
  attendanceRate: number | null;
}

const DEFAULT_DAILY_GOALS: DailyGoalsConfig = {
  speakingMinutes: 30,
  gamesTarget: 5,
};

function getIstDateKey(d: Date): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

interface LiveQuizItem {
  id: string;
  title?: string;
  batch?: string;
  questions?: unknown[];
  dueDate?: string;
}

interface LiveHomeworkItem {
  id: string;
  title: string;
  dueDate?: string;
  completed?: boolean;
  status?: string;
  attachmentUrl?: string;
  attachmentTitle?: string;
  attachmentFileName?: string;
  materialId?: string;
}

function getSafePdfEmbedUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/api/pdf') || url.startsWith('https://')) {
    return url.includes('#') ? url : `${url}#view=FitH&navpanes=0`;
  }
  return '';
}

function getSafePdfOpenUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/api/pdf') || url.startsWith('https://')) {
    return url;
  }
  return '';
}

interface StudentActivitySnapshot {
  totalTimeSeconds: number;
  todayTimeSeconds: number;
  gamesPlayedCount: number;
  recentGames: Array<{
    gameId: string;
    gameTitle: string;
    xpEarned: number;
    playedAt: string;
    playedAtIso?: string;
    claimed?: boolean;
  }>;
  quizzesSolvedCount: number;
  avgQuizScorePct: number;
  quizAttempts: Array<{
    id: string;
    quizTitle: string;
    score: number;
    total: number;
    percentage: number;
    completedAt: string;
    completedAtIso?: string;
  }>;
}

interface UpcomingOnlineClass {
  id: string;
  provider: 'google_meet' | 'zoom';
  title: string;
  startTime: string;
  endTime: string;
  joinUrl: string;
  status: 'scheduled' | 'live' | 'ended' | 'cancelled';
  teacherName: string;
  sharedViaBatch?: string;
}

interface FeeReminderItem {
  id: string;
  title: string;
  message: string;
  feeStatus: 'Unpaid' | 'Partial';
  sentBy: string;
  sentAt: string;
}

function parseFlexibleDate(iso?: string, label?: string, now = new Date()): Date | null {
  if (iso) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (label) {
    const lower = label.toLowerCase();
    if (lower.includes('just now') || lower.includes('today')) {
      return new Date(now);
    }
    if (lower.includes('yesterday')) {
      return new Date(now.getTime() - 86_400_000);
    }
    const withYear = new Date(`${label} ${now.getFullYear()}`);
    if (!Number.isNaN(withYear.getTime())) return withYear;
    const raw = new Date(label);
    if (!Number.isNaN(raw.getTime())) return raw;
  }
  return null;
}

function toDayStartMs(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export default function DashboardTab() {
  const {
    studentName,
    studentLevel,
    studentBatch,
    studentCefr,
    studentXp,
    studentStreak,
    setActiveTab,
    homeworks,
    toggleHomework,
    speakingHistory,
  } = useAppStore();
  const { currentUser } = useAuthStore();
  const brand = useTenantBranding();

  const isEnglishAcademy = brand.academyCategory !== 'general';
  const isStudentUser = currentUser?.role === 'student';
  const displayName = (isStudentUser ? currentUser?.name : undefined) || studentName;
  const displayLevel = (isStudentUser ? currentUser?.level : undefined) ?? studentLevel;
  const displayBatch = (isStudentUser ? currentUser?.batch : undefined) || studentBatch;
  const displayCefr = (isStudentUser ? currentUser?.cefrLevel : undefined) || studentCefr;
  const displayXp = (isStudentUser ? currentUser?.xp : undefined) ?? studentXp;
  const displayStreak = (isStudentUser ? currentUser?.streak : undefined) ?? studentStreak;

  const firstName = (displayName || 'Student').trim().split(/\s+/)[0] || 'Student';
  const [attendanceSummary, setAttendanceSummary] = useState<RealAttendanceSummary | null>(null);
  const [unsentStudySeconds, setUnsentStudySeconds] = useState<number>(0);

  const canOpenSpeaking =
    FEATURE_FLAGS.SPEAKING_LAB_ENABLED && brand.features.aiSpeakingCoach;
  const canViewSharedEslGames =
    brand.academyCategory !== 'general' && brand.features.gamesLibrary;
  const canUploadHtmlGames = brand.features.htmlGameUploader;
  const hasGamesArcade = canViewSharedEslGames || canUploadHtmlGames;
  const canOpenGames = hasGamesArcade;
  const canOpenOnlineClasses =
    FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && brand.features.onlineClasses;
  const canViewSharedEnglishPdfs =
    brand.academyCategory !== 'general' && brand.features.sharedPdfLibrary;
  const canUploadPdfs = brand.features.pdfUploader;
  const hasStudyLibrary = canViewSharedEnglishPdfs || canUploadPdfs;
  const fallbackStudyTab = hasStudyLibrary ? 'materials' : 'leaderboard';

  const nonStudentPortalHref =
    currentUser?.role === 'admin'
      ? '/admin/dashboard'
      : currentUser?.role === 'teacher'
        ? '/teacher/dashboard'
        : currentUser?.role === 'parent'
          ? '/parent/dashboard'
          : null;

  const [liveQuizzes, setLiveQuizzes] = useState<LiveQuizItem[]>([]);
  const [liveHomeworks, setLiveHomeworks] = useState<LiveHomeworkItem[]>([]);
  const [hwLoaded, setHwLoaded] = useState(false);
  const [cloudMaterials, setCloudMaterials] = useState<StudyMaterial[]>([]);
  const [viewingHomeworkPdf, setViewingHomeworkPdf] = useState<LiveHomeworkItem | null>(null);
  const [hwWatermarkPosIdx, setHwWatermarkPosIdx] = useState(0);

  const isViewingHwPdfWatermarked = useMemo(() => {
    if (!viewingHomeworkPdf) return false;
    const match = cloudMaterials.find(
      (m) =>
        (viewingHomeworkPdf.materialId && m.id === viewingHomeworkPdf.materialId) ||
        (viewingHomeworkPdf.attachmentUrl && m.filePath === viewingHomeworkPdf.attachmentUrl)
    );
    return Boolean(match?.watermarkEnabled);
  }, [viewingHomeworkPdf, cloudMaterials]);

  const hwWatermarkText = useMemo(() => {
    if (!isViewingHwPdfWatermarked || !isStudentUser || !currentUser) return '';
    const label = [currentUser.name, currentUser.studentCode || currentUser.email]
      .filter(Boolean)
      .join(' • ');
    return label.trim();
  }, [isViewingHwPdfWatermarked, isStudentUser, currentUser]);

  useEffect(() => {
    if (!hwWatermarkText) return;
    const timer = window.setInterval(() => {
      setHwWatermarkPosIdx((prev) => {
        const jump = 1 + Math.floor(Math.random() * (SAFE_WATERMARK_POSITIONS.length - 1));
        return (prev + jump) % SAFE_WATERMARK_POSITIONS.length;
      });
    }, 25000);
    return () => window.clearInterval(timer);
  }, [hwWatermarkText]);

  const hwWatermarkStyle =
    SAFE_WATERMARK_POSITIONS[hwWatermarkPosIdx % SAFE_WATERMARK_POSITIONS.length] ||
    SAFE_WATERMARK_POSITIONS[0];

  useModalEscape(Boolean(viewingHomeworkPdf), () => setViewingHomeworkPdf(null));

  useEffect(() => {
    if (!viewingHomeworkPdf) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [viewingHomeworkPdf]);

  const handleOpenHomeworkPdf = (hw: LiveHomeworkItem) => {
    if (!getSafePdfOpenUrl(hw.attachmentUrl)) return;
    setViewingHomeworkPdf(hw);
    if (currentUser?.role === 'student' && hw.materialId) {
      fetch('/api/materials/read-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ materialId: hw.materialId }),
      }).catch(() => {});
    }
  };

  const [studentActivity, setStudentActivity] = useState<StudentActivitySnapshot | null>(() => {
    if (typeof window === 'undefined' || !currentUser || currentUser.role !== 'student') {
      return null;
    }
    try {
      const raw = window.sessionStorage.getItem('fuzion_latest_student_activity');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const userKey = currentUser.studentCode || currentUser.email || currentUser.id;
      if (parsed?.userKey && parsed.userKey === userKey && parsed.activity) {
        return parsed.activity as StudentActivitySnapshot;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [greeting, setGreeting] = useState('Welcome back');
  const [dailyQuote, setDailyQuote] = useState(FLUENCY_QUOTES[0]);
  const [dailyGoals, setDailyGoals] = useState<DailyGoalsConfig>(DEFAULT_DAILY_GOALS);
  const [goalsModalOpen, setGoalsModalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState<DailyGoalsConfig>(DEFAULT_DAILY_GOALS);

  useEffect(() => {
    const now = new Date();
    const hour = now.getHours();
    setGreeting(hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening');
    const startOfYear = new Date(now.getFullYear(), 0, 0).getTime();
    const dayOfYear = Math.max(0, Math.floor((now.getTime() - startOfYear) / 86_400_000));
    const pool = isEnglishAcademy ? FLUENCY_QUOTES : ACADEMIC_QUOTES;
    setDailyQuote(pool[dayOfYear % pool.length]);

    try {
      const saved = window.localStorage.getItem(DAILY_GOALS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<DailyGoalsConfig>;
        const speakingMinutes = Math.min(
          120,
          Math.max(5, Number(parsed.speakingMinutes) || DEFAULT_DAILY_GOALS.speakingMinutes)
        );
        const gamesTarget = Math.min(
          20,
          Math.max(1, Number(parsed.gamesTarget) || DEFAULT_DAILY_GOALS.gamesTarget)
        );
        setDailyGoals({ speakingMinutes, gamesTarget });
        setGoalDraft({ speakingMinutes, gamesTarget });
      }
    } catch {
      // ignore storage errors
    }
  }, [isEnglishAcademy]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'student') {
      setAttendanceSummary(null);
      return;
    }
    let active = true;
    const loadAttendance = () => {
      fetch(`/api/attendance?t=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'include',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data?.summary) return;
          setAttendanceSummary(data.summary as RealAttendanceSummary);
        })
        .catch(() => {});
    };
    loadAttendance();
    const onFocus = () => loadAttendance();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
    };
  }, [currentUser]);

  useEffect(() => {
    const onUnsent = (e: Event) => {
      const val = Number((e as CustomEvent).detail) || 0;
      setUnsentStudySeconds(Math.max(0, val));
    };
    window.addEventListener('fuzion-unsent-seconds', onUnsent);
    return () => window.removeEventListener('fuzion-unsent-seconds', onUnsent);
  }, []);

  const handleSaveGoals = (e: React.FormEvent) => {
    e.preventDefault();
    const next: DailyGoalsConfig = {
      speakingMinutes: Math.min(120, Math.max(5, Math.round(Number(goalDraft.speakingMinutes) || 30))),
      gamesTarget: Math.min(20, Math.max(1, Math.round(Number(goalDraft.gamesTarget) || 5))),
    };
    setDailyGoals(next);
    setGoalDraft(next);
    setGoalsModalOpen(false);
    try {
      window.localStorage.setItem(DAILY_GOALS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const scrollToHomeworkSection = () => {
    const el = document.getElementById('student-homework-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (hasStudyLibrary) {
      setActiveTab('materials');
    }
  };

  const [feeReminder, setFeeReminder] = useState<FeeReminderItem | null>(null);
  const [dismissedReminderIds, setDismissedReminderIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('fuzion_dismissed_fee_reminders');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [upcomingClasses, setUpcomingClasses] = useState<UpcomingOnlineClass[]>([]);
  const [upcomingActivities, setUpcomingActivities] = useState<
    Array<{ id: string; title: string; eventDate: string; activityType: string; status: string }>
  >([]);

  const studentIdentityKey = currentUser?.studentCode || currentUser?.email || '';

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'student' || !hasStudyLibrary) {
      setCloudMaterials([]);
      return;
    }
    let active = true;
    fetch('/api/materials', { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.materials && Array.isArray(data.materials)) {
          setCloudMaterials(data.materials as StudyMaterial[]);
        } else {
          setCloudMaterials([]);
        }
      })
      .catch(() => {
        if (active) setCloudMaterials([]);
      });
    return () => {
      active = false;
    };
  }, [currentUser, hasStudyLibrary]);

  useEffect(() => {
    if (!currentUser) {
      setLiveQuizzes([]);
      return;
    }
    fetch('/api/quizzes', { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.quizzes && Array.isArray(data.quizzes)) {
          const relevant = (data.quizzes as LiveQuizItem[]).filter(
            (q) => q.batch === 'All Batches' || q.batch === displayBatch
          );
          setLiveQuizzes(relevant);
        }
      })
      .catch((err) => devWarn('Quizzes fetch notice:', err));
  }, [currentUser, displayBatch]);

  useEffect(() => {
    if (!currentUser) {
      setLiveHomeworks([]);
      setHwLoaded(true);
      return;
    }
    let active = true;
    const fetchHomework = () => {
      const params = new URLSearchParams();
      if (displayBatch) params.set('batch', displayBatch);
      if (studentIdentityKey) params.set('studentCode', studentIdentityKey);
      params.set('t', String(Date.now()));

      fetch(`/api/homework?${params.toString()}`, {
        cache: 'no-store',
        credentials: 'include',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data || !Array.isArray(data.homeworks)) return;
          setLiveHomeworks(data.homeworks as LiveHomeworkItem[]);
          setHwLoaded(true);
        })
        .catch(() => {});
    };

    fetchHomework();
    const onFocus = () => fetchHomework();
    window.addEventListener('focus', onFocus);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchHomework();
    }, 60000);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      clearInterval(interval);
    };
  }, [currentUser, displayBatch, studentIdentityKey]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'student') {
      setFeeReminder(null);
      return;
    }
    let active = true;
    const loadFeeReminder = () => {
      const params = new URLSearchParams();
      if (currentUser?.email) params.set('email', currentUser.email);
      if (currentUser?.id) params.set('studentId', currentUser.id);
      if (displayName) params.set('name', displayName);
      params.set('t', String(Date.now()));

      fetch(`/api/fee-reminders?${params.toString()}`, {
        cache: 'no-store',
        credentials: 'include',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data || !Array.isArray(data.reminders)) return;
          const next = (data.reminders as FeeReminderItem[]).find(
            (r) => !dismissedReminderIds.includes(r.id)
          );
          setFeeReminder(next || null);
        })
        .catch(() => {});
    };

    loadFeeReminder();
    const onFocus = () => loadFeeReminder();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
    };
  }, [currentUser, displayName, dismissedReminderIds]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'student') return;
    let active = true;

    const applyProfileSnapshot = (
      profile: { xp?: number; level?: number; streak?: number } | null | undefined
    ) => {
      if (!profile || typeof profile !== 'object') return;
      useAuthStore.setState((state) => {
        if (!state.currentUser || state.currentUser.role !== 'student') return state;
        const nextXp = typeof profile.xp === 'number' ? profile.xp : state.currentUser.xp;
        const nextLevel =
          typeof profile.level === 'number' ? profile.level : state.currentUser.level;
        const nextStreak =
          typeof profile.streak === 'number' ? profile.streak : state.currentUser.streak;
        if (
          nextXp === state.currentUser.xp &&
          nextLevel === state.currentUser.level &&
          nextStreak === state.currentUser.streak
        ) {
          return state;
        }
        return {
          currentUser: {
            ...state.currentUser,
            xp: nextXp,
            level: nextLevel,
            streak: nextStreak,
          },
        };
      });
    };

    const loadActivity = () => {
      const params = new URLSearchParams();
      if (currentUser?.studentCode) params.set('studentCode', currentUser.studentCode);
      if (currentUser?.email) params.set('email', currentUser.email);
      if (currentUser?.id) params.set('studentId', currentUser.id);
      params.set('t', String(Date.now()));

      fetch(`/api/student-activity?${params.toString()}`, {
        cache: 'no-store',
        credentials: 'include',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data) return;
          if (data.activity) {
            setStudentActivity(data.activity as StudentActivitySnapshot);
            try {
              window.sessionStorage.setItem(
                'fuzion_latest_student_activity',
                JSON.stringify({
                  userKey: currentUser.studentCode || currentUser.email || currentUser.id,
                  activity: data.activity,
                  profile: data.profile || null,
                })
              );
            } catch {
              // ignore storage errors
            }
          }
          if (data.profile) {
            applyProfileSnapshot(data.profile);
          }
        })
        .catch(() => {});
    };

    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail) return;
      if (detail.activity) {
        setStudentActivity(detail.activity as StudentActivitySnapshot);
        if (detail.profile) applyProfileSnapshot(detail.profile);
      } else {
        setStudentActivity(detail as StudentActivitySnapshot);
      }
    };

    loadActivity();
    window.addEventListener('focus', loadActivity);
    window.addEventListener('fuzion-activity-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('focus', loadActivity);
      window.removeEventListener('fuzion-activity-updated', onUpdated);
    };
  }, [currentUser]);

  useEffect(() => {
    if (!canOpenOnlineClasses || !currentUser || currentUser.role !== 'student') {
      setUpcomingClasses([]);
      return;
    }
    let active = true;
    const loadClasses = () => {
      fetch(`/api/online-classes/meetings?t=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'include',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data || !Array.isArray(data.meetings)) return;
          const activeList = (data.meetings as UpcomingOnlineClass[]).filter(
            (m) => m.status === 'live' || m.status === 'scheduled'
          );
          setUpcomingClasses(activeList.slice(0, 3));
        })
        .catch(() => {});
    };
    loadClasses();
    const onFocus = () => loadClasses();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
    };
  }, [canOpenOnlineClasses, currentUser]);

  useEffect(() => {
    if (!brand.features.activityPlanner || !currentUser || currentUser.role !== 'student') {
      setUpcomingActivities([]);
      return;
    }
    let active = true;
    fetch(`/api/activities?t=${Date.now()}`, { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.activities)) return;
        const scheduled = data.activities
          .filter((a: any) => a.status === 'scheduled')
          .slice(0, 3);
        setUpcomingActivities(scheduled);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [brand.features.activityPlanner, currentUser]);

  const handleDismissFeeReminder = () => {
    if (!feeReminder) return;
    const updated = [...dismissedReminderIds, feeReminder.id];
    setDismissedReminderIds(updated);
    setFeeReminder(null);
    try {
      window.localStorage.setItem('fuzion_dismissed_fee_reminders', JSON.stringify(updated));
    } catch {
      // ignore storage errors
    }
  };

  const displayedHomeworks: LiveHomeworkItem[] = hwLoaded
    ? liveHomeworks
    : homeworks.map((h) => ({
        id: h.id,
        title: h.title,
        dueDate: h.dueDate,
        completed: h.completed,
      }));

  const completedHomeworkCount = displayedHomeworks.filter((h) => Boolean(h.completed)).length;

  const handleToggleHomework = async (hw: LiveHomeworkItem) => {
    if (!hwLoaded) {
      toggleHomework(hw.id);
      return;
    }

    const nextCompleted = !hw.completed;
    setLiveHomeworks((prev) =>
      prev.map((item) => (item.id === hw.id ? { ...item, completed: nextCompleted } : item))
    );

    try {
      await fetch('/api/homework', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: hw.id,
          completed: nextCompleted,
          studentKey: studentIdentityKey,
        }),
      });
    } catch {
      // keep optimistic UI state until next sync
    }
  };

  // Real Daily / Weekly / Monthly chart series from speakingHistory + studentActivity (zero fake data)
  const chartData = useMemo(() => {
    const now = new Date();
    const todayStart = toDayStartMs(now);
    const activityTimestamps: number[] = [];

    for (const rec of speakingHistory) {
      const idMatch = typeof rec.id === 'string' ? rec.id.match(/^spk-(\d{13})$/) : null;
      const d = idMatch
        ? new Date(Number(idMatch[1]))
        : parseFlexibleDate(undefined, rec.date, now);
      if (d && !Number.isNaN(d.getTime())) activityTimestamps.push(d.getTime());
    }

    for (const game of studentActivity?.recentGames || []) {
      const d = parseFlexibleDate(game.playedAtIso, game.playedAt, now);
      if (d) activityTimestamps.push(d.getTime());
    }

    for (const attempt of studentActivity?.quizAttempts || []) {
      const d = parseFlexibleDate(attempt.completedAtIso, attempt.completedAt, now);
      if (d) activityTimestamps.push(d.getTime());
    }

    // Daily: rolling last 7 days ending today
    const weekdayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
    const dailyData: BentoBarChartDatum[] = Array.from({ length: 7 }, (_, i) => {
      const dayMs = todayStart - (6 - i) * 86_400_000;
      const nextDayMs = dayMs + 86_400_000;
      const count = activityTimestamps.filter((ts) => ts >= dayMs && ts < nextDayMs).length;
      const label = i === 6 ? 'Today' : weekdayFmt.format(new Date(dayMs));
      return {
        label,
        value: count,
        displayValue: `${count} ${count === 1 ? 'session' : 'sessions'}`,
      };
    });

    // Weekly: last 4 7-day windows ending today
    const weeklyData: BentoBarChartDatum[] = Array.from({ length: 4 }, (_, i) => {
      const endMs = todayStart + 86_400_000 - (3 - i) * 7 * 86_400_000;
      const startMs = endMs - 7 * 86_400_000;
      const count = activityTimestamps.filter((ts) => ts >= startMs && ts < endMs).length;
      const label = i === 3 ? 'This Wk' : `Wk ${i + 1}`;
      return {
        label,
        value: count,
        displayValue: `${count} ${count === 1 ? 'session' : 'sessions'}`,
      };
    });

    // Monthly: last 6 calendar months ending current month
    const monthFmt = new Intl.DateTimeFormat('en-US', { month: 'short' });
    const monthlyData: BentoBarChartDatum[] = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      const nextMonth = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      const startMs = d.getTime();
      const endMs = nextMonth.getTime();
      const count = activityTimestamps.filter((ts) => ts >= startMs && ts < endMs).length;
      return {
        label: monthFmt.format(d),
        value: count,
        displayValue: `${count} ${count === 1 ? 'session' : 'sessions'}`,
      };
    });

    const ranges: BentoBarChartRange[] = [
      { id: 'daily', label: 'Daily', data: dailyData },
      { id: 'weekly', label: 'Weekly', data: weeklyData },
      { id: 'monthly', label: 'Monthly', data: monthlyData },
    ];

    return { ranges, totalLogged: activityTimestamps.length };
  }, [speakingHistory, studentActivity]);

  // Quiz attempt lookup for real completion status
  const attemptedQuizTitles = useMemo(() => {
    const set = new Set<string>();
    for (const attempt of studentActivity?.quizAttempts || []) {
      if (attempt.quizTitle) set.add(attempt.quizTitle.trim().toLowerCase());
    }
    return set;
  }, [studentActivity]);

  const taskItems: BentoTaskListItem[] = useMemo(() => {
    const hwItems: BentoTaskListItem[] = displayedHomeworks.slice(0, 4).map((hw) => {
      const isComplete = Boolean(hw.completed);
      const isInProgress = !isComplete && hw.status === 'in_progress';
      return {
        id: `hw-${hw.id}`,
        title: hw.title,
        subtitle: `Homework • Due ${hw.dueDate || 'Today'}`,
        status: isComplete ? 'complete' : isInProgress ? 'in_progress' : 'pending',
        statusLabel: isComplete ? 'Complete' : isInProgress ? 'In Progress' : 'Pending',
        icon: isComplete ? (
          <CheckCircle2 className="h-4 w-4" />
        ) : (
          <FileText className="h-4 w-4" />
        ),
        onClick: () => {
          void handleToggleHomework(hw);
        },
      };
    });

    const quizSlots = Math.max(2, 6 - hwItems.length);
    const quizItems: BentoTaskListItem[] = liveQuizzes.slice(0, quizSlots).map((quiz) => {
      const title = quiz.title || 'Practice Quiz';
      const solved = attemptedQuizTitles.has(title.trim().toLowerCase());
      const qCount = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
      return {
        id: `quiz-${quiz.id}`,
        title,
        subtitle: qCount > 0 ? `Quiz • ${qCount} questions` : 'Batch Quiz',
        status: solved ? 'complete' : 'in_progress',
        statusLabel: solved ? 'Complete' : 'In Progress',
        icon: <Sparkles className="h-4 w-4" />,
        onClick: () => setActiveTab(fallbackStudyTab),
      };
    });

    return [...hwItems, ...quizItems].slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayedHomeworks, liveQuizzes, attemptedQuizTitles, hwLoaded, studentIdentityKey]);

  // Real daily metrics & genuine Today's Progress ring (zero fake/inflated values)
  const gamesPlayedCount = studentActivity?.gamesPlayedCount || 0;
  const todayGamesCount = useMemo(() => {
    const now = new Date();
    const todayIstKey = getIstDateKey(now);
    return (studentActivity?.recentGames || []).filter((game) => {
      const d = parseFlexibleDate(game.playedAtIso, game.playedAt, now);
      return d ? getIstDateKey(d) === todayIstKey : false;
    }).length;
  }, [studentActivity]);

  const todaySecondsLive = Math.max(0, (studentActivity?.todayTimeSeconds || 0) + unsentStudySeconds);
  const todayMinutes = Math.max(0, Math.floor(todaySecondsLive / 60));

  // Real XP & Level progress matching xpEngine.ts (150 XP per level)
  const numericXp = Math.max(0, Math.round(Number(displayXp) || 0));
  const computedLevel = Math.max(1, Math.floor(numericXp / 150) + 1);
  const xpIntoLevel = numericXp % 150;
  const xpToNextLevel = 150 - xpIntoLevel;
  const levelProgressPct = Math.round((xpIntoLevel / 150) * 100);

  // Real Mon–Sun weekly streak dots strictly from logged activity dates + today's live time
  const weeklyStreakDays: CalmlyWeekDayStatus[] = useMemo(() => {
    const now = new Date();
    const todayIstKey = getIstDateKey(now);
    const activeDayKeys = new Set<string>();

    for (const rec of speakingHistory) {
      const idMatch = typeof rec.id === 'string' ? rec.id.match(/^spk-(\d{13})$/) : null;
      const d = idMatch
        ? new Date(Number(idMatch[1]))
        : parseFlexibleDate(undefined, rec.date, now);
      if (d && !Number.isNaN(d.getTime())) activeDayKeys.add(getIstDateKey(d));
    }

    for (const game of studentActivity?.recentGames || []) {
      const d = parseFlexibleDate(game.playedAtIso, game.playedAt, now);
      if (d) activeDayKeys.add(getIstDateKey(d));
    }

    for (const attempt of studentActivity?.quizAttempts || []) {
      const d = parseFlexibleDate(attempt.completedAtIso, attempt.completedAt, now);
      if (d) activeDayKeys.add(getIstDateKey(d));
    }

    if (todaySecondsLive > 0) {
      activeDayKeys.add(todayIstKey);
    }

    const [ty, tm, td] = todayIstKey.split('-').map(Number);
    const todayUtc = new Date(Date.UTC(ty, (tm || 1) - 1, td || 1));
    const utcDay = todayUtc.getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = utcDay === 0 ? -6 : 1 - utcDay;
    const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

    return labels.map((label, idx) => {
      const dayUtc = new Date(todayUtc.getTime() + (mondayOffset + idx) * 86_400_000);
      const key = dayUtc.toISOString().slice(0, 10);
      return {
        key,
        label,
        active: activeDayKeys.has(key),
        isToday: key === todayIstKey,
      };
    });
  }, [speakingHistory, studentActivity, todaySecondsLive]);

  const hasMarkedAttendance = Boolean(attendanceSummary && attendanceSummary.totalDays > 0);
  const realAttendancePct =
    hasMarkedAttendance && typeof attendanceSummary?.attendanceRate === 'number'
      ? Math.min(100, Math.max(0, Math.round(attendanceSummary.attendanceRate)))
      : 0;

  const speakingGoalPct = Math.min(
    100,
    Math.round((todayMinutes / Math.max(1, dailyGoals.speakingMinutes)) * 100)
  );
  const todayGamesGoalPct = Math.min(
    100,
    Math.round((todayGamesCount / Math.max(1, dailyGoals.gamesTarget)) * 100)
  );
  const homeworkGoalPct =
    displayedHomeworks.length > 0
      ? Math.min(100, Math.round((completedHomeworkCount / displayedHomeworks.length) * 100))
      : 0;

  // Today's Progress ring strictly reflects today's genuine effort only
  const activeGoalValues = [
    speakingGoalPct,
    ...(hasGamesArcade ? [todayGamesGoalPct] : []),
    ...(displayedHomeworks.length > 0 ? [homeworkGoalPct] : []),
  ];
  const todayProgressPct =
    activeGoalValues.length > 0
      ? Math.round(activeGoalValues.reduce((sum, v) => sum + v, 0) / activeGoalValues.length)
      : 0;

  const progressStatus = useMemo(() => {
    if (todayProgressPct >= 80) {
      return {
        title: 'Goal almost complete!',
        subtitle: `Great momentum at Level ${displayLevel} • ${displayStreak}d streak.`,
      };
    }
    if (todayProgressPct >= 40) {
      return {
        title: "You're on track!",
        subtitle: `Keep going to hit your ${dailyGoals.speakingMinutes} min daily study target.`,
      };
    }
    return {
      title: 'Ready to start today?',
      subtitle: 'Complete 1 focused study drill or game to build momentum today.',
    };
  }, [todayProgressPct, displayLevel, displayStreak, dailyGoals.speakingMinutes]);

  const recommendedGame = useMemo(() => {
    if (!canViewSharedEslGames) return null;
    const levelPrefix = (displayCefr || '').trim().slice(0, 2).toUpperCase();
    return (
      GAMES_CATALOG.find(
        (g) => levelPrefix && g.cefrLevel.toUpperCase().startsWith(levelPrefix)
      ) || GAMES_CATALOG[0]
    );
  }, [canViewSharedEslGames, displayCefr]);

  const recommendedMaterial = useMemo(() => {
    if (!hasStudyLibrary) return null;
    if (cloudMaterials.length > 0) {
      return cloudMaterials[0];
    }
    if (!canViewSharedEnglishPdfs) {
      return null;
    }
    const levelPrefix = (displayCefr || '').trim().slice(0, 2).toUpperCase();
    return (
      STUDY_MATERIALS.find(
        (m) => levelPrefix && m.level.toUpperCase().includes(levelPrefix)
      ) || STUDY_MATERIALS[0]
    );
  }, [hasStudyLibrary, canViewSharedEnglishPdfs, cloudMaterials, displayCefr]);

  const quickActions: CalmlyQuickActionItem[] = useMemo(() => {
    const items: CalmlyQuickActionItem[] = [];

    if (canOpenSpeaking) {
      items.push({
        id: 'qa-speaking',
        label: 'Speaking Lab',
        tone: 'sage',
        icon: <Mic className="h-4 w-4" />,
        onClick: () => setActiveTab('speaking'),
      });
    } else {
      items.push({
        id: 'qa-leaderboard',
        label: 'Leaderboard',
        tone: 'sage',
        icon: <Trophy className="h-4 w-4" />,
        onClick: () => setActiveTab('leaderboard'),
      });
    }

    if (canOpenGames) {
      items.push({
        id: 'qa-games',
        label: canViewSharedEslGames ? '200+ Games' : 'Games Arcade',
        tone: 'peach',
        icon: <Gamepad2 className="h-4 w-4" />,
        onClick: () => setActiveTab('games'),
      });
    } else if (canOpenOnlineClasses) {
      items.push({
        id: 'qa-live',
        label: 'Live Classes',
        tone: 'peach',
        icon: <Video className="h-4 w-4" />,
        onClick: () => setActiveTab('online-classes'),
      });
    }

    if (brand.features.recordedLectures) {
      items.push({
        id: 'qa-recorded',
        label: 'Recorded Classes',
        tone: 'sky',
        icon: <PlayCircle className="h-4 w-4" />,
        onClick: () => setActiveTab('recorded-classes'),
      });
    } else if (canOpenOnlineClasses) {
      items.push({
        id: 'qa-live-alt',
        label: 'Live Classes',
        tone: 'sky',
        icon: <Video className="h-4 w-4" />,
        onClick: () => setActiveTab('online-classes'),
      });
    } else {
      items.push({
        id: 'qa-leaderboard-alt',
        label: 'Leaderboard',
        tone: 'sky',
        icon: <Trophy className="h-4 w-4" />,
        onClick: () => setActiveTab('leaderboard'),
      });
    }

    if (hasStudyLibrary) {
      items.push({
        id: 'qa-library',
        label: 'Study Library',
        tone: 'lavender',
        icon: <BookOpen className="h-4 w-4" />,
        onClick: () => setActiveTab('materials'),
      });
    }

    return items.slice(0, 4);
  }, [canOpenSpeaking, canOpenGames, canViewSharedEslGames, canOpenOnlineClasses, hasStudyLibrary, brand.features.recordedLectures, setActiveTab]);

  const upcomingTimelineItems: CalmlyUpcomingItem[] = useMemo(() => {
    const items: CalmlyUpcomingItem[] = [];

    for (const cls of upcomingClasses.slice(0, 2)) {
      const startDate = new Date(cls.startTime);
      const timeLabel = Number.isNaN(startDate.getTime())
        ? cls.status === 'live'
          ? 'LIVE NOW'
          : 'Scheduled'
        : startDate.toLocaleTimeString('en-IN', {
            hour: 'numeric',
            minute: '2-digit',
          });
      items.push({
        id: `up-cls-${cls.id}`,
        time: timeLabel,
        title: cls.title,
        dotColor: cls.status === 'live' ? '#ef4444' : '#10b981',
        onClick: () => setActiveTab('online-classes'),
      });
    }

    for (const hw of displayedHomeworks.filter((h) => !h.completed).slice(0, 2)) {
      items.push({
        id: `up-hw-${hw.id}`,
        time: hw.dueDate ? `Due ${hw.dueDate}` : 'Homework',
        title: hw.title,
        dotColor: '#0ea5e9',
        onClick: scrollToHomeworkSection,
      });
    }

    for (const act of upcomingActivities.slice(0, 2)) {
      items.push({
        id: `up-act-${act.id}`,
        time: act.eventDate || 'Event',
        title: act.title,
        dotColor: '#8b5cf6',
        onClick: () => setActiveTab('activities'),
      });
    }

    if (items.length < 4) {
      for (const quiz of liveQuizzes.slice(0, 4 - items.length)) {
        items.push({
          id: `up-quiz-${quiz.id}`,
          time: quiz.dueDate ? `Due ${quiz.dueDate}` : 'Batch Quiz',
          title: quiz.title || 'Practice Quiz',
          dotColor: '#f59e0b',
          onClick: () => setActiveTab(fallbackStudyTab),
        });
      }
    }

    return items.slice(0, 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upcomingClasses, displayedHomeworks, upcomingActivities, liveQuizzes, setActiveTab]);

  const pendingHomeworkCount = Math.max(0, displayedHomeworks.length - completedHomeworkCount);

  const chartSummaryBadges = useMemo(() => {
    const badges: Array<{ label: string; tone?: 'accent' | 'neutral' }> = [
      {
        label: `${chartData.totalLogged} ${chartData.totalLogged === 1 ? 'Activity' : 'Activities'}`,
        tone: 'accent',
      },
    ];
    const dailySeries = chartData.ranges[0]?.data ?? [];
    let best: BentoBarChartDatum | null = null;
    for (const entry of dailySeries) {
      if (entry.value > 0 && (!best || entry.value > best.value)) {
        best = entry;
      }
    }
    if (best) {
      badges.push({
        label: `Peak: ${best.label} • ${best.value}`,
        tone: 'neutral',
      });
    }
    return badges;
  }, [chartData]);

  const resourceItems: CalmlyResourceCardItem[] = useMemo(() => {
    const items: CalmlyResourceCardItem[] = [];

    if (brand.whatsappUrl) {
      items.push({
        id: 'center-whatsapp',
        title: 'Center WhatsApp Help',
        subtitle: brand.helpline || 'Chat with your trainer',
        ctaLabel: 'Chat Now',
        tone: 'sage',
        href: brand.whatsappUrl,
        external: true,
        icon: <MessageCircle className="h-4 w-4" />,
      });
    }

    if (brand.googleReviewUrl?.trim()) {
      items.push({
        id: 'google-review',
        title: 'Leave a Google Review',
        subtitle: `Share your experience`,
        ctaLabel: 'Rate Us',
        tone: 'peach',
        href: brand.googleReviewUrl.trim(),
        external: true,
        icon: <Star className="h-4 w-4" />,
      });
    } else if (canOpenOnlineClasses) {
      items.push({
        id: 'live-classes',
        title: 'Live Online Classes',
        subtitle: 'Join scheduled Meet & Zoom sessions',
        ctaLabel: 'Join Live',
        tone: 'peach',
        onClick: () => setActiveTab('online-classes'),
        icon: <Video className="h-4 w-4" />,
      });
    }

    if (hasStudyLibrary) {
      items.push({
        id: 'study-library',
        title: 'Study Library',
        subtitle: 'Notes, PDFs & practice sheets',
        ctaLabel: 'Browse',
        tone: 'sky',
        onClick: () => setActiveTab('materials'),
        icon: <BookOpen className="h-4 w-4" />,
      });
    }

    if (brand.features.recordedLectures) {
      items.push({
        id: 'recorded-lectures',
        title: 'Recorded Lectures',
        subtitle: 'Rewatch past class sessions',
        ctaLabel: 'Watch',
        tone: 'lavender',
        onClick: () => setActiveTab('recorded-classes'),
        icon: <PlayCircle className="h-4 w-4" />,
      });
    } else {
      items.push({
        id: 'leaderboard-shortcut',
        title: 'Leaderboard',
        subtitle: 'Compare XP & weekly streaks',
        ctaLabel: 'View Ranks',
        tone: 'lavender',
        onClick: () => setActiveTab('leaderboard'),
        icon: <Trophy className="h-4 w-4" />,
      });
    }

    return items.slice(0, 4);
  }, [
    brand.whatsappUrl,
    brand.helpline,
    brand.googleReviewUrl,
    brand.features.recordedLectures,
    canOpenOnlineClasses,
    hasStudyLibrary,
    setActiveTab,
  ]);

  const hasGoogleBusinessWidget = Boolean(
    brand.googleBusinessUrl?.trim() || brand.googleReviewUrl?.trim()
  );

  const handlePrimaryCta = () => {
    if (canOpenSpeaking) {
      setActiveTab('speaking');
    } else if (canOpenGames) {
      setActiveTab('games');
    } else if (hasStudyLibrary) {
      setActiveTab('materials');
    } else {
      setActiveTab('leaderboard');
    }
  };

  return (
    <div className="w-full min-w-0 space-y-5 sm:space-y-6">
      {/* Staff / Parent Preview Mode Banner */}
      {currentUser && !isStudentUser && nonStudentPortalHref && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs"
          style={{
            backgroundColor: 'var(--fernly-accent-soft)',
            borderColor: 'var(--fernly-border)',
            color: 'var(--fernly-accent-text)',
          }}
        >
          <span className="font-semibold">
            Previewing Student Learning View while signed in as{' '}
            <strong>{currentUser.name}</strong> ({currentUser.role.toUpperCase()}).
          </span>
          <Link
            href={nonStudentPortalHref}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-bold text-white transition-opacity hover:opacity-95"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            <span>
              Return to {currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1)}{' '}
              Portal
            </span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* 1. GREETING HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1
            className="flex items-center gap-2 text-2xl sm:text-3xl font-extrabold tracking-tight"
            style={{ color: 'var(--fernly-text)' }}
          >
            <span className="truncate">
              {greeting}, {firstName}
            </span>
            <Sun
              className="h-6 w-6 shrink-0 text-amber-500"
              aria-hidden="true"
            />
          </h1>
          <p
            className="truncate text-xs sm:text-sm font-medium"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            {isEnglishAcademy
              ? `Keep up your daily English fluency streak • ${displayBatch} • CEFR ${displayCefr} • ${brand.name}`
              : `Stay consistent with your daily study goal • ${displayBatch} • ${brand.name}`}
          </p>
        </div>

        <div className="flex w-full items-center gap-2.5 sm:w-auto sm:shrink-0">
          <button
            type="button"
            onClick={() => setShareCardOpen(true)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full border px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold transition-colors hover:opacity-85 cursor-pointer sm:w-auto whitespace-nowrap"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <Share2
              className="h-4 w-4 shrink-0"
              style={{ color: 'var(--fernly-accent-text)' }}
            />
            <span>Share Progress</span>
          </button>
        </div>
      </div>

      {/* Fee Reminder Notification Banner */}
      {feeReminder && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/[0.07] p-4 sm:p-5 dark:bg-rose-500/10">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                <BellRing className="h-5 w-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    Fee Reminder &bull; {feeReminder.feeStatus}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sent {feeReminder.sentAt} by {feeReminder.sentBy}
                  </span>
                </div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  {feeReminder.title}
                </h2>
                <p className="text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {feeReminder.message}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:self-center">
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                <Receipt className="h-3.5 w-3.5" />
                <span>View Fee History</span>
              </button>
              {brand.helpline && brand.helplineTel && (
                <a
                  href={brand.helplineTel}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-opacity hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>{brand.helpline}</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleDismissFeeReminder}
                aria-label="Dismiss fee reminder"
                className="flex h-8 w-8 items-center justify-center rounded-full border transition-opacity hover:opacity-80 cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text-muted)',
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. TOP 65 / 35 CALMLY OVERVIEW */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (65%) */}
        <div className="min-w-0 space-y-5 lg:col-span-8">
          <CalmlyHeroBanner
            imageSrc={
              isEnglishAcademy
                ? '/landing/coaching-studio.jpg'
                : '/student-dashboard/hero-academic.jpg'
            }
            imageAlt={
              isEnglishAcademy
                ? 'Students practicing English communication together'
                : 'Focused student studying at a sunlit wooden desk'
            }
            eyebrow={
              isEnglishAcademy
                ? canOpenSpeaking
                  ? "TODAY'S SPEAKING GOAL"
                  : "TODAY'S ENGLISH GOAL"
                : "TODAY'S STUDY GOAL"
            }
            headline={
              isEnglishAcademy
                ? canOpenSpeaking
                  ? `${dailyGoals.speakingMinutes} minutes of daily speaking builds unstoppable confidence.`
                  : `${dailyGoals.speakingMinutes} minutes of daily English practice builds unstoppable confidence.`
                : `${dailyGoals.speakingMinutes} minutes of daily focused study builds unstoppable mastery.`
            }
            ctaLabel={
              canOpenSpeaking
                ? 'Start Speaking Lab'
                : canOpenGames
                  ? canViewSharedEslGames
                    ? 'Open 200+ Games'
                    : 'Open Games Arcade'
                  : hasStudyLibrary
                    ? 'Open Study Library'
                    : 'View Leaderboard'
            }
            accentNote={`${Number(displayXp || 0).toLocaleString()} XP • ${displayStreak}d streak`}
            onCtaClick={handlePrimaryCta}
          />

          {/* Your Daily Study Goals */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                className="text-base sm:text-lg font-bold tracking-tight"
                style={{ color: 'var(--fernly-text)' }}
              >
                Your Daily Study Goals
              </h2>
              <button
                type="button"
                onClick={() => {
                  setGoalDraft(dailyGoals);
                  setGoalsModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-75 cursor-pointer whitespace-nowrap"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Edit Goals</span>
              </button>
            </div>

            <div className={`grid grid-cols-2 gap-3 ${hasGamesArcade ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
              <CalmlyGoalCard
                tone="sage"
                icon={<Mic className="h-4 w-4" />}
                value={`${todayMinutes} / ${dailyGoals.speakingMinutes} min`}
                label={isEnglishAcademy && canOpenSpeaking ? 'Speaking Today' : 'Practice Today'}
                subLabel="Active portal time"
                percentage={speakingGoalPct}
                onClick={() =>
                  setActiveTab(canOpenSpeaking ? 'speaking' : fallbackStudyTab)
                }
              />
              {hasGamesArcade && (
                <CalmlyGoalCard
                  tone="sky"
                  icon={<Gamepad2 className="h-4 w-4" />}
                  value={`${todayGamesCount} / ${dailyGoals.gamesTarget}`}
                  label="Games Today"
                  subLabel={canViewSharedEslGames ? `${gamesPlayedCount} / 200+ total` : `${gamesPlayedCount} played`}
                  percentage={todayGamesGoalPct}
                  onClick={() =>
                    setActiveTab(canOpenGames ? 'games' : fallbackStudyTab)
                  }
                />
              )}
              <CalmlyGoalCard
                tone="peach"
                icon={<CalendarCheck className="h-4 w-4" />}
                value={hasMarkedAttendance ? `${realAttendancePct}%` : 'Not Marked'}
                label="Batch Attendance"
                subLabel={
                  hasMarkedAttendance && attendanceSummary
                    ? `${attendanceSummary.presentDays}/${attendanceSummary.totalDays} days`
                    : '0 days logged'
                }
                percentage={realAttendancePct}
                onClick={() =>
                  setActiveTab(canOpenOnlineClasses ? 'online-classes' : 'profile')
                }
              />
              <CalmlyGoalCard
                tone="lavender"
                icon={<FileText className="h-4 w-4" />}
                value={`${completedHomeworkCount} / ${displayedHomeworks.length}`}
                label="Homework"
                subLabel={
                  displayedHomeworks.length === 0 ? 'None assigned' : 'Tap to view tasks'
                }
                percentage={homeworkGoalPct}
                onClick={scrollToHomeworkSection}
              />
            </div>
          </section>

          {/* Recommended for You */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                className="text-base sm:text-lg font-bold tracking-tight"
                style={{ color: 'var(--fernly-text)' }}
              >
                Recommended for You
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab(canOpenGames ? 'games' : fallbackStudyTab)}
                className="text-xs font-semibold transition-opacity hover:opacity-75 cursor-pointer whitespace-nowrap"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                See All
              </button>
            </div>

            <div className={`grid grid-cols-1 gap-3.5 ${hasStudyLibrary || canOpenGames ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
              {brand.features.recordedLectures ? (
                <CalmlyRecommendedCard
                  title="Recorded Class Catch-Up"
                  subtitle="Rewatch past batch sessions"
                  imageSrc="/student-dashboard/rec-recorded-class.jpg"
                  imageAlt="Laptop playing a recorded class lecture on a sunlit wooden desk"
                  actionKind="play"
                  badge="Catch-Up"
                  onClick={() => setActiveTab('recorded-classes')}
                />
              ) : canOpenOnlineClasses ? (
                <CalmlyRecommendedCard
                  title="Live Online Classes"
                  subtitle="Join scheduled batch sessions"
                  imageSrc="/student-dashboard/rec-recorded-class.jpg"
                  imageAlt="Laptop ready for live online classes on a sunlit wooden desk"
                  actionKind="play"
                  badge="Live"
                  onClick={() => setActiveTab('online-classes')}
                />
              ) : (
                <CalmlyRecommendedCard
                  title={isEnglishAcademy ? 'Daily Fluency Practice' : 'Daily Study Practice'}
                  subtitle={`${dailyGoals.speakingMinutes} min • Build consistency`}
                  imageSrc="/student-dashboard/rec-recorded-class.jpg"
                  imageAlt="Study session setup with laptop and notebook"
                  actionKind="play"
                  onClick={handlePrimaryCta}
                />
              )}

              {canOpenGames && recommendedGame ? (
                <CalmlyRecommendedCard
                  title={recommendedGame.title}
                  subtitle={`${recommendedGame.questionsCount} Qs • +${recommendedGame.xpReward} XP`}
                  imageSrc="/student-dashboard/rec-practice-games.jpg"
                  imageAlt={recommendedGame.title}
                  actionKind="arrow"
                  badge={recommendedGame.category}
                  onClick={() => setActiveTab('games')}
                />
              ) : canOpenGames ? (
                <CalmlyRecommendedCard
                  title="Games Arcade"
                  subtitle="Play interactive activities from your center"
                  imageSrc="/student-dashboard/rec-practice-games.jpg"
                  imageAlt="Games Arcade"
                  actionKind="arrow"
                  badge="Arcade"
                  onClick={() => setActiveTab('games')}
                />
              ) : (
                <CalmlyRecommendedCard
                  title="Leaderboard & Streaks"
                  subtitle={`Level ${displayLevel} • ${Number(displayXp || 0).toLocaleString()} XP`}
                  imageSrc="/student-dashboard/rec-practice-games.jpg"
                  imageAlt="Student practicing interactive quiz on a tablet"
                  actionKind="arrow"
                  onClick={() => setActiveTab('leaderboard')}
                />
              )}

              {hasStudyLibrary ? (
                <CalmlyRecommendedCard
                  title={
                    recommendedMaterial?.title
                      ? recommendedMaterial.title.replace(/_/g, ' ')
                      : 'Study Library'
                  }
                  subtitle={
                    recommendedMaterial
                      ? `PDF • ${recommendedMaterial.level || displayCefr}`
                      : "Browse your center's notes"
                  }
                  imageSrc="/student-dashboard/rec-study-notes.jpg"
                  imageAlt={
                    recommendedMaterial?.title
                      ? recommendedMaterial.title.replace(/_/g, ' ')
                      : 'Open study guide and tablet on sunlit desk'
                  }
                  actionKind="arrow"
                  badge={recommendedMaterial ? 'PDF' : 'Notes'}
                  onClick={() => setActiveTab('materials')}
                />
              ) : canOpenGames ? (
                <CalmlyRecommendedCard
                  title="Leaderboard & Streaks"
                  subtitle={`Level ${displayLevel} • ${Number(displayXp || 0).toLocaleString()} XP`}
                  imageSrc="/student-dashboard/rec-study-notes.jpg"
                  imageAlt="Student rankings and daily streak progress"
                  actionKind="arrow"
                  badge="Ranks"
                  onClick={() => setActiveTab('leaderboard')}
                />
              ) : null}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (35%) */}
        <div className="min-w-0 space-y-5 lg:col-span-4">
          <CalmlyProgressRingCard
            title="Today's Progress"
            percentage={todayProgressPct}
            statusTitle={progressStatus.title}
            statusSubtitle={progressStatus.subtitle}
            viewDetailsLabel="View Details"
            onViewDetails={() => setActiveTab('leaderboard')}
          />

          <CalmlyQuickActionsCard
            title="Quick Actions"
            seeAllLabel="See All"
            onSeeAll={() => setActiveTab(canOpenGames ? 'games' : fallbackStudyTab)}
            items={quickActions}
          />

          <CalmlyUpcomingQuoteCard
            title="Upcoming"
            viewAllLabel="View All"
            onViewAll={() =>
              setActiveTab(canOpenOnlineClasses ? 'online-classes' : fallbackStudyTab)
            }
            items={upcomingTimelineItems}
            emptyMessage="No classes or deadlines due right now. Try a quick practice drill!"
            quote={dailyQuote}
          />

          <CalmlyXpStreakCard
            xp={numericXp}
            level={computedLevel}
            xpToNextLevel={xpToNextLevel}
            levelProgressPct={levelProgressPct}
            streakDays={Math.max(0, Number(displayStreak) || 0)}
            weekDays={weeklyStreakDays}
            onOpenLeaderboard={() => setActiveTab('leaderboard')}
          />
        </div>
      </div>

      {/* 3. HYBRID ANALYTICS & HOMEWORK SECTION */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <BentoBarChartCard
            title="Practice & Speaking Statistics"
            summaryBadges={chartSummaryBadges}
            ranges={chartData.ranges}
            defaultRangeId="daily"
            emptyMessage="No activity recorded for this range yet. Finish a game, quiz, or speaking drill to see your progress."
          />
        </div>

        <div id="student-homework-section" className="min-w-0 scroll-mt-24 lg:col-span-5">
          <BentoTaskListCard
            title="Homework & Quizzes"
            actionLabel="View All"
            onAction={() => setActiveTab(fallbackStudyTab)}
            items={taskItems}
            emptyMessage="No active homework or quizzes assigned right now."
            footer={
              <div className="space-y-2.5">
                {displayedHomeworks.some((hw) => Boolean(getSafePdfOpenUrl(hw.attachmentUrl))) && (
                  <div
                    className="rounded-2xl border p-3 space-y-2"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <p
                      className="text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      Attached Homework PDFs
                    </p>
                    <div className="space-y-1.5">
                      {displayedHomeworks
                        .filter((hw) => Boolean(getSafePdfOpenUrl(hw.attachmentUrl)))
                        .slice(0, 4)
                        .map((hw) => (
                          <div
                            key={`pdf-${hw.id}`}
                            className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5"
                            style={{
                              backgroundColor: 'var(--fernly-surface)',
                              borderColor: 'var(--fernly-border)',
                            }}
                          >
                            <div className="min-w-0 flex items-center gap-2">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                              <span
                                className="truncate text-xs font-semibold"
                                style={{ color: 'var(--fernly-text)' }}
                              >
                                {(hw.attachmentTitle || hw.title).replace(/_/g, ' ')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOpenHomeworkPdf(hw)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1 text-[10px] font-bold text-sky-700 dark:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <span>Open PDF</span>
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5"
                  style={{
                    backgroundColor: 'color-mix(in srgb, #10B981 10%, var(--fernly-surface))',
                    borderColor: 'color-mix(in srgb, #10B981 26%, var(--fernly-border))',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div className="min-w-0">
                      <p
                        className="truncate text-xs font-bold"
                        style={{ color: 'var(--fernly-text)' }}
                      >
                        {pendingHomeworkCount} pending homework
                      </p>
                      <p
                        className="truncate text-[10px] font-medium"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {pendingHomeworkCount === 0
                          ? 'All caught up! Try a quick quiz.'
                          : 'Tap any task above to mark complete.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab(canOpenGames ? 'games' : fallbackStudyTab)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  >
                    <span>Explore Quizzes</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            }
          />
        </div>
      </div>

      {/* 4. CENTER & RESOURCES (4-COLUMN PASTEL GRID) */}
      <CalmlyResourcesGrid
        title="Center & Resources"
        subtitle="Quick support & learning shortcuts"
        items={resourceItems}
      />

      {/* Live / Upcoming Online Classes (shown only when scheduled) */}
      {canOpenOnlineClasses && upcomingClasses.length > 0 && (
        <section
          className="space-y-3 rounded-2xl border p-4 sm:p-5"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
            color: 'var(--fernly-text)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft)',
                  color: 'var(--fernly-accent-text)',
                }}
              >
                <Video className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold">Upcoming Online Classes</h2>
                <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                  Live Zoom &amp; Google Meet sessions shared with your batch
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('online-classes')}
              className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-80 cursor-pointer"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              <span>Open Calendar</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {upcomingClasses.map((cls) => {
              const isMeet = cls.provider === 'google_meet';
              const startDate = new Date(cls.startTime);
              const whenLabel = Number.isNaN(startDate.getTime())
                ? 'Scheduled'
                : startDate.toLocaleString('en-IN', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

              return (
                <div
                  key={cls.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border p-3.5"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          isMeet
                            ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {isMeet ? 'Google Meet' : 'Zoom'}
                      </span>
                      {cls.status === 'live' && (
                        <span className="rounded-full border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                          LIVE
                        </span>
                      )}
                    </div>
                    <h3 className="line-clamp-2 text-sm font-bold leading-snug">{cls.title}</h3>
                    <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                      {whenLabel} &bull; {cls.teacherName}
                    </p>
                  </div>
                  <a
                    href={cls.joinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-white transition-opacity hover:opacity-95 ${
                      isMeet ? 'bg-emerald-600' : 'bg-sky-600'
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>Join Class</span>
                  </a>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Google Business Card (only when configured for active center) */}
      {hasGoogleBusinessWidget && <GoogleBusinessCard variant="full" />}

      {/* Edit Daily Goals Modal */}
      {goalsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-daily-goals-title"
          onClick={() => setGoalsModalOpen(false)}
        >
          <form
            onSubmit={handleSaveGoals}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-3xl border p-5 shadow-xl"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="edit-daily-goals-title" className="text-base font-bold">
                Edit Daily Study Goals
              </h2>
              <button
                type="button"
                onClick={() => setGoalsModalOpen(false)}
                aria-label="Close goal editor"
                className="flex h-8 w-8 items-center justify-center rounded-full border cursor-pointer hover:opacity-80"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                  Daily Speaking / Study Target (minutes)
                </span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={goalDraft.speakingMinutes}
                  onChange={(e) =>
                    setGoalDraft((prev) => ({
                      ...prev,
                      speakingMinutes: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-xl border px-3 py-2 text-sm font-semibold tabular-nums"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                  Daily Games Target
                </span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={goalDraft.gamesTarget}
                  onChange={(e) =>
                    setGoalDraft((prev) => ({
                      ...prev,
                      gamesTarget: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-xl border px-3 py-2 text-sm font-semibold tabular-nums"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGoalsModalOpen(false)}
                className="rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer hover:opacity-80"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full px-4 py-2 text-xs font-bold text-white cursor-pointer hover:opacity-95"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                Save Goals
              </button>
            </div>
          </form>
        </div>
      )}

      <ShareAchievementModal
        isOpen={shareCardOpen}
        onClose={() => setShareCardOpen(false)}
        variant="milestone"
        studentName={displayName}
        cefrLevel={displayCefr}
        xp={displayXp}
        level={displayLevel}
        streak={displayStreak}
        batch={displayBatch}
      />

      {typeof document !== 'undefined' &&
        viewingHomeworkPdf &&
        getSafePdfEmbedUrl(viewingHomeworkPdf.attachmentUrl) &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setViewingHomeworkPdf(null);
            }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-5 animate-fade-in"
          >
            <div
              className="flex flex-col w-full max-w-6xl h-[92vh] rounded-3xl overflow-hidden shadow-2xl border"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div
                className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      className="truncate text-sm font-bold flex items-center gap-2"
                      style={{ color: 'var(--fernly-text)' }}
                    >
                      <span className="truncate">
                        {(viewingHomeworkPdf.attachmentTitle || viewingHomeworkPdf.title).replace(/_/g, ' ')}
                      </span>
                      {isViewingHwPdfWatermarked && (
                        <span
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
                          title="Protected with dynamic student-ID watermark"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>Watermarked</span>
                        </span>
                      )}
                    </h3>
                    <p
                      className="truncate text-[11px]"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      Homework PDF • {viewingHomeworkPdf.title}
                      {viewingHomeworkPdf.dueDate ? ` • Due ${viewingHomeworkPdf.dueDate}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={getSafePdfOpenUrl(viewingHomeworkPdf.attachmentUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-80"
                    style={{
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Open Tab</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setViewingHomeworkPdf(null)}
                    aria-label="Close homework PDF preview"
                    className="p-1.5 rounded-lg border transition-opacity hover:opacity-80 cursor-pointer"
                    style={{
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text-muted)',
                    }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="relative flex-1 w-full bg-slate-900 flex flex-col min-h-0">
                <iframe
                  src={getSafePdfEmbedUrl(viewingHomeworkPdf.attachmentUrl)}
                  title={(viewingHomeworkPdf.attachmentTitle || viewingHomeworkPdf.title).replace(/_/g, ' ')}
                  referrerPolicy="no-referrer"
                  className="w-full h-full border-0 flex-1 bg-white"
                />
                {hwWatermarkText && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute z-10 rounded-full border border-slate-900/15 bg-white/55 px-3 py-1 text-[11px] font-bold tracking-wide text-slate-900/45 shadow-sm backdrop-blur-[1px] transition-all duration-700"
                    style={hwWatermarkStyle}
                  >
                    {hwWatermarkText}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
