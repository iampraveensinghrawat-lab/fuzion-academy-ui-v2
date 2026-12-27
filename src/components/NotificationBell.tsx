'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useAppStore, NotificationItem } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import {
  Bell,
  Check,
  Globe,
  Building2,
  Plus,
  Trash2,
  Clock,
  X,
  Phone,
  Flame,
  ClipboardCheck,
  Video,
  ArrowRight,
} from 'lucide-react';
import toast from 'react-hot-toast';

const READ_STORAGE_KEY = 'fuzion_read_notification_ids';
const PREFS_EVENT_NAME = 'sys-student-notif-prefs-updated';

interface StudentNotifPrefs {
  sessionReminders: boolean;
  homeworkAlerts: boolean;
  batchAnnouncements: boolean;
}

const DEFAULT_STUDENT_PREFS: StudentNotifPrefs = {
  sessionReminders: true,
  homeworkAlerts: true,
  batchAnnouncements: true,
};

interface StudentActivitySnapshot {
  todayTimeSeconds: number;
  todayDate?: string;
  gamesPlayedCount: number;
  quizAttempts?: Array<{ quizId?: string; quizTitle?: string }>;
}

interface QuizSummary {
  id: string;
  title: string;
  url?: string;
  batch?: string;
  questions?: number;
}

interface OnlineMeetingSummary {
  id: string;
  title: string;
  provider?: string;
  teacherName?: string;
  startTime: string;
  endTime: string;
  status?: string;
  joinUrl?: string;
}

type NotificationCategory = 'batch' | 'practice' | 'homework' | 'quiz' | 'meeting';

interface DisplayNotificationItem extends NotificationItem {
  category: NotificationCategory;
  isLive?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

function formatMeetingTiming(startIso: string, endIso: string): { label: string; isLive: boolean } {
  const now = Date.now();
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(startMs)) {
    return { label: 'Scheduled Online', isLive: false };
  }
  const isLive = startMs <= now && (!Number.isFinite(endMs) || endMs >= now);
  const startDate = new Date(startMs);
  const timeStr = startDate.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  if (isLive) {
    return { label: `Live Now • Started ${timeStr}`, isLive: true };
  }
  const today = new Date();
  const isToday =
    startDate.getFullYear() === today.getFullYear() &&
    startDate.getMonth() === today.getMonth() &&
    startDate.getDate() === today.getDate();
  if (isToday) {
    return { label: `Today • ${timeStr}`, isLive: false };
  }
  const dateStr = startDate.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
  return { label: `${dateStr} • ${timeStr}`, isLive: false };
}

export default function NotificationBell() {
  const {
    notifications: storeNotifications = [],
    homeworks = [],
    studentBatch,
    setActiveTab,
    addNotification,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
  } = useAppStore();
  const { currentUser } = useAuthStore();
  const brand = useTenantBranding();
  const readStorageKey = `${READ_STORAGE_KEY}:${brand.slug || 'default'}`;
  const prefsStorageKey = `fuzion_notification_prefs:${brand.slug || 'default'}`;

  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'online' | 'offline'>('all');
  const [showPostForm, setShowPostForm] = useState(false);
  const [cloudNotifications, setCloudNotifications] = useState<NotificationItem[] | null>(null);
  const [readIds, setReadIds] = useState<string[]>([]);

  // Persisted student notification preferences
  const [studentPrefs, setStudentPrefs] = useState<StudentNotifPrefs>(DEFAULT_STUDENT_PREFS);

  // Live student notification data sources
  const [studentActivity, setStudentActivity] = useState<StudentActivitySnapshot | null>(null);
  const [activityLoaded, setActivityLoaded] = useState(false);
  const [liveQuizzes, setLiveQuizzes] = useState<QuizSummary[]>([]);
  const [upcomingMeetings, setUpcomingMeetings] = useState<OnlineMeetingSummary[]>([]);

  const isStaff =
    currentUser?.role === 'teacher' ||
    currentUser?.role === 'admin';
  const isStudent = currentUser?.role === 'student';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(readStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setReadIds(Array.isArray(parsed) ? parsed.map(String) : []);
    } catch {
      setReadIds([]);
    }
  }, [readStorageKey]);

  // Hydrate notification preferences from localStorage + API, and react to live toggle changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw =
        window.localStorage.getItem(prefsStorageKey) ||
        window.localStorage.getItem('fuzion_notification_prefs');
      if (raw) {
        const parsed = JSON.parse(raw);
        setStudentPrefs({
          sessionReminders:
            typeof parsed.sessionReminders === 'boolean' ? parsed.sessionReminders : true,
          homeworkAlerts:
            typeof parsed.homeworkAlerts === 'boolean' ? parsed.homeworkAlerts : true,
          batchAnnouncements:
            typeof parsed.batchAnnouncements === 'boolean' ? parsed.batchAnnouncements : true,
        });
      }
    } catch {
      setStudentPrefs(DEFAULT_STUDENT_PREFS);
    }

    const handlePrefsUpdate = (event: Event) => {
      const custom = event as CustomEvent<Partial<StudentNotifPrefs> | undefined>;
      const detail = custom.detail;
      if (detail && typeof detail === 'object') {
        setStudentPrefs((prev) => ({
          sessionReminders:
            typeof detail.sessionReminders === 'boolean'
              ? detail.sessionReminders
              : prev.sessionReminders,
          homeworkAlerts:
            typeof detail.homeworkAlerts === 'boolean'
              ? detail.homeworkAlerts
              : prev.homeworkAlerts,
          batchAnnouncements:
            typeof detail.batchAnnouncements === 'boolean'
              ? detail.batchAnnouncements
              : prev.batchAnnouncements,
        }));
      }
    };

    window.addEventListener(PREFS_EVENT_NAME, handlePrefsUpdate);
    return () => {
      window.removeEventListener(PREFS_EVENT_NAME, handlePrefsUpdate);
    };
  }, [prefsStorageKey]);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    fetch('/api/notifications/preferences', {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.preferences) return;
        const nextPrefs: StudentNotifPrefs = {
          sessionReminders:
            typeof data.preferences.sessionReminders === 'boolean'
              ? data.preferences.sessionReminders
              : true,
          homeworkAlerts:
            typeof data.preferences.homeworkAlerts === 'boolean'
              ? data.preferences.homeworkAlerts
              : true,
          batchAnnouncements:
            typeof data.preferences.batchAnnouncements === 'boolean'
              ? data.preferences.batchAnnouncements
              : true,
        };
        setStudentPrefs(nextPrefs);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(prefsStorageKey, JSON.stringify(nextPrefs));
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [currentUser, prefsStorageKey]);

  // Listen to live student activity updates (heartbeats / game completions / quiz logs)
  useEffect(() => {
    if (typeof window === 'undefined' || !isStudent) return;
    const onActivityUpdated = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      const act = detail?.activity ?? detail;
      if (act && typeof act === 'object') {
        setStudentActivity({
          todayTimeSeconds: Number(act.todayTimeSeconds) || 0,
          todayDate: typeof act.todayDate === 'string' ? act.todayDate : undefined,
          gamesPlayedCount: Number(act.gamesPlayedCount) || 0,
          quizAttempts: Array.isArray(act.quizAttempts) ? act.quizAttempts : undefined,
        });
        setActivityLoaded(true);
      }
    };
    window.addEventListener('fuzion-activity-updated', onActivityUpdated);
    return () => {
      window.removeEventListener('fuzion-activity-updated', onActivityUpdated);
    };
  }, [isStudent]);

  // New notification form state
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<'online' | 'offline' | 'hybrid'>('online');
  const [timing, setTiming] = useState('');
  const [message, setMessage] = useState('');

  const dropdownRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    setCloudNotifications(null);
  }, [brand.slug]);

  // Fetch academy-scoped batch announcements
  useEffect(() => {
    let active = true;
    fetch(
      `/api/notifications?academy=${encodeURIComponent(brand.slug)}&t=${Date.now()}`,
      { cache: 'no-store', credentials: 'include' }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.notifications)) return;
        setCloudNotifications(data.notifications);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, brand.slug]);

  // Fetch real student activity, quizzes, and upcoming online classes when logged in as a student
  useEffect(() => {
    if (!isStudent) {
      setStudentActivity(null);
      setActivityLoaded(false);
      setLiveQuizzes([]);
      setUpcomingMeetings([]);
      return;
    }

    let active = true;

    if (studentPrefs.sessionReminders || studentPrefs.homeworkAlerts) {
      fetch('/api/student-activity', { cache: 'no-store', credentials: 'include' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active) return;
          if (data?.activity && typeof data.activity === 'object') {
            setStudentActivity({
              todayTimeSeconds: Number(data.activity.todayTimeSeconds) || 0,
              todayDate:
                typeof data.activity.todayDate === 'string' ? data.activity.todayDate : undefined,
              gamesPlayedCount: Number(data.activity.gamesPlayedCount) || 0,
              quizAttempts: Array.isArray(data.activity.quizAttempts)
                ? data.activity.quizAttempts
                : undefined,
            });
          } else {
            setStudentActivity({ todayTimeSeconds: 0, gamesPlayedCount: 0 });
          }
          setActivityLoaded(true);
        })
        .catch(() => {});
    }

    if (studentPrefs.homeworkAlerts) {
      fetch('/api/quizzes', { cache: 'no-store', credentials: 'include' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !Array.isArray(data?.quizzes)) return;
          setLiveQuizzes(data.quizzes);
        })
        .catch(() => {});
    } else {
      setLiveQuizzes([]);
    }

    if (
      studentPrefs.batchAnnouncements &&
      FEATURE_FLAGS.ONLINE_CLASSES_ENABLED &&
      brand.features.onlineClasses
    ) {
      fetch('/api/online-classes/meetings', { cache: 'no-store', credentials: 'include' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !Array.isArray(data?.meetings)) return;
          const now = Date.now();
          const upcoming = (data.meetings as OnlineMeetingSummary[])
            .filter((m) => {
              if (!m || m.status === 'cancelled') return false;
              const endMs = Date.parse(m.endTime || '');
              const startMs = Date.parse(m.startTime || '');
              if (Number.isFinite(endMs)) return endMs >= now;
              if (Number.isFinite(startMs)) return startMs + 60 * 60_000 >= now;
              return false;
            })
            .sort((a, b) => (Date.parse(a.startTime) || 0) - (Date.parse(b.startTime) || 0));
          setUpcomingMeetings(upcoming);
        })
        .catch(() => {});
    } else {
      setUpcomingMeetings([]);
    }

    return () => {
      active = false;
    };
  }, [
    isStudent,
    isOpen,
    studentPrefs.sessionReminders,
    studentPrefs.homeworkAlerts,
    studentPrefs.batchAnnouncements,
    brand.features.onlineClasses,
  ]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const notifications: DisplayNotificationItem[] = useMemo(() => {
    const items: DisplayNotificationItem[] = [];

    if (isStudent) {
      // 1. Daily Practice Reminder (when sessionReminders is ON)
      if (studentPrefs.sessionReminders && activityLoaded) {
        const todayTimeSeconds = studentActivity?.todayTimeSeconds ?? 0;
        const gamesPlayedCount = studentActivity?.gamesPlayedCount ?? 0;
        if (todayTimeSeconds < 300 && gamesPlayedCount === 0) {
          const todayKey =
            studentActivity?.todayDate || new Date().toISOString().slice(0, 10);
          const minsDone = Math.floor(todayTimeSeconds / 60);
          items.push({
            id: `student-daily-practice-${todayKey}`,
            title: 'Daily Practice Reminder',
            message:
              'Complete at least 5 minutes of practice or 1 interactive game today to keep your learning streak alive.',
            mode: 'online',
            timing:
              minsDone > 0
                ? `${minsDone} min / 5 min completed today`
                : '0 min completed today • 5 min daily goal',
            createdAt: 'Today',
            read: readSet.has(`student-daily-practice-${todayKey}`),
            category: 'practice',
            actionLabel: 'Start Practice',
            onAction: () => {
              setActiveTab(brand.features.gamesLibrary ? 'games' : 'dashboard');
              setIsOpen(false);
            },
          });
        }
      }

      // 2. Online Meetings & Live Class Reminders (when batchAnnouncements is ON)
      if (studentPrefs.batchAnnouncements && upcomingMeetings.length > 0) {
        for (const meeting of upcomingMeetings.slice(0, 4)) {
          const { label, isLive } = formatMeetingTiming(meeting.startTime, meeting.endTime);
          const providerLabel = meeting.provider === 'zoom' ? 'Zoom' : 'Google Meet';
          const notifId = `student-meeting-${meeting.id}`;
          items.push({
            id: notifId,
            title: isLive ? `Live Now: ${meeting.title}` : `Upcoming Class: ${meeting.title}`,
            message: meeting.teacherName
              ? `Hosted by ${meeting.teacherName} on ${providerLabel}. Join on time to stay on track.`
              : `Scheduled live online class on ${providerLabel}.`,
            mode: 'online',
            timing: label,
            createdAt: isLive ? 'LIVE' : 'Upcoming',
            read: readSet.has(notifId),
            category: 'meeting',
            isLive,
            actionLabel: isLive ? 'Join Class' : 'View Classes',
            onAction: () => {
              setActiveTab('online-classes');
              setIsOpen(false);
            },
          });
        }
      }

      // 3. Homework & Quiz Alerts (when homeworkAlerts is ON)
      if (studentPrefs.homeworkAlerts) {
        const activeBatch = currentUser?.batch || studentBatch;
        const incompleteHomeworks = homeworks.filter(
          (hw) =>
            !hw.completed &&
            (!activeBatch || !hw.batch || hw.batch === 'All Batches' || hw.batch === activeBatch)
        );
        if (incompleteHomeworks.length > 0) {
          const hwId = `student-homework-pending-${incompleteHomeworks.length}`;
          const previewTitles = incompleteHomeworks
            .slice(0, 2)
            .map((h) => h.title)
            .join(' • ');
          items.push({
            id: hwId,
            title: `${incompleteHomeworks.length} Pending Homework Task${
              incompleteHomeworks.length > 1 ? 's' : ''
            }`,
            message: previewTitles,
            mode: 'online',
            timing: incompleteHomeworks[0]?.dueDate
              ? `Next due: ${incompleteHomeworks[0].dueDate}`
              : 'Action required',
            createdAt: 'Pending',
            read: readSet.has(hwId),
            category: 'homework',
            actionLabel: 'Open Dashboard',
            onAction: () => {
              setActiveTab('dashboard');
              setIsOpen(false);
            },
          });
        }

        const completedQuizKeys = new Set<string>();
        for (const attempt of studentActivity?.quizAttempts || []) {
          if (attempt.quizId) completedQuizKeys.add(attempt.quizId.toLowerCase());
          if (attempt.quizTitle) completedQuizKeys.add(attempt.quizTitle.toLowerCase());
        }

        const pendingQuizzes = liveQuizzes.filter((q) => {
          const batchMatch = !q.batch || q.batch === 'All Batches' || q.batch === activeBatch;
          if (!batchMatch) return false;
          if (q.id && completedQuizKeys.has(q.id.toLowerCase())) return false;
          if (q.title && completedQuizKeys.has(q.title.toLowerCase())) return false;
          return true;
        });

        for (const quiz of pendingQuizzes.slice(0, 3)) {
          const quizNotifId = `student-quiz-${quiz.id}`;
          items.push({
            id: quizNotifId,
            title: `Quiz Alert: ${quiz.title}`,
            message: `Assigned for ${quiz.batch || 'All Batches'} (${
              quiz.questions || 15
            } questions). Complete to earn XP.`,
            mode: 'online',
            timing: `${quiz.questions || 15} Questions`,
            createdAt: 'Quiz',
            read: readSet.has(quizNotifId),
            category: 'quiz',
            actionLabel: 'Take Quiz',
            onAction: () => {
              if (quiz.url && /^https?:\/\//i.test(quiz.url)) {
                window.open(quiz.url, '_blank', 'noopener,noreferrer');
              } else {
                setActiveTab('dashboard');
              }
              setIsOpen(false);
            },
          });
        }
      }
    }

    // 4. Academy-scoped batch announcements (hidden for students when batchAnnouncements is OFF)
    const showBatchUpdates = !isStudent || studentPrefs.batchAnnouncements;
    if (showBatchUpdates) {
      const rawBatch =
        cloudNotifications ?? (brand.isDefault ? storeNotifications : []);
      for (const n of rawBatch) {
        items.push({
          ...n,
          read: Boolean(n.read) || readSet.has(n.id),
          category: 'batch',
        });
      }
    }

    return items;
  }, [
    isStudent,
    studentPrefs.sessionReminders,
    studentPrefs.homeworkAlerts,
    studentPrefs.batchAnnouncements,
    activityLoaded,
    studentActivity,
    upcomingMeetings,
    homeworks,
    liveQuizzes,
    currentUser?.batch,
    studentBatch,
    cloudNotifications,
    brand.isDefault,
    brand.features.gamesLibrary,
    storeNotifications,
    readSet,
    setActiveTab,
  ]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const persistReadIds = (ids: string[]) => {
    setReadIds(ids);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(readStorageKey, JSON.stringify(ids));
      } catch {}
    }
  };

  const handleMarkOneRead = (id: string) => {
    if (!readSet.has(id)) {
      persistReadIds([...readIds, id]);
    }
    markNotificationRead(id);
  };

  const handleMarkAllRead = () => {
    const allIds = Array.from(new Set([...readIds, ...notifications.map((n) => n.id)]));
    persistReadIds(allIds);
    markAllNotificationsRead();
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        (!panelRef.current || !panelRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const filteredNotifications = notifications.filter((n) => {
    if (filterMode === 'all') return true;
    if (filterMode === 'online') return n.mode === 'online' || n.mode === 'hybrid';
    if (filterMode === 'offline') return n.mode === 'offline' || n.mode === 'hybrid';
    return true;
  });

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      toast.error('Please enter both a title and update message.');
      return;
    }

    const payload = {
      title: title.trim(),
      message: message.trim(),
      mode,
      timing: timing.trim() || undefined,
    };

    try {
      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.notifications)) {
          setCloudNotifications(data.notifications);
        }
      }
    } catch {}

    if (brand.isDefault) {
      addNotification(payload);
    }
    toast.success('Batch update published to notifications!');
    setTitle('');
    setTiming('');
    setMessage('');
    setShowPostForm(false);
  };

  const getCategoryBadge = (item: DisplayNotificationItem) => {
    if (item.category === 'practice') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          <Flame className="w-3 h-3" />
          Daily Practice
        </span>
      );
    }
    if (item.category === 'homework' || item.category === 'quiz') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
          <ClipboardCheck className="w-3 h-3" />
          {item.category === 'homework' ? 'Homework' : 'Quiz Alert'}
        </span>
      );
    }
    if (item.category === 'meeting') {
      return (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
            item.isLive
              ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
              : 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
          }`}
        >
          <Video className="w-3 h-3" />
          {item.isLive ? 'Live Class' : 'Online Meeting'}
        </span>
      );
    }
    if (item.mode === 'online') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          Online Batch
        </span>
      );
    }
    if (item.mode === 'offline') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          Offline Batch
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300">
        Online + Offline
      </span>
    );
  };

  const panelStyle: React.CSSProperties = {
    backgroundColor: 'var(--fernly-surface, #FDFDFC)',
    borderColor: 'var(--fernly-border, #E3E7E4)',
    color: 'var(--fernly-text, #131A15)',
  };

  const panelContent = (
    <>
          {/* Botanical Accent Header with Concentric Contour Rings */}
          <div
            className="relative overflow-hidden text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-2 sm:gap-3 shrink-0"
            style={{
              background:
                'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #072819) 100%)',
            }}
          >
            <svg
              className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.14]"
              viewBox="0 0 400 120"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="350" cy="40" r="42" stroke="white" strokeWidth="1.2" />
              <circle cx="350" cy="40" r="72" stroke="white" strokeWidth="1.2" />
              <circle cx="350" cy="40" r="102" stroke="white" strokeWidth="1" />
            </svg>

            <div className="relative z-10 min-w-0">
              <h3 className="text-[15px] font-bold tracking-tight truncate">
                {isStudent ? 'Notifications & Reminders' : 'Batch & Academy Updates'}
              </h3>
              <p className="text-xs text-white/80 mt-0.5">
                {unreadCount > 0
                  ? `${unreadCount} unread notification${unreadCount > 1 ? 's' : ''}`
                  : 'All caught up!'}
              </p>
            </div>

            <div className="relative z-10 flex items-center gap-1.5 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    handleMarkAllRead();
                    toast.success('All notifications marked as read');
                  }}
                  className="text-[11px] bg-white/15 hover:bg-white/25 border border-white/20 px-3 py-1.5 rounded-full font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Mark all as read"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 hover:bg-white/15 rounded-full text-white/80 hover:text-white transition-colors cursor-pointer"
                aria-label="Close notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Segmented Filter Bar + Staff Post Button */}
          <div
            className="px-3.5 sm:px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
            style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
          >
            <div
              className="flex-1 grid grid-cols-3 gap-1 p-1 rounded-xl border"
              style={{
                backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                borderColor: 'var(--fernly-border, #E3E7E4)',
              }}
            >
              {[
                { id: 'all' as const, label: 'All Updates', icon: null },
                { id: 'online' as const, label: 'Online', icon: Globe },
                { id: 'offline' as const, label: 'Offline', icon: Building2 },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = filterMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className="py-1.5 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--accent, #0F5132)',
                            color: '#ffffff',
                          }
                        : {
                            color: 'var(--fernly-text-muted, #646D67)',
                          }
                    }
                  >
                    {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {isStaff && (
              <button
                type="button"
                onClick={() => setShowPostForm((prev) => !prev)}
                className="px-2.5 py-2 rounded-xl text-white text-[11px] font-bold flex items-center gap-1 shrink-0 transition-opacity hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showPostForm ? 'Cancel' : 'New'}</span>
              </button>
            )}
          </div>

          {/* Staff: Post New Online/Offline Batch Update Form */}
          {isStaff && showPostForm && (
            <form
              onSubmit={handlePublish}
              className="p-4 border-b space-y-2.5"
              style={{
                backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                borderColor: 'var(--fernly-border, #E3E7E4)',
              }}
            >
              <div className="text-xs font-bold">Publish New Batch / Academy Update</div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title (e.g., New IELTS Evening Batch)"
                className="w-full px-3 py-2 text-xs rounded-xl border focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                }}
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'online' | 'offline' | 'hybrid')}
                  className="px-2.5 py-2 text-xs rounded-xl border font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                >
                  <option value="online">Online Batch</option>
                  <option value="offline">Offline Batch</option>
                  <option value="hybrid">Online + Offline</option>
                </select>
                <input
                  type="text"
                  value={timing}
                  onChange={(e) => setTiming(e.target.value)}
                  placeholder="Timing (e.g., 7:00 PM IST)"
                  className="px-2.5 py-2 text-xs rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                />
              </div>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Batch details, starting date, or seat info..."
                rows={2}
                className="w-full px-3 py-2 text-xs rounded-xl border focus:outline-none resize-none"
                style={{
                  backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                }}
                required
              />
              <button
                type="submit"
                className="w-full py-2 text-white text-xs font-bold rounded-xl transition-opacity hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                Publish Notification
              </button>
            </form>
          )}

          {/* Notifications List */}
          <div
            className="flex-1 min-h-0 max-h-[340px] sm:max-h-none overflow-y-auto divide-y"
            style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
          >
            {filteredNotifications.length === 0 ? (
              <div
                className="py-10 px-4 text-center"
                style={{ color: 'var(--fernly-text-muted, #646D67)' }}
              >
                <Bell className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-xs font-medium">
                  {isStudent &&
                  !studentPrefs.sessionReminders &&
                  !studentPrefs.homeworkAlerts &&
                  !studentPrefs.batchAnnouncements
                    ? 'All student notification alerts are turned off in Settings.'
                    : 'No updates in this category right now.'}
                </p>
              </div>
            ) : (
              filteredNotifications.map((item) => (
                <div
                  key={item.id}
                  onClick={() => !item.read && handleMarkOneRead(item.id)}
                  className="px-4 py-3.5 transition-colors cursor-pointer relative group hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                  style={
                    !item.read
                      ? { backgroundColor: 'var(--accent-soft, rgba(15, 81, 50, 0.04))' }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {!item.read && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                          title="Unread"
                        />
                      )}
                      {getCategoryBadge(item)}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="text-[11px] font-medium"
                        style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                      >
                        {item.createdAt}
                      </span>
                      {isStaff && item.category === 'batch' && (
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            deleteNotification(item.id);
                            setCloudNotifications((prev) =>
                              prev ? prev.filter((n) => n.id !== item.id) : prev
                            );
                            fetch(`/api/notifications?id=${encodeURIComponent(item.id)}`, {
                              method: 'DELETE',
                              credentials: 'include',
                            }).catch(() => {});
                            toast.success('Update removed');
                          }}
                          className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors opacity-0 group-hover:opacity-100"
                          title="Delete update"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h4 className="text-[13px] font-bold leading-snug mb-1">{item.title}</h4>

                  <p
                    className="text-xs leading-relaxed mb-2"
                    style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                  >
                    {item.message}
                  </p>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    {item.timing && (
                      <div
                        className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border"
                        style={{
                          backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                          borderColor: 'var(--fernly-border, #E3E7E4)',
                          color: 'var(--fernly-text-muted, #646D67)',
                        }}
                      >
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{item.timing}</span>
                      </div>
                    )}

                    {item.actionLabel && item.onAction && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMarkOneRead(item.id);
                          item.onAction?.();
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full text-white transition-opacity hover:opacity-90 cursor-pointer"
                        style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                      >
                        <span>{item.actionLabel}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer CTA */}
          <div
            className="px-4 py-3 border-t flex items-center justify-between text-xs shrink-0"
            style={{
              backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
              borderColor: 'var(--fernly-border, #E3E7E4)',
            }}
          >
            <span style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
              Need batch admission details?
            </span>
            {brand.helpline ? (
              <a
                href={brand.helplineTel || `tel:${brand.helpline}`}
                className="inline-flex items-center gap-1.5 font-bold hover:opacity-80 transition-opacity"
                style={{ color: 'var(--accent, #0F5132)' }}
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{brand.helpline}</span>
              </a>
            ) : (
              <span
                className="font-bold truncate"
                style={{ color: 'var(--accent, #0F5132)' }}
              >
                {brand.name}
              </span>
            )}
          </div>
    </>
  );

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Notifications and Batch Updates"
        aria-expanded={isOpen}
        className="relative p-1.5 sm:p-2 rounded-xl border transition-colors cursor-pointer"
        style={
          isOpen
            ? {
                backgroundColor: 'var(--accent, #0F5132)',
                borderColor: 'var(--accent, #0F5132)',
                color: '#ffffff',
              }
            : {
                backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                borderColor: 'var(--fernly-border, #E3E7E4)',
                color: 'var(--fernly-text, #131A15)',
              }
        }
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-white dark:ring-[#141A18]"
            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notifications Dropdown Panel — Direction 1: Fernly Botanical Header */}
      {isOpen &&
        (isMobile && typeof document !== 'undefined' ? (
          createPortal(
            <>
              <div
                className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-[1px]"
                onClick={() => setIsOpen(false)}
                aria-hidden="true"
              />
              <div
                ref={panelRef}
                className="fixed inset-x-3 top-[4.25rem] z-[61] max-h-[calc(100dvh-5.5rem)] flex flex-col rounded-3xl shadow-2xl border overflow-hidden"
                style={panelStyle}
              >
                {panelContent}
              </div>
            </>,
            document.body
          )
        ) : (
          <div
            ref={panelRef}
            className="absolute right-0 mt-2.5 w-[400px] max-h-[min(80vh,620px)] flex flex-col rounded-3xl shadow-2xl border overflow-hidden z-50"
            style={panelStyle}
          >
            {panelContent}
          </div>
        ))}
    </div>
  );
}
