'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import FernlyShell, {
  FernlyCustomNavItem,
  ShellNotificationPrefItem,
} from '@/components/FernlyShell';
import FacultyPortalTab from '@/components/FacultyPortalTab';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useStudentRealtimeSync } from '@/lib/useStudentRealtimeSync';
import { useTenantBranding, withAcademyParam } from '@/lib/useTenantBranding';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { GAMES_CATALOG, GameItem } from '@/lib/gamesData';
import { STUDY_MATERIALS, StudyMaterial } from '@/lib/materialsData';
import {
  LayoutDashboard,
  Users,
  Gamepad2,
  BookOpen,
  Trophy,
  Briefcase,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileText,
  Play,
  ExternalLink,
  Layers,
  ClipboardCheck,
  Sparkles,
  Video,
  PlayCircle,
  Copy,
} from 'lucide-react';

function TabLoadingSkeleton() {
  return (
    <div className="w-full space-y-5 animate-pulse py-2">
      <div className="h-24 rounded-3xl bg-slate-200/70 dark:bg-white/10" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-44 rounded-3xl bg-slate-200/60 dark:bg-white/5" />
        <div className="h-44 rounded-3xl bg-slate-200/60 dark:bg-white/5" />
      </div>
    </div>
  );
}

const GamesHubTab = dynamic(() => import('@/components/GamesHubTab'), {
  ssr: false,
  loading: () => <TabLoadingSkeleton />,
});
const MaterialsTab = dynamic(() => import('@/components/MaterialsTab'), {
  ssr: false,
  loading: () => <TabLoadingSkeleton />,
});
const LeaderboardTab = dynamic(() => import('@/components/LeaderboardTab'), {
  ssr: false,
  loading: () => <TabLoadingSkeleton />,
});
const GameModal = dynamic(() => import('@/components/GameModal'), { ssr: false });
const OnlineClassesModule = dynamic(() => import('@/components/OnlineClassesModule'), {
  ssr: false,
  loading: () => <TabLoadingSkeleton />,
});
const StaffRecordedLecturesTab = dynamic(
  () => import('@/components/lectures/StaffRecordedLecturesTab'),
  {
    ssr: false,
    loading: () => <TabLoadingSkeleton />,
  }
);

type TeacherSection = 'overview' | 'faculty' | 'online-classes' | 'recorded-lectures' | 'games' | 'materials' | 'leaderboard';

interface BatchSummary {
  id: string;
  name: string;
  mode?: string;
  timing?: string;
  level?: string;
}

interface StudentActivitySummary {
  studentCode?: string;
  studentEmail?: string;
  totalTimeSeconds: number;
  todayTimeSeconds: number;
  gamesPlayedCount: number;
  quizzesSolvedCount: number;
  avgQuizScorePct: number;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

export default function TeacherDashboardPage() {
  const router = useRouter();
  const brand = useTenantBranding();
  const {
    activeTab,
    setActiveTab,
    students,
    customGames,
    deletedGameIds,
    customMaterials,
    deletedMaterialIds,
    openGame,
  } = useAppStore();
  const { currentUser, logout } = useAuthStore();

  useStudentRealtimeSync();

  const [activeSection, setActiveSection] = useState<TeacherSection>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [cloudGames, setCloudGames] = useState<GameItem[]>([]);
  const [cloudDeletedGameIds, setCloudDeletedGameIds] = useState<string[]>([]);
  const [cloudMaterials, setCloudMaterials] = useState<StudyMaterial[]>([]);
  const [homeworkCount, setHomeworkCount] = useState<number>(0);
  const [activityByKey, setActivityByKey] = useState<Record<string, StudentActivitySummary>>({});

  const lastAcademySlugRef = useRef('');
  useEffect(() => {
    if (currentUser?.academySlug) {
      lastAcademySlugRef.current = currentUser.academySlug;
    }
  }, [currentUser?.academySlug]);

  const [authChecked, setAuthChecked] = useState(false);
  useEffect(() => {
    setAuthChecked(true);
  }, []);

  useEffect(() => {
    if (!authChecked) return;
    if (!currentUser || currentUser.role !== 'teacher') {
      let fallbackSlug = '';
      try {
        fallbackSlug = window.sessionStorage.getItem('fa_active_academy_slug') || '';
      } catch {}
      router.replace(
        withAcademyParam('/auth/teacher/login', lastAcademySlugRef.current || fallbackSlug)
      );
    }
  }, [authChecked, currentUser, router]);

  // Keep deep-links from FacultyPortalTab and OAuth callbacks working
  useEffect(() => {
    if (activeTab === 'games' || activeTab === 'materials' || activeTab === 'leaderboard') {
      setActiveSection(activeTab);
    } else if (FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && activeTab === 'online-classes') {
      setActiveSection('online-classes');
    }
  }, [activeTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sectionParam = new URLSearchParams(window.location.search).get('section');
    if (FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && sectionParam === 'online-classes') {
      setActiveSection('online-classes');
    } else if (brand.features.recordedLectures && sectionParam === 'recorded-lectures') {
      setActiveSection('recorded-lectures');
    }
  }, [brand.features.recordedLectures]);

  // Fetch live batches, games, PDFs, homework & student engagement metrics for the Teacher Dashboard
  useEffect(() => {
    let active = true;
    const ts = Date.now();

    const fetchJsonWithStatus = async (url: string) => {
      const r = await fetch(url, { cache: 'no-store', credentials: 'include' });
      const data = await r.json().catch(() => null);
      return { status: r.status, ok: r.ok, data };
    };

    Promise.allSettled([
      fetchJsonWithStatus(`/api/batches?t=${ts}`),
      fetchJsonWithStatus(`/api/games?t=${ts}`),
      fetchJsonWithStatus(`/api/materials?t=${ts}`),
      fetchJsonWithStatus(`/api/homework?mode=faculty&t=${ts}`),
      fetchJsonWithStatus(`/api/student-activity?t=${ts}`),
    ]).then(([batchesRes, gamesRes, materialsRes, hwRes, activityRes]) => {
      if (!active) return;

      const hasSessionExpired =
        (batchesRes.status === 'fulfilled' && batchesRes.value.status === 401) ||
        (gamesRes.status === 'fulfilled' && gamesRes.value.status === 401);

      if (hasSessionExpired) {
        let fallbackSlug = '';
        try {
          fallbackSlug = window.sessionStorage.getItem('fa_active_academy_slug') || '';
        } catch {}
        const slug = lastAcademySlugRef.current || fallbackSlug;
        logout();
        router.replace(withAcademyParam('/auth/teacher/login', slug));
        return;
      }

      if (batchesRes.status === 'fulfilled' && batchesRes.value.ok && Array.isArray(batchesRes.value.data?.batches)) {
        setBatches(batchesRes.value.data.batches);
      }
      if (gamesRes.status === 'fulfilled' && gamesRes.value.ok) {
        if (Array.isArray(gamesRes.value.data?.games)) setCloudGames(gamesRes.value.data.games);
        if (Array.isArray(gamesRes.value.data?.deletedIds)) {
          setCloudDeletedGameIds(gamesRes.value.data.deletedIds);
        }
      }
      if (materialsRes.status === 'fulfilled' && materialsRes.value.ok && Array.isArray(materialsRes.value.data?.materials)) {
        setCloudMaterials(materialsRes.value.data.materials);
      }
      if (hwRes.status === 'fulfilled' && hwRes.value.ok && Array.isArray(hwRes.value.data?.homeworks)) {
        setHomeworkCount(hwRes.value.data.homeworks.length);
      }
      if (activityRes.status === 'fulfilled' && activityRes.value.ok && Array.isArray(activityRes.value.data?.list)) {
        const map: Record<string, StudentActivitySummary> = {};
        for (const item of activityRes.value.data.list as StudentActivitySummary[]) {
          if (item.studentCode) map[item.studentCode.toLowerCase()] = item;
          if (item.studentEmail) map[item.studentEmail.toLowerCase()] = item;
        }
        setActivityByKey(map);
      }
    });

    return () => {
      active = false;
    };
  }, [logout, router]);

  const allGames = useMemo(() => {
    const blocked = new Set([...(deletedGameIds || []), ...cloudDeletedGameIds]);
    const byId = new Map<string, GameItem>();
    for (const g of [...cloudGames, ...(customGames || []), ...GAMES_CATALOG]) {
      if (g?.id && !blocked.has(g.id) && !byId.has(g.id)) {
        byId.set(g.id, g);
      }
    }
    return Array.from(byId.values());
  }, [cloudGames, customGames, deletedGameIds, cloudDeletedGameIds]);

  const allMaterials = useMemo(() => {
    const blocked = new Set(deletedMaterialIds || []);
    const byId = new Map<string, StudyMaterial>();
    for (const m of [...cloudMaterials, ...(customMaterials || []), ...STUDY_MATERIALS]) {
      if (m?.id && !blocked.has(m.id) && !byId.has(m.id)) {
        byId.set(m.id, m);
      }
    }
    return Array.from(byId.values());
  }, [cloudMaterials, customMaterials, deletedMaterialIds]);

  const totalStudents = students.length;

  const avgAttendance = useMemo(() => {
    if (students.length === 0) return 0;
    const sum = students.reduce((acc, s) => acc + (Number(s.attendance) || 0), 0);
    return Math.round(sum / students.length);
  }, [students]);

  const batchMetrics = useMemo(() => {
    const map = new Map<string, { name: string; count: number; totalAtt: number; mode?: string }>();
    for (const b of batches) {
      map.set(b.name, { name: b.name, count: 0, totalAtt: 0, mode: b.mode });
    }
    for (const s of students) {
      const batchName = s.batch || 'Unassigned';
      const entry = map.get(batchName) || { name: batchName, count: 0, totalAtt: 0 };
      entry.count += 1;
      entry.totalAtt += Number(s.attendance) || 0;
      map.set(batchName, entry);
    }
    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        avgAtt: entry.count > 0 ? Math.round(entry.totalAtt / entry.count) : 0,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [batches, students]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredStudents = useMemo(() => {
    const list = normalizedQuery
      ? students.filter(
          (s) =>
            s.name?.toLowerCase().includes(normalizedQuery) ||
            s.email?.toLowerCase().includes(normalizedQuery) ||
            s.batch?.toLowerCase().includes(normalizedQuery) ||
            s.studentCode?.toLowerCase().includes(normalizedQuery)
        )
      : students;
    return list.slice(0, 6);
  }, [students, normalizedQuery]);

  const featuredGames = useMemo(() => {
    const list = normalizedQuery
      ? allGames.filter(
          (g) =>
            g.title.toLowerCase().includes(normalizedQuery) ||
            g.category.toLowerCase().includes(normalizedQuery) ||
            g.cefrLevel.toLowerCase().includes(normalizedQuery)
        )
      : allGames;
    return list.slice(0, 4);
  }, [allGames, normalizedQuery]);

  const featuredMaterials = useMemo(() => {
    const list = normalizedQuery
      ? allMaterials.filter(
          (m) =>
            m.title.toLowerCase().includes(normalizedQuery) ||
            m.category.toLowerCase().includes(normalizedQuery) ||
            m.level.toLowerCase().includes(normalizedQuery)
        )
      : allMaterials;
    return list.slice(0, 5);
  }, [allMaterials, normalizedQuery]);

  const navItems: FernlyCustomNavItem[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'faculty', label: 'Class & Records', icon: Users, pill: totalStudents > 0 ? String(totalStudents) : undefined },
    ...(FEATURE_FLAGS.ONLINE_CLASSES_ENABLED
      ? [{ id: 'online-classes', label: 'Online Classes', icon: Video, pill: 'Live' }]
      : []),
    ...(brand.features.recordedLectures
      ? [{ id: 'recorded-lectures', label: 'Recorded Lectures', icon: PlayCircle }]
      : []),
    { id: 'games', label: '200+ Games', icon: Gamepad2, pill: `${allGames.length}+` },
    { id: 'materials', label: 'Study Library', icon: BookOpen, pill: String(allMaterials.length) },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    { id: 'crm', label: 'AI CRM & Leads', icon: Briefcase, pill: 'CRM' },
  ];

  const handleSelectNav = (id: string) => {
    if (id === 'crm') {
      router.push('/crm/dashboard');
      return;
    }
    const next = id as TeacherSection;
    setActiveSection(next);
    if (next === 'games' || next === 'materials' || next === 'leaderboard') {
      setActiveTab(next);
    } else {
      setActiveTab('faculty');
    }
  };

  const firstName = currentUser?.name?.split(' ')[0] || 'Trainer';
  const totalBatchesCount = Math.max(batches.length, batchMetrics.length);
  const customGamesCount = cloudGames.length + (customGames?.length || 0);

  if (!authChecked || currentUser?.role !== 'teacher') {
    return (
      <main className="min-h-screen w-full flex items-center justify-center bg-[#F7F6F3] dark:bg-[#0A0E0B] text-[#131A15] dark:text-[#E7EEE9] p-6">
        <div className="rounded-3xl border border-[#E3E7E4] dark:border-[#243029] bg-white dark:bg-[#172019] px-7 py-6 text-center shadow-sm space-y-2">
          <p className="text-sm font-bold">Verifying Faculty Session...</p>
          <p className="text-xs text-[#646D67] dark:text-[#9BA69F]">
            Redirecting to Teacher Login if not signed in.
          </p>
        </div>
      </main>
    );
  }

  const teacherNotificationPrefs: ShellNotificationPrefItem[] = [
    {
      key: 'homeworkActivity',
      title: 'Homework & Quiz Submissions',
      desc: 'Alert when students complete assigned tasks or quizzes.',
    },
    {
      key: 'upcomingClasses',
      title: 'Upcoming Live Classes & Meetings',
      desc: 'Remind before your scheduled online sessions start.',
    },
    {
      key: 'lowAttendance',
      title: 'Low Attendance Warnings (<75%)',
      desc: 'Flag students whose attendance drops below 75%.',
    },
    {
      key: 'certificateMilestones',
      title: 'Certificate Milestone Ready',
      desc: 'Notify when students complete 3, 6, or 12 months and are eligible for release.',
    },
  ];

  return (
    <>
      <FernlyShell
        customNavItems={navItems}
        activeCustomNavId={activeSection}
        onCustomNavSelect={handleSelectNav}
        brandSubtitle="Faculty Portal"
        menuLabel="Faculty Workspace"
        searchPlaceholder="Search students, batches, games, PDFs..."
        onSearchChange={setSearchQuery}
        customNotificationPrefs={teacherNotificationPrefs}
        notificationStorageKey={`teacher_notif_prefs:${brand.slug || 'default'}`}
        notificationUpdateEvent="sys-role-notif-prefs-updated"
        promoCard={{
          badge: 'Faculty Console',
          description: 'Manage attendance, batches, homework & live class resources.',
          ctaLabel: 'Open Class & Records',
          onCtaClick: () => handleSelectNav('faculty'),
        }}
      >
        <div className="w-full">
          {activeSection === 'overview' && (
            <div className="space-y-6">
              {/* Top Header */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--fernly-text)]">
                      Teacher Dashboard
                    </h1>
                    {currentUser?.teacherCode && (
                      <button
                        type="button"
                        onClick={() => {
                          if (currentUser.teacherCode) {
                            navigator.clipboard?.writeText(currentUser.teacherCode).catch(() => {});
                          }
                        }}
                        title="Copy Teacher ID"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold font-mono cursor-pointer"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft)',
                          color: 'var(--fernly-accent-text)',
                        }}
                      >
                        <span>{currentUser.teacherCode}</span>
                        <Copy className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-[var(--fernly-text-muted)]">
                    Welcome back, <span className="font-semibold text-[var(--fernly-text)]">{firstName}</span> — live classroom metrics, attendance, games &amp; PDFs.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectNav('games')}
                    className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-transform hover:scale-[1.02] cursor-pointer"
                    style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-dark))' }}
                  >
                    <Gamepad2 className="h-4 w-4" />
                    <span>Open Games Hub</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectNav('faculty')}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--fernly-border)] bg-[var(--fernly-surface)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--fernly-text)] hover:bg-[var(--fernly-canvas)] transition-colors cursor-pointer"
                  >
                    <ClipboardCheck className="h-4 w-4 text-[var(--fernly-accent-text)]" />
                    <span>Mark Attendance &amp; Records</span>
                  </button>
                </div>
              </div>

              {/* Row 1: 4 Bento KPI Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {/* KPI 1 (Accent Hero): Number of Students */}
                <div
                  className="relative overflow-hidden rounded-3xl p-5 text-white shadow-sm"
                  style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-dark))' }}
                >
                  <div className="flex items-start justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-white/85">
                      Number of Students
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('faculty')}
                      aria-label="Open Student Roster"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-4 flex items-baseline gap-2.5">
                    <span className="text-4xl font-extrabold tabular-nums tracking-tight">
                      {totalStudents}
                    </span>
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
                      {totalBatchesCount} Batches
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-white/85">
                    Active enrolled learners across all batches
                  </p>
                </div>

                {/* KPI 2: Average Attendance */}
                <div className="rounded-3xl border border-[var(--fernly-border)] bg-[var(--fernly-surface)] p-5 shadow-sm">
                  <div className="flex items-start justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--fernly-text-muted)]">
                      Average Attendance
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('faculty')}
                      aria-label="Manage Attendance"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--fernly-border)] text-[var(--fernly-text-muted)] hover:text-[var(--fernly-text)] transition-colors cursor-pointer"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-4 flex items-baseline gap-2.5">
                    <span className="text-4xl font-extrabold tabular-nums tracking-tight text-[var(--fernly-text)]">
                      {avgAttendance}%
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fernly-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fernly-accent-text)]">
                      <CheckCircle2 className="h-3 w-3" />
                      Live Rate
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[var(--fernly-text-muted)]">
                    Across {totalBatchesCount} active batches • {homeworkCount} homework tasks
                  </p>
                </div>

                {/* KPI 3: Games Section */}
                <div className="rounded-3xl border border-[var(--fernly-border)] bg-[var(--fernly-surface)] p-5 shadow-sm">
                  <div className="flex items-start justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--fernly-text-muted)]">
                      Games Section
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('games')}
                      aria-label="Open Games Section"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--fernly-border)] text-[var(--fernly-text-muted)] hover:text-[var(--fernly-text)] transition-colors cursor-pointer"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-4 flex items-baseline gap-2.5">
                    <span className="text-4xl font-extrabold tabular-nums tracking-tight text-[var(--fernly-text)]">
                      {allGames.length}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fernly-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fernly-accent-text)]">
                      <Gamepad2 className="h-3 w-3" />
                      Interactive
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[var(--fernly-text-muted)]">
                    {customGamesCount > 0 ? `${customGamesCount} custom uploaded + arcade` : 'Grammar, Vocab, IELTS & Speaking'}
                  </p>
                </div>

                {/* KPI 4: PDF Study Section */}
                <div className="rounded-3xl border border-[var(--fernly-border)] bg-[var(--fernly-surface)] p-5 shadow-sm">
                  <div className="flex items-start justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--fernly-text-muted)]">
                      PDF Study Library
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('materials')}
                      aria-label="Open PDF Study Library"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--fernly-border)] text-[var(--fernly-text-muted)] hover:text-[var(--fernly-text)] transition-colors cursor-pointer"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-4 flex items-baseline gap-2.5">
                    <span className="text-4xl font-extrabold tabular-nums tracking-tight text-[var(--fernly-text)]">
                      {allMaterials.length}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fernly-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fernly-accent-text)]">
                      <FileText className="h-3 w-3" />
                      PDFs
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[var(--fernly-text-muted)]">
                    CEFR worksheets, drills &amp; speaking handouts
                  </p>
                </div>
              </div>

              {/* Row 2: Batch Attendance & Student Engagement Widgets */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Widget 1: Batch Attendance Breakdown */}
                <section className="lg:col-span-5 rounded-3xl border border-[var(--fernly-border)] bg-[var(--fernly-surface)] p-5 sm:p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[var(--fernly-text)] flex items-center gap-2">
                        <Layers className="h-4 w-4 text-[var(--fernly-accent-text)]" />
                        Batch Attendance Overview
                      </h2>
                      <p className="text-xs text-[var(--fernly-text-muted)] mt-0.5">
                        Attendance distribution across active batches
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('faculty')}
                      className="rounded-full bg-[var(--fernly-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--fernly-accent-text)] hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      Manage Batches
                    </button>
                  </div>

                  <div className="mt-5 space-y-3.5">
                    {batchMetrics.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[var(--fernly-border)] p-6 text-center text-xs text-[var(--fernly-text-muted)]">
                        No batches recorded yet. Create a batch inside Class &amp; Records.
                      </div>
                    ) : (
                      batchMetrics.slice(0, 5).map((batch) => (
                        <div
                          key={batch.name}
                          className="rounded-2xl border border-[var(--fernly-border)] bg-[var(--fernly-canvas)] p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-semibold text-[var(--fernly-text)] truncate">
                                {batch.name}
                              </span>
                              <span className="rounded-full bg-[var(--fernly-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--fernly-text-muted)] border border-[var(--fernly-border)] tabular-nums">
                                {batch.count} {batch.count === 1 ? 'student' : 'students'}
                              </span>
                            </div>
                            <span className="font-bold tabular-nums text-[var(--fernly-accent-text)]">
                              {batch.avgAtt}%
                            </span>
                          </div>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--fernly-border)]">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${Math.min(100, Math.max(0, batch.avgAtt))}%`,
                                background: 'linear-gradient(90deg, var(--accent), var(--accent-dark))',
                              }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                {/* Widget 2: Student Activity & Time Tracking Snapshot */}
                <section className="lg:col-span-7 rounded-3xl border border-[var(--fernly-border)] bg-[var(--fernly-surface)] p-5 sm:p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[var(--fernly-text)] flex items-center gap-2">
                        <Users className="h-4 w-4 text-[var(--fernly-accent-text)]" />
                        Student Roster &amp; Engagement
                      </h2>
                      <p className="text-xs text-[var(--fernly-text-muted)] mt-0.5">
                        Live attendance, XP, website time spent &amp; games played
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('faculty')}
                      className="rounded-full border border-[var(--fernly-border)] px-3 py-1 text-xs font-semibold text-[var(--fernly-text)] hover:bg-[var(--fernly-canvas)] transition-colors cursor-pointer"
                    >
                      View All ({totalStudents})
                    </button>
                  </div>

                  <div className="mt-4 divide-y divide-[var(--fernly-border)]">
                    {filteredStudents.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[var(--fernly-text-muted)]">
                        No students match your search right now.
                      </div>
                    ) : (
                      filteredStudents.map((student) => {
                        const keyCode = student.studentCode?.toLowerCase() || '';
                        const keyEmail = student.email?.toLowerCase() || '';
                        const act = activityByKey[keyCode] || activityByKey[keyEmail];
                        const initials = (student.name || 'ST')
                          .split(' ')
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase();

                        return (
                          <div
                            key={student.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                                style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-dark))' }}
                              >
                                {initials}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[var(--fernly-text)]">
                                  {student.name}
                                </p>
                                <p className="truncate text-xs text-[var(--fernly-text-muted)]">
                                  {student.batch || 'General Batch'} • {student.cefrLevel || 'B1'}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs tabular-nums">
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fernly-canvas)] border border-[var(--fernly-border)] px-2.5 py-1 text-[var(--fernly-text-muted)]">
                                <Clock className="h-3 w-3 text-[var(--fernly-accent-text)]" />
                                {act ? formatDuration(act.totalTimeSeconds) : '0m'}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fernly-canvas)] border border-[var(--fernly-border)] px-2.5 py-1 text-[var(--fernly-text-muted)]">
                                <Gamepad2 className="h-3 w-3 text-[var(--fernly-accent-text)]" />
                                {act ? act.gamesPlayedCount : 0} games
                              </span>
                              <span className="rounded-full bg-[var(--fernly-accent-soft)] px-2.5 py-1 font-bold text-[var(--fernly-accent-text)]">
                                {Number(student.attendance) || 0}% Att
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              </div>

              {/* Row 3: Games Section Widget & PDF Section Widget */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Widget 3: Games Section Widget */}
                <section className="lg:col-span-6 rounded-3xl border border-[var(--fernly-border)] bg-[var(--fernly-surface)] p-5 sm:p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[var(--fernly-text)] flex items-center gap-2">
                        <Gamepad2 className="h-4 w-4 text-[var(--fernly-accent-text)]" />
                        Interactive Games Section
                      </h2>
                      <p className="text-xs text-[var(--fernly-text-muted)] mt-0.5">
                        Launch classroom arcade drills directly from your dashboard
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('games')}
                      className="rounded-full bg-[var(--fernly-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--fernly-accent-text)] hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      View All ({allGames.length})
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {featuredGames.length === 0 ? (
                      <div className="sm:col-span-2 rounded-2xl border border-dashed border-[var(--fernly-border)] p-6 text-center text-xs text-[var(--fernly-text-muted)]">
                        No games match your search.
                      </div>
                    ) : (
                      featuredGames.map((game) => (
                        <div
                          key={game.id}
                          className="flex flex-col justify-between rounded-2xl border border-[var(--fernly-border)] bg-[var(--fernly-canvas)] p-3.5 transition-colors hover:border-[var(--fernly-accent-text)]/40"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-full bg-[var(--fernly-accent-soft)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--fernly-accent-text)]">
                                {game.category}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-[var(--fernly-text-muted)]">
                                <Sparkles className="h-3 w-3 text-[var(--fernly-accent-text)]" />
                                +{game.xpReward} XP
                              </span>
                            </div>
                            <h3 className="mt-2 line-clamp-1 text-sm font-bold text-[var(--fernly-text)]">
                              {game.title}
                            </h3>
                            <p className="mt-1 line-clamp-2 text-xs text-[var(--fernly-text-muted)]">
                              {game.cefrLevel} • {game.questionsCount} questions
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              openGame({
                                id: game.id,
                                title: game.title,
                                filePath: game.filePath,
                                xpReward: game.xpReward,
                              })
                            }
                            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--fernly-surface)] border border-[var(--fernly-border)] py-1.5 text-xs font-semibold text-[var(--fernly-text)] hover:bg-[var(--fernly-accent-soft)] hover:text-[var(--fernly-accent-text)] transition-colors cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Launch Game</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                {/* Widget 4: PDF Study Materials Widget */}
                <section className="lg:col-span-6 rounded-3xl border border-[var(--fernly-border)] bg-[var(--fernly-surface)] p-5 sm:p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[var(--fernly-text)] flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-[var(--fernly-accent-text)]" />
                        PDF Study Materials
                      </h2>
                      <p className="text-xs text-[var(--fernly-text-muted)] mt-0.5">
                        Quick access to printable classroom PDFs &amp; handouts
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('materials')}
                      className="rounded-full bg-[var(--fernly-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--fernly-accent-text)] hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      View All ({allMaterials.length})
                    </button>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    {featuredMaterials.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[var(--fernly-border)] p-6 text-center text-xs text-[var(--fernly-text-muted)]">
                        No PDFs match your search.
                      </div>
                    ) : (
                      featuredMaterials.map((mat) => (
                        <a
                          key={mat.id}
                          href={
                            typeof mat.filePath === 'string' &&
                            (mat.filePath.startsWith('/api/pdf') ||
                              mat.filePath.startsWith('https://'))
                              ? mat.filePath
                              : '#'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--fernly-border)] bg-[var(--fernly-canvas)] px-3.5 py-2.5 transition-colors hover:border-[var(--fernly-accent-text)]/40"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--fernly-accent-soft)] text-[var(--fernly-accent-text)]">
                              <FileText className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[var(--fernly-text)] group-hover:text-[var(--fernly-accent-text)] transition-colors">
                                {mat.title.replace(/_/g, ' ')}
                              </p>
                              <p className="truncate text-xs text-[var(--fernly-text-muted)]">
                                {mat.level} • {mat.category}
                              </p>
                            </div>
                          </div>
                          <ExternalLink className="h-4 w-4 shrink-0 text-[var(--fernly-text-muted)] group-hover:text-[var(--fernly-accent-text)] transition-colors" />
                        </a>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeSection === 'faculty' && <FacultyPortalTab />}
          {FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && activeSection === 'online-classes' && (
            <OnlineClassesModule
              mode="teacher"
              batches={batches}
              students={students}
            />
          )}
          {brand.features.recordedLectures && activeSection === 'recorded-lectures' && (
            <StaffRecordedLecturesTab batches={batches} />
          )}
          {activeSection === 'games' && <GamesHubTab />}
          {activeSection === 'materials' && <MaterialsTab />}
          {activeSection === 'leaderboard' && <LeaderboardTab />}
        </div>
      </FernlyShell>

      {/* Sandboxed Game Modal */}
      <GameModal />
    </>
  );
}
