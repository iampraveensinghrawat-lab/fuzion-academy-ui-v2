'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import GoogleBusinessCard from '@/components/GoogleBusinessCard';
import ShareAchievementModal from '@/components/ShareAchievementModal';
import {
  BentoBarChartCard,
  BentoCommunityCard,
  BentoKpiCard,
  BentoRadialGaugeCard,
  BentoTaskListCard,
  type BentoBarChartDatum,
  type BentoBarChartRange,
  type BentoCommunityItem,
  type BentoTaskListItem,
} from '@/components/ui/BentoDashboardWidgets';
import { devWarn } from '@/lib/devLog';
import {
  ArrowUpRight,
  BellRing,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileText,
  Gamepad2,
  MessageCircle,
  Mic,
  Phone,
  PlayCircle,
  Receipt,
  Share2,
  Sparkles,
  Star,
  Trophy,
  Video,
  X,
} from 'lucide-react';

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

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  if (s === 0) return '0m';
  if (s < 60) return `${s}s`;
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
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
    studentAttendance,
    setActiveTab,
    homeworks,
    toggleHomework,
    speakingHistory,
  } = useAppStore();
  const { currentUser } = useAuthStore();
  const brand = useTenantBranding();

  const isStudentUser = currentUser?.role === 'student';
  const displayName = (isStudentUser ? currentUser?.name : undefined) || studentName;
  const displayLevel = (isStudentUser ? currentUser?.level : undefined) ?? studentLevel;
  const displayBatch = (isStudentUser ? currentUser?.batch : undefined) || studentBatch;
  const displayCefr = (isStudentUser ? currentUser?.cefrLevel : undefined) || studentCefr;
  const displayXp = (isStudentUser ? currentUser?.xp : undefined) ?? studentXp;
  const displayStreak = (isStudentUser ? currentUser?.streak : undefined) ?? studentStreak;
  const displayAttendance =
    (isStudentUser ? currentUser?.attendanceRate : undefined) ?? studentAttendance;

  const firstName = (displayName || 'Student').trim().split(/\s+/)[0] || 'Student';
  const clampedAttendance = Math.min(100, Math.max(0, Math.round(Number(displayAttendance) || 0)));

  const canOpenSpeaking =
    FEATURE_FLAGS.SPEAKING_LAB_ENABLED && brand.features.aiSpeakingCoach;
  const canOpenGames = brand.features.gamesLibrary;
  const canOpenOnlineClasses =
    FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && brand.features.onlineClasses;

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

  const studentIdentityKey = currentUser?.studentCode || currentUser?.email || '';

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
  const pendingHomeworkCount = displayedHomeworks.length - completedHomeworkCount;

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

  const solvedAssignedQuizCount = useMemo(() => {
    return liveQuizzes.filter((q) => {
      const title = (q.title || '').trim().toLowerCase();
      return title.length > 0 && attemptedQuizTitles.has(title);
    }).length;
  }, [liveQuizzes, attemptedQuizTitles]);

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
        onClick: () => setActiveTab('materials'),
      };
    });

    return [...hwItems, ...quizItems].slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayedHomeworks, liveQuizzes, attemptedQuizTitles, hwLoaded, studentIdentityKey]);

  // Real radial breakdown counts & completion percentage
  const totalAssignedTasks = displayedHomeworks.length + liveQuizzes.length;
  const completedAssignedTasks = Math.min(
    totalAssignedTasks,
    completedHomeworkCount + solvedAssignedQuizCount
  );
  const completionPct =
    totalAssignedTasks > 0
      ? Math.round((completedAssignedTasks / totalAssignedTasks) * 100)
      : 0;

  const gamesPlayedCount = studentActivity?.gamesPlayedCount || 0;
  const quizzesSolvedCount = studentActivity?.quizzesSolvedCount || 0;
  const combinedGamesAndQuizzes = gamesPlayedCount + liveQuizzes.length;

  const communityItems: BentoCommunityItem[] = useMemo(() => {
    const items: BentoCommunityItem[] = [];

    if (brand.whatsappUrl) {
      items.push({
        id: 'center-whatsapp',
        title: 'Center WhatsApp Help',
        subtitle: brand.helpline || 'Chat with your trainer',
        href: brand.whatsappUrl,
        external: true,
        icon: <MessageCircle className="h-5 w-5" />,
      });
    }

    if (brand.googleReviewUrl?.trim()) {
      items.push({
        id: 'google-review',
        title: 'Leave a Google Review',
        subtitle: `Share your experience at ${brand.name}`,
        href: brand.googleReviewUrl.trim(),
        external: true,
        icon: <Star className="h-5 w-5" />,
      });
    } else if (canOpenOnlineClasses) {
      items.push({
        id: 'live-classes',
        title: 'Live Online Classes',
        subtitle: 'Join scheduled Zoom & Meet sessions',
        onClick: () => setActiveTab('online-classes'),
        icon: <Video className="h-5 w-5" />,
      });
    }

    items.push({
      id: 'study-library',
      title: 'Study Library',
      subtitle: 'Notes, PDFs & practice sheets',
      onClick: () => setActiveTab('materials'),
      icon: <BookOpen className="h-5 w-5" />,
    });

    if (brand.features.recordedLectures) {
      items.push({
        id: 'recorded-lectures',
        title: 'Recorded Lectures',
        subtitle: 'Rewatch past class sessions',
        onClick: () => setActiveTab('recorded-classes'),
        icon: <PlayCircle className="h-5 w-5" />,
      });
    }

    return items.slice(0, 4);
  }, [
    brand.whatsappUrl,
    brand.helpline,
    brand.googleReviewUrl,
    brand.name,
    brand.features.recordedLectures,
    canOpenOnlineClasses,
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
    } else {
      setActiveTab('materials');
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

      {/* 1. TOP ACTION HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1
            className="truncate text-2xl sm:text-3xl font-extrabold tracking-tight"
            style={{ color: 'var(--fernly-text)' }}
          >
            Welcome back, {firstName}
          </h1>
          <p
            className="truncate text-xs sm:text-sm font-medium"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            {displayBatch} &bull; CEFR {displayCefr} &bull; {brand.name}
          </p>
        </div>

        <div className="grid w-full grid-cols-2 items-center gap-2.5 sm:flex sm:w-auto sm:shrink-0">
          <button
            type="button"
            onClick={handlePrimaryCta}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 cursor-pointer sm:w-auto whitespace-nowrap"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            {canOpenSpeaking ? (
              <>
                <Mic className="h-4 w-4 shrink-0" />
                <span>Start Speaking Lab</span>
              </>
            ) : canOpenGames ? (
              <>
                <Gamepad2 className="h-4 w-4 shrink-0" />
                <span>Open Games</span>
              </>
            ) : (
              <>
                <BookOpen className="h-4 w-4 shrink-0" />
                <span>Study Library</span>
              </>
            )}
          </button>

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

      {/* 2. 4-COLUMN RESPONSIVE KPI STRIP */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BentoKpiCard
          icon={<Trophy className="h-5 w-5" />}
          value={Number(displayXp || 0).toLocaleString()}
          label="Total XP & Level"
          accentBadge={`CEFR ${displayCefr}`}
          trend={{
            text: `Level ${displayLevel} • ${displayStreak}d streak`,
            direction: displayStreak > 0 ? 'up' : 'neutral',
          }}
          onViewDetails={() => setActiveTab('leaderboard')}
        />

        <BentoKpiCard
          icon={<CalendarCheck className="h-5 w-5" />}
          value={`${clampedAttendance}%`}
          label="Attendance Rate"
          trend={{
            text:
              clampedAttendance >= 75
                ? 'On track this batch'
                : clampedAttendance > 0
                  ? 'Needs regular attendance'
                  : 'No attendance logged yet',
            direction: clampedAttendance >= 75 ? 'up' : clampedAttendance > 0 ? 'down' : 'neutral',
          }}
          onViewDetails={() =>
            setActiveTab(canOpenOnlineClasses ? 'online-classes' : 'profile')
          }
        />

        <BentoKpiCard
          icon={<Clock className="h-5 w-5" />}
          value={formatDuration(studentActivity?.totalTimeSeconds || 0)}
          label="Practice Time"
          trend={{
            text: `Today: ${formatDuration(studentActivity?.todayTimeSeconds || 0)} active`,
            direction: (studentActivity?.todayTimeSeconds || 0) > 0 ? 'up' : 'neutral',
          }}
          onViewDetails={() =>
            setActiveTab(canOpenSpeaking ? 'speaking' : canOpenGames ? 'games' : 'materials')
          }
        />

        <BentoKpiCard
          icon={<Gamepad2 className="h-5 w-5" />}
          value={combinedGamesAndQuizzes.toLocaleString()}
          label="Games & Quizzes"
          trend={{
            text:
              quizzesSolvedCount > 0
                ? `${gamesPlayedCount} games • ${quizzesSolvedCount} quizzes solved`
                : `${gamesPlayedCount} games • ${liveQuizzes.length} batch quizzes`,
            direction: gamesPlayedCount + quizzesSolvedCount > 0 ? 'up' : 'neutral',
          }}
          onViewDetails={() => setActiveTab(canOpenGames ? 'games' : 'materials')}
        />
      </div>

      {/* 3. MIDDLE BENTO ROW (7 / 5) */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <BentoBarChartCard
            title="Practice & Speaking Statistics"
            subtitle={
              chartData.totalLogged > 0
                ? `${chartData.totalLogged} real ${chartData.totalLogged === 1 ? 'activity' : 'activities'} across speaking, games & quizzes`
                : 'Your speaking, game & quiz activity will appear here'
            }
            ranges={chartData.ranges}
            defaultRangeId="daily"
            emptyMessage="No activity recorded for this range yet. Finish a game, quiz, or speaking drill to see your progress."
          />
        </div>

        <div className="min-w-0 lg:col-span-5">
          <BentoTaskListCard
            title="Homework & Quizzes"
            actionLabel="View All"
            onAction={() => setActiveTab('materials')}
            items={taskItems}
            emptyMessage="No active homework or quizzes assigned right now."
          />
        </div>
      </div>

      {/* 4. BOTTOM BENTO ROW (8 / 4) */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <BentoRadialGaugeCard
            title="Learning & Assignment Breakdown"
            subtitle={
              totalAssignedTasks > 0
                ? `${completedAssignedTasks} of ${totalAssignedTasks} assigned tasks completed`
                : 'Live counts across homework, quizzes & speaking drills'
            }
            percentage={completionPct}
            centerLabel="Completed"
            items={[
              {
                label: 'Completed Homework',
                count: completedHomeworkCount,
                color: '#10b981',
              },
              {
                label: 'Pending Homework',
                count: pendingHomeworkCount,
                color: '#f59e0b',
              },
              {
                label: 'Batch Quizzes',
                count: liveQuizzes.length,
                color: '#0ea5e9',
              },
              {
                label: 'Speaking Sessions',
                count: speakingHistory.length,
                color: 'var(--fernly-accent)',
              },
            ]}
          />
        </div>

        <div className="min-w-0 lg:col-span-4">
          <BentoCommunityCard title="Center & Resources" items={communityItems} />
        </div>
      </div>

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
    </div>
  );
}
