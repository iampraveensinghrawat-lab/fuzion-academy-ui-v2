'use client';

import React, { useState, useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, animate, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { STUDY_MATERIALS } from '@/lib/materialsData';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import GoogleBusinessCard from '@/components/GoogleBusinessCard';
import ShareAchievementModal from '@/components/ShareAchievementModal';
import {
  DASHBOARD_WIDGET_META,
  DEFAULT_DASHBOARD_LAYOUT,
  DashboardLayoutState,
  DashboardWidgetId,
  WIDGET_SIZE_CLASSES,
  WIDGET_SIZE_LABELS,
  cycleWidgetSize,
  loadDashboardLayout,
  moveWidget,
  nudgeWidget,
  saveDashboardLayout,
} from '@/lib/studentDashboardLayout';
import { devWarn } from '@/lib/devLog';
import {
  ArrowUpRight,
  Play,
  Pause,
  RotateCcw,
  Check,
  Clock,
  FileText,
  BookOpen,
  Gamepad2,
  Mic,
  Video,
  Plus,
  BellRing,
  X,
  Receipt,
  Phone,
  ClipboardCheck,
  Trophy,
  SlidersHorizontal,
  GripVertical,
  EyeOff,
  Eye,
  ChevronUp,
  ChevronDown,
  Maximize2,
  Share2,
} from 'lucide-react';

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  if (s === 0) return '0m';
  if (s < 60) return `${s}s`;
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

function formatTimer(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

function AnimatedNumber({
  value,
  format = (n: number) => Math.round(n).toString(),
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const controls = animate(0, Number(value) || 0, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
  }, [value]);

  return <>{format(display)}</>;
}

function RiseTitle({ text }: { text: string }) {
  return (
    <h1
      aria-label={text}
      className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100"
    >
      <span aria-hidden="true" className="inline-block overflow-hidden align-top">
        {[...text].map((char, i) => (
          <motion.span
            key={i}
            className="inline-block"
            initial={{ y: '115%' }}
            animate={{ y: '0%' }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1], delay: 0.04 + i * 0.024 }}
          >
            {char === ' ' ? '\u00A0' : char}
          </motion.span>
        ))}
      </span>
    </h1>
  );
}

function MagneticButton({
  children,
  onClick,
  style,
  className = '',
}: {
  children: ReactNode;
  onClick: () => void;
  style?: React.CSSProperties;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 260, damping: 26, mass: 0.6 });
  const y = useSpring(my, { stiffness: 260, damping: 26, mass: 0.6 });

  return (
    <motion.button
      type="button"
      onClick={onClick}
      style={{ x, y, ...style }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left - r.width / 2) * 0.22);
        my.set((e.clientY - r.top - r.height / 2) * 0.28);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      className={className}
    >
      {children}
    </motion.button>
  );
}

function Digit({ d }: { d: number }) {
  return (
    <span className="inline-block h-[1.15em] overflow-hidden leading-[1.15]">
      <motion.span
        className="grid"
        initial={{ y: '0%' }}
        animate={{ y: `${-d * 10}%` }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <span key={n} className="h-[1.15em]">
            {n}
          </span>
        ))}
      </motion.span>
    </span>
  );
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
  const displayAttendance = (isStudentUser ? currentUser?.attendanceRate : undefined) ?? studentAttendance;

  const nonStudentPortalHref =
    currentUser?.role === 'admin'
      ? '/admin/dashboard'
      : currentUser?.role === 'teacher'
        ? '/teacher/dashboard'
        : currentUser?.role === 'parent'
          ? '/parent/dashboard'
          : null;

  const [liveQuizzes, setLiveQuizzes] = useState<any[]>([]);
  const [liveHomeworks, setLiveHomeworks] = useState<any[]>([]);
  const [hwLoaded, setHwLoaded] = useState(false);

  // Live website time, games played & quiz activity tracker
  const [studentActivity, setStudentActivity] = useState<{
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
  } | null>(() => {
    if (typeof window === 'undefined' || !currentUser || currentUser.role !== 'student') return null;
    try {
      const raw = window.sessionStorage.getItem('fuzion_latest_student_activity');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const userKey = currentUser.studentCode || currentUser.email || currentUser.id;
      if (parsed?.userKey && parsed.userKey === userKey && parsed.activity) {
        return parsed.activity;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  // Interactive Time Tracker state
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);

  // Fee Reminder Alert state (sent by Admin / Faculty)
  const [feeReminder, setFeeReminder] = useState<{
    id: string;
    title: string;
    message: string;
    feeStatus: 'Unpaid' | 'Partial';
    sentBy: string;
    sentAt: string;
  } | null>(null);
  const [dismissedReminderIds, setDismissedReminderIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('fuzion_dismissed_fee_reminders');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [upcomingClasses, setUpcomingClasses] = useState<
    Array<{
      id: string;
      provider: 'google_meet' | 'zoom';
      title: string;
      startTime: string;
      endTime: string;
      joinUrl: string;
      status: 'scheduled' | 'live' | 'ended' | 'cancelled';
      teacherName: string;
      sharedViaBatch?: string;
    }>
  >([]);

  const studentIdentityKey = currentUser?.studentCode || currentUser?.email || '';

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (!currentUser) {
      setLiveQuizzes([]);
      return;
    }
    fetch('/api/quizzes', { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.quizzes && Array.isArray(data.quizzes)) {
          const relevant = data.quizzes.filter(
            (q: any) => q.batch === 'All Batches' || q.batch === displayBatch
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
          setLiveHomeworks(data.homeworks);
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
          const next = data.reminders.find(
            (r: { id: string }) => !dismissedReminderIds.includes(r.id)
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

    const applyProfileSnapshot = (profile: { xp?: number; level?: number; streak?: number } | null | undefined) => {
      if (!profile || typeof profile !== 'object') return;
      useAuthStore.setState((state) => {
        if (!state.currentUser || state.currentUser.role !== 'student') return state;
        const nextXp = typeof profile.xp === 'number' ? profile.xp : state.currentUser.xp;
        const nextLevel = typeof profile.level === 'number' ? profile.level : state.currentUser.level;
        const nextStreak = typeof profile.streak === 'number' ? profile.streak : state.currentUser.streak;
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
            setStudentActivity(data.activity);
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
        setStudentActivity(detail.activity);
        if (detail.profile) applyProfileSnapshot(detail.profile);
      } else {
        setStudentActivity(detail);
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
    if (!FEATURE_FLAGS.ONLINE_CLASSES_ENABLED || !currentUser || currentUser.role !== 'student') {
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
          const activeList = data.meetings.filter(
            (m: { status?: string }) => m.status === 'live' || m.status === 'scheduled'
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
  }, [currentUser]);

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

  const displayedHomeworks = hwLoaded ? liveHomeworks : homeworks;
  const pendingCount = displayedHomeworks.filter((h: any) => !h.completed).length;

  const handleToggleHomework = async (hw: any) => {
    if (!hwLoaded) {
      toggleHomework(hw.id);
      return;
    }

    const nextCompleted = !hw.completed;
    setLiveHomeworks((prev) =>
      prev.map((item) =>
        item.id === hw.id ? { ...item, completed: nextCompleted } : item
      )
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
      // keep optimistic UI update until next sync
    }
  };

  // Compute real Weekly Speaking Analytics (S M T W T F S) from speakingHistory
  const weeklyAnalytics = React.useMemo(() => {
    const dayLabels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const buckets: number[][] = Array.from({ length: 7 }, () => []);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;

    let weeklyCount = 0;

    for (const rec of speakingHistory) {
      let recDate: Date | null = null;
      const idMatch = typeof rec.id === 'string' ? rec.id.match(/^spk-(\d{13})$/) : null;
      if (idMatch) {
        recDate = new Date(Number(idMatch[1]));
      } else if (typeof rec.date === 'string') {
        const lower = rec.date.toLowerCase();
        if (lower.includes('just now') || lower.includes('today')) {
          recDate = new Date();
        } else if (lower.includes('yesterday')) {
          recDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        } else {
          const parsed = new Date(rec.date);
          if (!Number.isNaN(parsed.getTime())) recDate = parsed;
        }
      }

      if (!recDate) continue;
      const recDayStart = new Date(
        recDate.getFullYear(),
        recDate.getMonth(),
        recDate.getDate()
      ).getTime();

      if (recDayStart >= sevenDaysAgo && recDayStart <= startOfToday) {
        const dayIdx = recDate.getDay();
        const score = Math.min(100, Math.max(0, Number(rec.overallScore) || 0));
        buckets[dayIdx].push(score);
        weeklyCount++;
      }
    }

    const parseActivityDate = (iso?: string, label?: string): Date | null => {
      if (iso) {
        const d = new Date(iso);
        if (!Number.isNaN(d.getTime())) return d;
      }
      if (label) {
        const withYear = new Date(`${label} ${now.getFullYear()}`);
        if (!Number.isNaN(withYear.getTime())) return withYear;
        const raw = new Date(label);
        if (!Number.isNaN(raw.getTime())) return raw;
      }
      return null;
    };

    for (const game of studentActivity?.recentGames || []) {
      const d = parseActivityDate(game.playedAtIso, game.playedAt);
      if (!d) continue;
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      if (dayStart >= sevenDaysAgo && dayStart <= startOfToday) {
        buckets[d.getDay()].push(game.xpEarned > 0 ? Math.min(100, 60 + Math.round(game.xpEarned / 2)) : 55);
        weeklyCount++;
      }
    }

    for (const attempt of studentActivity?.quizAttempts || []) {
      const d = parseActivityDate(attempt.completedAtIso, attempt.completedAt);
      if (!d) continue;
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      if (dayStart >= sevenDaysAgo && dayStart <= startOfToday) {
        buckets[d.getDay()].push(Math.min(100, Math.max(0, Number(attempt.percentage) || 0)));
        weeklyCount++;
      }
    }

    const bars = dayLabels.map((day, idx) => {
      const scores = buckets[idx];
      if (scores.length === 0) {
        return { day, pct: 0, heightPct: 18, active: false, count: 0 };
      }
      const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      return {
        day,
        pct: avg,
        heightPct: Math.max(18, avg),
        active: true,
        count: scores.length,
      };
    });

    const activePcts = bars.filter((b) => b.active).map((b) => b.pct);
    const peakPct = activePcts.length > 0 ? Math.max(...activePcts) : 0;

    return { bars, peakPct, weeklyCount };
  }, [speakingHistory, studentActivity]);

  const weeklyBars = weeklyAnalytics.bars;
  const peakPct = weeklyAnalytics.peakPct;
  const weeklySessionCount = weeklyAnalytics.weeklyCount;

  // Course Progress SVG semi-circular / circular ring metrics
  const clampedAttendance = Math.min(100, Math.max(0, Number(displayAttendance) || 0));
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (clampedAttendance / 100) * ringCircumference;

  const topMaterials = STUDY_MATERIALS.slice(0, 5);
  const [selectedBar, setSelectedBar] = useState(3);
  const timerDigits = formatTimer(elapsedSeconds).replace(/:/g, '').split('').map(Number);

  // Customizable student dashboard layout (per-user localStorage persistence)
  const layoutUserKey = currentUser?.id || currentUser?.email || 'guest';
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [layoutState, setLayoutState] = useState<DashboardLayoutState>(DEFAULT_DASHBOARD_LAYOUT);
  const [draggedId, setDraggedId] = useState<DashboardWidgetId | null>(null);
  const [dragOverId, setDragOverId] = useState<DashboardWidgetId | null>(null);

  useEffect(() => {
    setLayoutState(loadDashboardLayout(layoutUserKey));
  }, [layoutUserKey]);

  const updateLayout = (updater: (prev: DashboardLayoutState) => DashboardLayoutState) => {
    setLayoutState((prev) => {
      const next = updater(prev);
      saveDashboardLayout(layoutUserKey, next);
      return next;
    });
  };

  const hiddenSet = new Set(layoutState.hidden);
  const hasOnlineClassesWidget =
    FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && currentUser?.role === 'student';
  const hasGoogleBusinessWidget = Boolean(
    brand.googleBusinessUrl?.trim() || brand.googleReviewUrl?.trim()
  );

  const visibleWidgetIds = layoutState.order.filter((id) => {
    if (hiddenSet.has(id)) return false;
    if (id === 'online-classes' && !hasOnlineClassesWidget) return false;
    if (id === 'google-business' && !hasGoogleBusinessWidget) return false;
    return true;
  });

  const handleResetLayout = () => {
    saveDashboardLayout(layoutUserKey, DEFAULT_DASHBOARD_LAYOUT);
    setLayoutState(DEFAULT_DASHBOARD_LAYOUT);
  };

  const handleToggleHideWidget = (id: DashboardWidgetId) => {
    updateLayout((prev) => ({
      ...prev,
      hidden: prev.hidden.includes(id)
        ? prev.hidden.filter((h) => h !== id)
        : [...prev.hidden, id],
    }));
  };

  const handleCycleSize = (id: DashboardWidgetId) => {
    if (!DASHBOARD_WIDGET_META[id].resizable) return;
    updateLayout((prev) => ({
      ...prev,
      sizes: {
        ...prev.sizes,
        [id]: cycleWidgetSize(prev.sizes[id] || DASHBOARD_WIDGET_META[id].defaultSize),
      },
    }));
  };

  const handleNudgeWidget = (id: DashboardWidgetId, direction: -1 | 1) => {
    updateLayout((prev) => {
      const effectiveHidden = new Set<DashboardWidgetId>(prev.hidden);
      if (!hasOnlineClassesWidget) effectiveHidden.add('online-classes');
      if (!hasGoogleBusinessWidget) effectiveHidden.add('google-business');
      return {
        ...prev,
        order: nudgeWidget(prev.order, id, direction, effectiveHidden),
      };
    });
  };

  const handleDropWidget = (targetId: DashboardWidgetId) => {
    if (draggedId && draggedId !== targetId) {
      updateLayout((prev) => ({
        ...prev,
        order: moveWidget(prev.order, draggedId, targetId),
      }));
    }
    setDraggedId(null);
    setDragOverId(null);
  };

  const hiddenRestorable = layoutState.hidden.filter((id) => {
    if (id === 'online-classes' && !hasOnlineClassesWidget) return false;
    if (id === 'google-business' && !hasGoogleBusinessWidget) return false;
    return true;
  });

  return (
    <div className="w-full space-y-6">
      {/* Staff / Parent Preview Mode Banner (prevents confusion when non-students preview /student/dashboard) */}
      {currentUser && !isStudentUser && nonStudentPortalHref && (
        <div
          className="rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{
            backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
            borderColor: 'var(--fernly-border, #E3E7E4)',
            color: 'var(--fernly-accent-text, #0F5132)',
          }}
        >
          <span className="font-semibold">
            Previewing Student Learning View while signed in as{' '}
            <strong>{currentUser.name}</strong> ({currentUser.role.toUpperCase()}).
          </span>
          <Link
            href={nonStudentPortalHref}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-white font-bold hover:opacity-95 transition-opacity"
            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
          >
            <span>Return to {currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1)} Portal</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* 1. PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <RiseTitle text="Dashboard" />
          <p className="text-sm text-neutral-500 dark:text-slate-400">
            Everything you&apos;re learning at {brand.name}, in one calm place.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full sm:w-auto shrink-0">
          {FEATURE_FLAGS.SPEAKING_LAB_ENABLED ? (
            <MagneticButton
              onClick={() => setActiveTab('speaking')}
              style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-white text-xs sm:text-sm font-medium shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Mic className="w-4 h-4 shrink-0" />
              <span>Start Speaking</span>
            </MagneticButton>
          ) : (
            <MagneticButton
              onClick={() => setActiveTab('materials')}
              style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-white text-xs sm:text-sm font-medium shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Study Library</span>
            </MagneticButton>
          )}
          <MagneticButton
            onClick={() => setActiveTab('games')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-full bg-white dark:bg-[#141A18] border border-slate-200/90 dark:border-white/15 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium hover:border-slate-300 dark:hover:border-white/30 transition-colors cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent, #0F5132)' }} />
            <span>Quick Game</span>
          </MagneticButton>
          <button
            type="button"
            onClick={() => setShareCardOpen(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white dark:bg-[#141A18] border border-slate-200/90 dark:border-white/15 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium hover:border-slate-300 dark:hover:border-white/30 transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent, #0F5132)' }} />
            <span>Share Card</span>
          </button>
          <button
            type="button"
            onClick={() => setIsCustomizing((prev) => !prev)}
            style={
              isCustomizing
                ? { backgroundColor: 'var(--accent, #0F5132)', borderColor: 'var(--accent, #0F5132)' }
                : undefined
            }
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
              isCustomizing
                ? 'text-white shadow-xs hover:opacity-95'
                : 'bg-white dark:bg-[#141A18] border-slate-200/90 dark:border-white/15 text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-white/30'
            }`}
          >
            {isCustomizing ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Done</span>
              </>
            ) : (
              <>
                <SlidersHorizontal className="w-4 h-4 shrink-0" style={{ color: 'var(--accent, #0F5132)' }} />
                <span>Customize</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* CUSTOMIZE LAYOUT TOOLBAR */}
      <AnimatePresence>
        {isCustomizing && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="rounded-2xl border p-4 space-y-3 shadow-2xs"
            style={{
              backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
              borderColor: 'var(--fernly-accent-border, #A7F3D0)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 shrink-0" style={{ color: 'var(--accent, #0F5132)' }} />
                  <span>Customize Your Dashboard</span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Drag widgets on desktop or use arrows on mobile. Resize cards (1/3, 1/2, Full) or hide ones you don&apos;t need — alignment adjusts automatically.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResetLayout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-300/80 dark:border-white/20 bg-white dark:bg-[#141A18] text-slate-700 dark:text-slate-200 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Default</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsCustomizing(false)}
                  style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Done</span>
                </button>
              </div>
            </div>

            {hiddenRestorable.length > 0 && (
              <div className="pt-2 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Hidden Widgets:
                </span>
                {hiddenRestorable.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleToggleHideWidget(id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-[#141A18] border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-emerald-500 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" style={{ color: 'var(--accent, #0F5132)' }} />
                    <span>+ Restore {DASHBOARD_WIDGET_META[id].label}</span>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* FEE REMINDER NOTIFICATION BANNER */}
      {feeReminder && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl sm:rounded-3xl border border-rose-500/30 bg-rose-500/[0.07] dark:bg-rose-500/10 p-4 sm:p-5 shadow-2xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-600 dark:text-rose-400">
                    Fee Reminder • {feeReminder.feeStatus}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sent {feeReminder.sentAt} by {feeReminder.sentBy}
                  </span>
                </div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  {feeReminder.title}
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {feeReminder.message}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 sm:self-center">
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-white shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>View Fee History</span>
              </button>
              {brand.helpline && brand.helplineTel && (
                <a
                  href={brand.helplineTel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#141A18] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:opacity-85 transition-opacity"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{brand.helpline}</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleDismissFeeReminder}
                aria-label="Dismiss fee reminder"
                className="w-8 h-8 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#141A18] text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {/* CUSTOMIZABLE AUTO-ALIGNING WIDGET GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 grid-flow-dense gap-5 items-stretch">
        {visibleWidgetIds.map((widgetId, visibleIdx) => {
          const meta = DASHBOARD_WIDGET_META[widgetId];
          const size = meta.resizable ? layoutState.sizes[widgetId] || meta.defaultSize : meta.defaultSize;
          const spanClass = WIDGET_SIZE_CLASSES[size];
          const isFirst = visibleIdx === 0;
          const isLast = visibleIdx === visibleWidgetIds.length - 1;
          const isDragOver = isCustomizing && dragOverId === widgetId && draggedId !== widgetId;
          const isDragging = isCustomizing && draggedId === widgetId;

          let content: ReactNode = null;
          if (widgetId === 'online-classes') {
            content = (
        <section
          className="rounded-3xl border p-4 sm:p-5 space-y-3 h-full"
          style={{
            backgroundColor: 'var(--fernly-surface, #FFFFFF)',
            borderColor: 'var(--fernly-border, #E3E7E4)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                  color: 'var(--fernly-accent-text, #0F5132)',
                }}
              >
                <Video className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold">My Online Classes</h2>
                <p className="text-[11px] text-neutral-500 dark:text-slate-400">
                  Live Zoom &amp; Google Meet sessions shared with you
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('online-classes')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-semibold hover:opacity-80 cursor-pointer"
              style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
            >
              <span>Open Class Calendar</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {upcomingClasses.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-slate-400 py-1">
              No live or upcoming online classes assigned yet. Check back when your trainer schedules a session.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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
                    className="rounded-2xl border p-3.5 flex flex-col justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--fernly-canvas, #F7F6F3)',
                      borderColor: 'var(--fernly-border, #E3E7E4)',
                    }}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isMeet
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/30'
                          }`}
                        >
                          {isMeet ? 'Google Meet' : 'Zoom'}
                        </span>
                        {cls.status === 'live' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                            LIVE
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold leading-snug line-clamp-2">{cls.title}</h3>
                      <p className="text-[11px] text-neutral-500 dark:text-slate-400">
                        {whenLabel} • {cls.teacherName}
                      </p>
                    </div>
                    <a
                      href={cls.joinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-white transition-colors ${
                        isMeet ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Join Class</span>
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </section>
            );
          } else if (widgetId === 'kpi-strip') {
            content = (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 h-full">
        {/* Card 1: Dark Accent Gradient Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.04 }}
          whileHover={{ y: -3 }}
          style={{
            background:
              'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #082F1E) 100%)',
          }}
          className="rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-white flex flex-col justify-between gap-3 sm:gap-4 shadow-sm relative overflow-hidden"
        >
          {/* Subtle circular texture */}
          <svg
            className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.12]"
            viewBox="0 0 320 180"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="270" cy="30" r="52" stroke="white" strokeWidth="1.25" />
            <circle cx="270" cy="30" r="88" stroke="white" strokeWidth="1.25" />
            <circle cx="270" cy="30" r="124" stroke="white" strokeWidth="1" />
            <circle cx="40" cy="165" r="64" stroke="white" strokeWidth="1" />
          </svg>
          <div className="relative z-10 flex items-start justify-between gap-2 sm:gap-3">
            <span className="text-[13px] sm:text-[15px] font-medium text-white/90">Total XP</span>
            <button
              type="button"
              onClick={() => setActiveTab('leaderboard')}
              aria-label="Open Leaderboard"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
          <div className="relative z-10 space-y-2">
            <div className="space-y-1">
              <p className="text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums">
                <AnimatedNumber value={displayXp} format={(n) => Math.round(n).toLocaleString()} />
              </p>
              <p className="text-[11px] sm:text-xs font-normal text-white/80 truncate">
                Level {displayLevel} &bull; {displayCefr} Fluent
              </p>
            </div>
            {(() => {
              const xpIntoLevel = Math.max(0, displayXp) % 150;
              const nextLevelPct = Math.min(100, Math.round((xpIntoLevel / 150) * 100));
              return (
                <div className="space-y-1 pt-0.5">
                  <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-white transition-all duration-500"
                      style={{ width: `${Math.max(xpIntoLevel > 0 ? 4 : 0, nextLevelPct)}%` }}
                    />
                  </div>
                  <p className="text-[10px] font-medium text-white/80 tabular-nums">
                    {xpIntoLevel}/150 XP to Level {displayLevel + 1}
                  </p>
                </div>
              );
            })()}
          </div>
        </motion.div>

        {/* Card 2: Speaking Streak */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.08 }}
          whileHover={{ y: -3 }}
          className="rounded-2xl sm:rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-4 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4 shadow-2xs"
        >
          <div className="flex items-start justify-between gap-2 sm:gap-3">
            <span className="text-[13px] sm:text-[15px] font-medium text-slate-600 dark:text-slate-300">
              Speaking Streak
            </span>
            <button
              type="button"
              onClick={() =>
                setActiveTab(FEATURE_FLAGS.SPEAKING_LAB_ENABLED ? 'speaking' : 'games')
              }
              aria-label={FEATURE_FLAGS.SPEAKING_LAB_ENABLED ? 'Open Speaking Lab' : 'Open Games Hub'}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1">
            <p className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              <AnimatedNumber value={displayStreak} /> {displayStreak === 1 ? 'Day' : 'Days'}
            </p>
            <p className="text-[11px] sm:text-xs font-normal text-slate-500 dark:text-slate-400 truncate">
              Consistent daily practice
            </p>
          </div>
        </motion.div>

        {/* Card 3: Attendance Rate */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.12 }}
          whileHover={{ y: -3 }}
          className="rounded-2xl sm:rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-4 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4 shadow-2xs"
        >
          <div className="flex items-start justify-between gap-2 sm:gap-3">
            <span className="text-[13px] sm:text-[15px] font-medium text-slate-600 dark:text-slate-300">
              Attendance Rate
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              aria-label="Open Profile"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1">
            <p className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              <AnimatedNumber value={displayAttendance} />%
            </p>
            <p className="text-[11px] sm:text-xs font-normal text-slate-500 dark:text-slate-400 truncate">
              {displayBatch}
            </p>
          </div>
        </motion.div>

        {/* Card 4: Pending Homework */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.16 }}
          whileHover={{ y: -3 }}
          className="rounded-2xl sm:rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-4 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4 shadow-2xs"
        >
          <div className="flex items-start justify-between gap-2 sm:gap-3">
            <span className="text-[13px] sm:text-[15px] font-medium text-slate-600 dark:text-slate-300">
              Pending Homework
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('materials')}
              aria-label="Open Study Library"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1">
            <p className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              <AnimatedNumber value={pendingCount} />
            </p>
            <p className="text-[11px] sm:text-xs font-normal text-slate-500 dark:text-slate-400 truncate">
              Awaiting completion
            </p>
          </div>
        </motion.div>
      </div>
            );
          } else if (widgetId === 'activity-tracker') {
            content = (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 h-full">
        {/* Time Spent on Website */}
        <div className="rounded-2xl sm:rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 flex items-center justify-between gap-3 shadow-2xs">
          <div className="space-y-1 min-w-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              Time Spent on Website
            </span>
            <p className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              {formatDuration(studentActivity?.totalTimeSeconds || 0)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Today: {formatDuration(studentActivity?.todayTimeSeconds || 0)} active
            </p>
          </div>
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
              color: 'var(--fernly-accent-text, #0F5132)',
            }}
          >
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* Games Played So Far */}
        <div className="rounded-2xl sm:rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 flex items-center justify-between gap-3 shadow-2xs">
          <div className="space-y-1.5 min-w-0 flex-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              Games Played So Far
            </span>
            <p className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              <AnimatedNumber value={studentActivity?.gamesPlayedCount || 0} />
            </p>
            {studentActivity?.recentGames && studentActivity.recentGames.length > 0 ? (
              <div className="space-y-1 pt-0.5">
                {studentActivity.recentGames.slice(0, 2).map((g, i) => (
                  <div
                    key={`${g.gameId}-${i}`}
                    className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300"
                  >
                    <span className="truncate">{g.gameTitle}</span>
                    {g.xpEarned > 0 && (
                      <span
                        className="shrink-0 font-bold tabular-nums px-1.5 py-0.5 rounded-full text-[10px]"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                          color: 'var(--fernly-accent-text, #0F5132)',
                        }}
                      >
                        +{g.xpEarned} XP
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Play any game to log progress
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('games')}
            aria-label="Open 200+ Games"
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 hover:opacity-85 transition-opacity cursor-pointer"
            style={{
              backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
              color: 'var(--fernly-accent-text, #0F5132)',
            }}
          >
            <Gamepad2 className="w-5 h-5" />
          </button>
        </div>

        {/* Quizzes Solved & Score */}
        <div className="rounded-2xl sm:rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 flex items-center justify-between gap-3 shadow-2xs">
          <div className="space-y-1 min-w-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              Quizzes Solved &amp; Score
            </span>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                <AnimatedNumber value={studentActivity?.quizzesSolvedCount || 0} />
              </p>
              <span
                className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                  color: 'var(--fernly-accent-text, #0F5132)',
                }}
              >
                Avg {studentActivity?.avgQuizScorePct || 0}%
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {studentActivity?.quizAttempts?.[0]
                ? `Latest: ${studentActivity.quizAttempts[0].score}/${studentActivity.quizAttempts[0].total} (${studentActivity.quizAttempts[0].percentage}%)`
                : 'Log scores in Quizzes tab'}
            </p>
          </div>
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
              color: 'var(--fernly-accent-text, #0F5132)',
            }}
          >
            <Trophy className="w-5 h-5" />
          </div>
        </div>
      </div>
            );
          } else if (widgetId === 'weekly-analytics') {
            content = (
            <div className="rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-5 flex flex-col justify-between gap-5 shadow-2xs h-full">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Weekly Speaking Analytics
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {weeklySessionCount > 0
                      ? `${weeklySessionCount} ${weeklySessionCount === 1 ? 'session' : 'sessions'} this week`
                      : 'No sessions logged this week'}
                  </p>
                </div>
                <span
                  style={{
                    backgroundColor: 'var(--accent-soft, #ECFDF5)',
                    color: 'var(--accent, #0F5132)',
                  }}
                  className="px-2.5 py-1 rounded-full text-xs font-medium shrink-0"
                >
                  {peakPct > 0 ? `Peak ${peakPct}%` : 'Peak 0%'}
                </span>
              </div>

              <div className="h-40 flex items-end justify-between gap-2.5 pt-5">
                {weeklyBars.map((bar, idx) => {
                  const isSel = selectedBar === idx;
                  return (
                    <button
                      key={`${bar.day}-${idx}`}
                      type="button"
                      onPointerEnter={() => setSelectedBar(idx)}
                      onClick={() => setSelectedBar(idx)}
                      className="flex-1 flex flex-col items-center gap-2 h-full justify-end cursor-pointer focus:outline-none"
                    >
                      <div className="relative w-full flex-1 flex items-end justify-center">
                        {isSel && (
                          <motion.span
                            layoutId="fy-bar-tip"
                            style={{ backgroundColor: 'var(--accent-dark, #082F1E)' }}
                            transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
                            className="absolute -top-6 px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-xs whitespace-nowrap z-10"
                          >
                            {bar.pct}%
                          </motion.span>
                        )}
                        <div
                          style={{ height: `${bar.heightPct}%` }}
                          className="relative w-full max-w-[34px] rounded-full overflow-hidden"
                        >
                          <motion.span
                            initial={{ y: '101%' }}
                            animate={{ y: '0%' }}
                            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.25 + idx * 0.06 }}
                            style={bar.active ? { backgroundColor: 'var(--accent, #0F5132)' } : undefined}
                            className={`absolute inset-0 rounded-full transition-[filter] hover:brightness-110 ${
                              bar.active
                                ? ''
                                : 'fernly-stripes bg-slate-100 dark:bg-white/5 border border-slate-200/70 dark:border-white/10'
                            }`}
                          />
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold ${
                          isSel
                            ? 'text-slate-900 dark:text-slate-100'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {bar.day}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            );
          } else if (widgetId === 'speaking-drill') {
            content = (
            <div className="rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-5 flex flex-col justify-between gap-5 shadow-2xs h-full">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Today&apos;s Speaking Drill
                  </span>
                  <span
                    style={{
                      backgroundColor: 'var(--accent-soft, #ECFDF5)',
                      color: 'var(--accent, #0F5132)',
                    }}
                    className="px-2.5 py-1 rounded-full text-xs font-medium"
                  >
                    Live Lab
                  </span>
                </div>

                <div className="space-y-1.5 pt-1">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    Check-in with {(displayName || 'Student').trim().split(/\s+/)[0]}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Topic: Introduce yourself &amp; career goals
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>15 min guided session &bull; {liveQuizzes.length} active quizzes</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setActiveTab(FEATURE_FLAGS.SPEAKING_LAB_ENABLED ? 'speaking' : 'games')
                }
                style={{
                  background:
                    'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #082F1E) 100%)',
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-white text-sm font-medium shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Video className="w-4 h-4" />
                <span>
                  {FEATURE_FLAGS.SPEAKING_LAB_ENABLED ? 'Start Speaking' : 'Start Practice'}
                </span>
              </button>
            </div>
            );
          } else if (widgetId === 'active-homework') {
            content = (
            <div className="rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-5 space-y-4 shadow-2xs h-full">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Active Homework
                </h2>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {pendingCount} Pending
                </span>
              </div>

              {displayedHomeworks.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No active homework assigned right now.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {displayedHomeworks.slice(0, 4).map((hw: any) => (
                    <button
                      key={hw.id}
                      type="button"
                      onClick={() => handleToggleHomework(hw)}
                      className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] hover:bg-slate-100/80 dark:hover:bg-white/[0.06] border border-slate-200/60 dark:border-white/10 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          style={
                            hw.completed
                              ? { backgroundColor: 'var(--accent, #0F5132)' }
                              : undefined
                          }
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                            hw.completed
                              ? 'text-white'
                              : 'border border-slate-300 dark:border-white/25 bg-white dark:bg-transparent'
                          }`}
                        >
                          {hw.completed && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-semibold leading-snug ${
                              hw.completed
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            {hw.title}
                          </p>
                          <p className="text-xs text-neutral-500 dark:text-slate-400 truncate">
                            Due {hw.dueDate || 'Today'}
                          </p>
                        </div>
                      </div>

                      <span
                        style={
                          hw.completed
                            ? {
                                backgroundColor: 'var(--accent-soft, #ECFDF5)',
                                color: 'var(--accent, #0F5132)',
                              }
                            : undefined
                        }
                        className={`px-2.5 py-1 rounded-full text-xs font-medium shrink-0 ${
                          hw.completed
                            ? ''
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                        }`}
                      >
                        {hw.completed ? 'Completed' : 'Pending'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            );
          } else if (widgetId === 'course-progress') {
            content = (
            <div className="rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-5 flex flex-col justify-between gap-4 shadow-2xs h-full">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Course Progress
                </h2>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {displayCefr} Track
                </span>
              </div>

              <div className="flex items-center justify-center py-2">
                <div className="relative w-40 h-40 flex items-center justify-center">
                  <svg className="w-40 h-40 -rotate-90" viewBox="0 0 136 136">
                    <circle
                      cx="68"
                      cy="68"
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      className="text-slate-100 dark:text-white/10"
                      strokeWidth="12"
                    />
                    <motion.circle
                      cx="68"
                      cy="68"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--accent, #0F5132)"
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      initial={{ strokeDashoffset: ringCircumference }}
                      animate={{ strokeDashoffset: ringOffset }}
                      transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1], delay: 0.2 }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-4xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      <AnimatedNumber value={displayAttendance} />%
                    </span>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Course Pace
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-4 pt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                  />
                  Completed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: 'var(--accent-dark, #082F1E)' }}
                  />
                  In Progress
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-white/20" />
                  Pending
                </span>
              </div>
            </div>
            );
          } else if (widgetId === 'study-materials') {
            content = (
          <div className="rounded-3xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 p-5 space-y-4 shadow-2xs h-full">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Study Materials
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('materials')}
                style={{
                  backgroundColor: 'var(--accent-soft, #ECFDF5)',
                  color: 'var(--accent, #0F5132)',
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>View All</span>
              </button>
            </div>

            <div className="space-y-2">
              {topMaterials.map((mat) => {
                const safeHref =
                  currentUser &&
                  typeof mat.filePath === 'string' &&
                  (mat.filePath.startsWith('/api/pdf') || mat.filePath.startsWith('https://'))
                    ? mat.filePath
                    : null;

                const inner = (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        style={{
                          backgroundColor: 'var(--accent-soft, #ECFDF5)',
                          color: 'var(--accent, #0F5132)',
                        }}
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      >
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {mat.title}
                        </p>
                        <p className="text-xs text-neutral-500 dark:text-slate-400 truncate">
                          {mat.level} &bull; {mat.category}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </>
                );

                const rowClass =
                  'flex items-center justify-between gap-3 p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-white/[0.04] border border-transparent hover:border-slate-200/70 dark:hover:border-white/10 transition-colors';

                if (!safeHref) {
                  return (
                    <Link key={mat.id} href="/auth/student/login" className={rowClass}>
                      {inner}
                    </Link>
                  );
                }

                return (
                  <a
                    key={mat.id}
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={rowClass}
                  >
                    {inner}
                  </a>
                );
              })}
            </div>
          </div>
            );
          } else if (widgetId === 'focus-timer') {
            content = (
          <div
            style={{
              background:
                'linear-gradient(155deg, var(--accent-dark, #082F1E) 0%, #071510 100%)',
            }}
            className="rounded-3xl p-6 text-white space-y-5 relative overflow-hidden shadow-sm h-full flex flex-col justify-between"
          >
            {/* Subtle arc textures radiating from adjacent corners */}
            <svg
              className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.16]"
              viewBox="0 0 340 220"
              fill="none"
              aria-hidden="true"
            >
              <path d="M0 44 A44 44 0 0 0 44 0" stroke="white" strokeWidth="1.25" />
              <path d="M0 84 A84 84 0 0 0 84 0" stroke="white" strokeWidth="1.25" />
              <path d="M0 124 A124 124 0 0 0 124 0" stroke="white" strokeWidth="1" />
              <path d="M340 176 A44 44 0 0 0 296 220" stroke="white" strokeWidth="1.25" />
              <path d="M340 136 A84 84 0 0 0 256 220" stroke="white" strokeWidth="1.25" />
              <path d="M340 96 A124 124 0 0 0 216 220" stroke="white" strokeWidth="1" />
            </svg>
            <div className="relative z-10 flex items-center justify-between">
              <span className="text-base font-semibold text-white/90">Time Tracker</span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-xs font-medium text-white/80">
                {timerRunning ? 'Active' : 'Ready'}
              </span>
            </div>

            <div className="relative z-10 py-2 text-center">
              <p className="text-3xl font-semibold tracking-wider tabular-nums flex justify-center">
                <span className="flex">
                  {timerDigits.map((d, i) => (
                    <span key={i} className="flex">
                      {i === 2 || i === 4 ? <span className="px-0.5">:</span> : null}
                      <Digit d={d} />
                    </span>
                  ))}
                </span>
              </p>
              <p className="text-xs text-white/65 mt-1">
                Focused speaking &amp; study timer
              </p>
            </div>

            <div className="relative z-10 flex items-center justify-center gap-3">
              <motion.button
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => setTimerRunning((prev) => !prev)}
                aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
                className="w-11 h-11 rounded-full bg-white text-slate-900 hover:bg-white/90 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={timerRunning ? 'pause' : 'play'}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
                  >
                    {timerRunning ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setTimerRunning(false);
                  setElapsedSeconds(0);
                }}
                aria-label="Reset timer"
                className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </motion.button>
            </div>
          </div>
            );
          } else if (widgetId === 'google-business') {
            content = hasGoogleBusinessWidget ? <GoogleBusinessCard variant="full" /> : null;
          }

          if (!content) return null;

          return (
            <motion.div
              key={widgetId}
              layout
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className={`${spanClass} min-w-0`}
            >
              <div
                draggable={isCustomizing}
                onDragStart={
                  isCustomizing
                    ? (e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', widgetId);
                        setDraggedId(widgetId);
                      }
                    : undefined
                }
                onDragOver={
                  isCustomizing
                    ? (e) => {
                        e.preventDefault();
                        if (dragOverId !== widgetId) setDragOverId(widgetId);
                      }
                    : undefined
                }
                onDragLeave={
                  isCustomizing
                    ? () => {
                        if (dragOverId === widgetId) setDragOverId(null);
                      }
                    : undefined
                }
                onDrop={
                  isCustomizing
                    ? (e) => {
                        e.preventDefault();
                        handleDropWidget(widgetId);
                      }
                    : undefined
                }
                onDragEnd={
                  isCustomizing
                    ? () => {
                        setDraggedId(null);
                        setDragOverId(null);
                      }
                    : undefined
                }
                className={`h-full flex flex-col gap-2 min-w-0 rounded-3xl transition-all ${
                  isCustomizing
                    ? `p-1.5 border border-dashed ${
                        isDragOver
                          ? 'border-[var(--accent,#0F5132)] ring-2 ring-[var(--accent,#0F5132)] bg-[var(--fernly-accent-soft,#ECFDF5)]/40'
                          : 'border-slate-300 dark:border-white/20 bg-slate-50/40 dark:bg-white/[0.02]'
                      } ${isDragging ? 'opacity-50 scale-[0.98]' : ''}`
                    : ''
                }`}
              >
                {isCustomizing && (
                  <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-xl bg-white dark:bg-[#141A18] border border-slate-200/80 dark:border-white/10 text-xs select-none cursor-grab active:cursor-grabbing">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                        {meta.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {meta.resizable && (
                        <button
                          type="button"
                          onClick={() => handleCycleSize(widgetId)}
                          title="Resize widget width"
                          aria-label={`Resize ${meta.label} width`}
                          className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-white/15 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <Maximize2 className="w-2.5 h-2.5" />
                          <span>{WIDGET_SIZE_LABELS[size]}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => handleNudgeWidget(widgetId, -1)}
                        title="Move earlier"
                        aria-label={`Move ${meta.label} up`}
                        className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => handleNudgeWidget(widgetId, 1)}
                        title="Move later"
                        aria-label={`Move ${meta.label} down`}
                        className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleHideWidget(widgetId)}
                        title="Hide widget"
                        aria-label={`Hide ${meta.label}`}
                        className="p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className={`flex-1 min-h-0 ${isCustomizing ? 'pointer-events-none opacity-95' : ''}`}>
                  {content}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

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
