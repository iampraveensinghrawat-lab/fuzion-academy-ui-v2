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
  Layers,
  ClipboardCheck,
  Video,
  PlayCircle,
  CalendarDays,
  Copy,
  Check,
} from 'lucide-react';
import {
  BentoBarChartCard,
  BentoCommunityCard,
  BentoKpiCard,
  BentoRadialGaugeCard,
  BentoTaskListCard,
  type BentoBarChartRange,
  type BentoCommunityItem,
  type BentoTaskListItem,
} from '@/components/ui/BentoDashboardWidgets';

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
const ActivitiesAndGalleryTab = dynamic(
  () => import('@/components/activities/ActivitiesAndGalleryTab'),
  {
    ssr: false,
    loading: () => <TabLoadingSkeleton />,
  }
);

type TeacherSection = 'overview' | 'faculty' | 'online-classes' | 'recorded-lectures' | 'activities' | 'games' | 'materials' | 'leaderboard';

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

function shortAxisLabel(raw: string, maxLen = 10): string {
  const clean = (raw || '').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export default function TeacherDashboardPage() {
  const router = useRouter();
  const brand = useTenantBranding();
  const {
    activeTab,
    setActiveTab,
    students,
    deletedGameIds,
  } = useAppStore();
  const { currentUser, logout } = useAuthStore();

  const canViewSharedEnglishPdfs =
    brand.academyCategory !== 'general' && brand.features.sharedPdfLibrary;
  const canUploadPdfs = brand.features.pdfUploader;
  const hasStudyLibrary = canViewSharedEnglishPdfs || canUploadPdfs;
  const canViewSharedEslGames =
    brand.academyCategory !== 'general' && brand.features.gamesLibrary;
  const canUploadHtmlGames = brand.features.htmlGameUploader;
  const hasGamesArcade = canViewSharedEslGames || canUploadHtmlGames;

  useStudentRealtimeSync();

  const [activeSection, setActiveSection] = useState<TeacherSection>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [cloudGames, setCloudGames] = useState<GameItem[]>([]);
  const [cloudDeletedGameIds, setCloudDeletedGameIds] = useState<string[]>([]);
  const [cloudMaterials, setCloudMaterials] = useState<StudyMaterial[]>([]);
  const [homeworkCount, setHomeworkCount] = useState<number>(0);
  const [activityByKey, setActivityByKey] = useState<Record<string, StudentActivitySummary>>({});
  const [copiedCode, setCopiedCode] = useState(false);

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
    if (activeTab === 'leaderboard') {
      setActiveSection('leaderboard');
    } else if (activeTab === 'games' && hasGamesArcade) {
      setActiveSection('games');
    } else if (activeTab === 'materials' && hasStudyLibrary) {
      setActiveSection('materials');
    } else if (FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && activeTab === 'online-classes') {
      setActiveSection('online-classes');
    }
  }, [activeTab, hasGamesArcade, hasStudyLibrary]);

  useEffect(() => {
    if (!hasGamesArcade && activeSection === 'games') {
      setActiveSection('overview');
    }
    if (!hasStudyLibrary && activeSection === 'materials') {
      setActiveSection('overview');
    }
  }, [hasGamesArcade, hasStudyLibrary, activeSection]);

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
      fetchJsonWithStatus(`/api/materials?t=${ts}`),
      fetchJsonWithStatus(`/api/homework?mode=faculty&t=${ts}`),
      fetchJsonWithStatus(`/api/student-activity?t=${ts}`),
    ]).then(([batchesRes, materialsRes, hwRes, activityRes]) => {
      if (!active) return;

      const hasSessionExpired =
        batchesRes.status === 'fulfilled' && batchesRes.value.status === 401;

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

  useEffect(() => {
    setCloudGames([]);
    setCloudDeletedGameIds([]);
    if (!hasGamesArcade) {
      return;
    }
    let active = true;
    fetch(`/api/games?t=${Date.now()}`, { cache: 'no-store', credentials: 'include' })
      .then(async (r) => {
        if (!active) return;
        if (r.status === 401) {
          let fallbackSlug = '';
          try {
            fallbackSlug = window.sessionStorage.getItem('fa_active_academy_slug') || '';
          } catch {}
          const slug = lastAcademySlugRef.current || fallbackSlug;
          logout();
          router.replace(withAcademyParam('/auth/teacher/login', slug));
          return;
        }
        if (!r.ok) return;
        const data = await r.json().catch(() => null);
        if (!active || !data) return;
        if (Array.isArray(data.games)) setCloudGames(data.games);
        if (Array.isArray(data.deletedIds)) setCloudDeletedGameIds(data.deletedIds);
      })
      .catch(() => {
        if (!active) return;
        setCloudGames([]);
        setCloudDeletedGameIds([]);
      });
    return () => {
      active = false;
    };
  }, [hasGamesArcade, brand.slug, logout, router]);

  const allGames = useMemo(() => {
    if (!hasGamesArcade) return [];
    const blocked = new Set([...(deletedGameIds || []), ...cloudDeletedGameIds]);
    const byId = new Map<string, GameItem>();
    const source = canViewSharedEslGames
      ? [...cloudGames, ...GAMES_CATALOG]
      : [...cloudGames];
    for (const g of source) {
      if (g?.id && !blocked.has(g.id) && !byId.has(g.id)) {
        byId.set(g.id, g);
      }
    }
    return Array.from(byId.values());
  }, [hasGamesArcade, canViewSharedEslGames, cloudGames, deletedGameIds, cloudDeletedGameIds]);

  const allMaterials = useMemo(() => {
    if (!hasStudyLibrary) return [];
    const byId = new Map<string, StudyMaterial>();
    const source = canViewSharedEnglishPdfs
      ? [...cloudMaterials, ...STUDY_MATERIALS]
      : [...cloudMaterials];
    for (const m of source) {
      if (m?.id && !byId.has(m.id)) {
        byId.set(m.id, m);
      }
    }
    return Array.from(byId.values());
  }, [hasStudyLibrary, canViewSharedEnglishPdfs, cloudMaterials]);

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

  const { highAttendanceCount, lowAttendanceCount } = useMemo(() => {
    let high = 0;
    let low = 0;
    for (const s of students) {
      if ((Number(s.attendance) || 0) >= 75) {
        high += 1;
      } else {
        low += 1;
      }
    }
    return { highAttendanceCount: high, lowAttendanceCount: low };
  }, [students]);

  const totalQuizzesSolved = useMemo(() => {
    const seen = new Set<StudentActivitySummary>();
    let sum = 0;
    for (const item of Object.values(activityByKey)) {
      if (!item || seen.has(item)) continue;
      seen.add(item);
      sum += Number(item.quizzesSolvedCount) || 0;
    }
    return sum;
  }, [activityByKey]);

  const engagementChartRanges: BentoBarChartRange[] = useMemo(() => {
    const batchesData = batchMetrics
      .filter((entry) => entry.count > 0)
      .slice(0, 8)
      .map((entry) => ({
        label: shortAxisLabel(entry.name),
        value: entry.count,
        displayValue: `${entry.count} ${entry.count === 1 ? 'student' : 'students'}`,
      }));

    const attendanceData =
      batchMetrics.filter((entry) => entry.count > 0).length > 1
        ? batchMetrics
            .filter((entry) => entry.count > 0)
            .slice(0, 8)
            .map((entry) => ({
              label: shortAxisLabel(entry.name),
              value: entry.avgAtt,
              displayValue: `${entry.avgAtt}%`,
            }))
        : [...students]
            .sort((a, b) => (Number(b.attendance) || 0) - (Number(a.attendance) || 0))
            .slice(0, 8)
            .map((student) => {
              const att = Math.max(0, Math.min(100, Math.round(Number(student.attendance) || 0)));
              const first = (student.name || 'Student').split(' ')[0] || 'Student';
              return {
                label: shortAxisLabel(first),
                value: att,
                displayValue: `${att}%`,
              };
            });

    const practiceData = students
      .map((student) => {
        const keyCode = student.studentCode?.toLowerCase() || '';
        const keyEmail = student.email?.toLowerCase() || '';
        const act = activityByKey[keyCode] || activityByKey[keyEmail];
        const totalSecs = Math.max(0, Math.floor(Number(act?.totalTimeSeconds) || 0));
        const first = (student.name || 'Student').split(' ')[0] || 'Student';
        return {
          label: shortAxisLabel(first),
          value: Math.round(totalSecs / 60),
          displayValue: formatDuration(totalSecs),
          sortKey: totalSecs,
        };
      })
      .filter((item) => item.sortKey > 0)
      .sort((a, b) => b.sortKey - a.sortKey)
      .slice(0, 8)
      .map(({ label, value, displayValue }) => ({ label, value, displayValue }));

    return [
      { id: 'batches', label: 'Batches', data: batchesData },
      { id: 'attendance', label: 'Attendance', data: attendanceData },
      { id: 'practice', label: 'Practice', data: practiceData },
    ];
  }, [batchMetrics, students, activityByKey]);

  const navItems: FernlyCustomNavItem[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'faculty', label: 'Class & Records', icon: Users, pill: students.length > 0 ? students.length : undefined },
    ...(FEATURE_FLAGS.ONLINE_CLASSES_ENABLED
      ? [{ id: 'online-classes', label: 'Online Classes', icon: Video, pill: 'Live' }]
      : []),
    ...(brand.features.recordedLectures
      ? [{ id: 'recorded-lectures', label: 'Recorded Lectures', icon: PlayCircle }]
      : []),
    ...(brand.features.activityPlanner
      ? [{ id: 'activities', label: 'Activities & Gallery', icon: CalendarDays }]
      : []),
    ...(hasGamesArcade
      ? [
          {
            id: 'games',
            label: canViewSharedEslGames ? '200+ Games' : 'Games Arcade',
            icon: Gamepad2,
            pill: allGames.length > 0 ? allGames.length : undefined,
          },
        ]
      : []),
    ...(hasStudyLibrary
      ? [{ id: 'materials', label: 'Study Library', icon: BookOpen, pill: allMaterials.length > 0 ? allMaterials.length : undefined }]
      : []),
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    { id: 'crm', label: 'AI CRM & Leads', icon: Briefcase, pill: 'CRM' },
  ];

  const handleSelectNav = (id: string) => {
    if (id === 'crm') {
      router.push('/crm/dashboard');
      return;
    }
    if (id === 'games' && !hasGamesArcade) {
      setActiveSection('faculty');
      setActiveTab('faculty');
      return;
    }
    if (id === 'materials' && !hasStudyLibrary) {
      setActiveSection('faculty');
      setActiveTab('faculty');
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

  const taskListItems: BentoTaskListItem[] = useMemo(() => {
    if (batches.length > 0) {
      const metricByName = new Map(batchMetrics.map((m) => [m.name, m]));
      const filteredBatches = normalizedQuery
        ? batches.filter(
            (b) =>
              b.name?.toLowerCase().includes(normalizedQuery) ||
              b.level?.toLowerCase().includes(normalizedQuery) ||
              b.mode?.toLowerCase().includes(normalizedQuery) ||
              b.timing?.toLowerCase().includes(normalizedQuery)
          )
        : batches;

      return filteredBatches.slice(0, 6).map((batch) => {
        const metric = metricByName.get(batch.name);
        const count = metric?.count ?? 0;
        const avgAtt = metric?.avgAtt ?? 0;
        const isOnline = Boolean(batch.mode?.toLowerCase().includes('online'));
        const status: BentoTaskListItem['status'] =
          count === 0
            ? 'pending'
            : avgAtt >= 75
              ? 'complete'
              : avgAtt >= 50
                ? 'in_progress'
                : 'pending';
        const statusLabel = count === 0 ? 'No Students' : `${avgAtt}% Att`;
        const details = [
          batch.timing,
          batch.level,
          `${count} ${count === 1 ? 'student' : 'students'}`,
        ]
          .filter(Boolean)
          .join(' • ');

        return {
          id: batch.id || batch.name,
          title: batch.name,
          subtitle: details || batch.mode || 'Active batch',
          status,
          statusLabel,
          icon:
            isOnline && FEATURE_FLAGS.ONLINE_CLASSES_ENABLED ? (
              <Video className="h-4 w-4" />
            ) : (
              <Layers className="h-4 w-4" />
            ),
          onClick: () =>
            handleSelectNav(
              isOnline && FEATURE_FLAGS.ONLINE_CLASSES_ENABLED ? 'online-classes' : 'faculty'
            ),
        };
      });
    }

    const filteredStudents = normalizedQuery
      ? students.filter(
          (s) =>
            s.name?.toLowerCase().includes(normalizedQuery) ||
            s.email?.toLowerCase().includes(normalizedQuery) ||
            s.batch?.toLowerCase().includes(normalizedQuery) ||
            s.studentCode?.toLowerCase().includes(normalizedQuery)
        )
      : students;

    return [...filteredStudents]
      .sort((a, b) => (Number(a.attendance) || 0) - (Number(b.attendance) || 0))
      .slice(0, 6)
      .map((student) => {
        const att = Math.max(0, Math.min(100, Math.round(Number(student.attendance) || 0)));
        const status: BentoTaskListItem['status'] =
          att >= 75 ? 'complete' : att >= 50 ? 'in_progress' : 'pending';
        return {
          id: student.id,
          title: student.name,
          subtitle: `${student.batch || 'Unassigned'} • ${student.cefrLevel || 'B1'}`,
          status,
          statusLabel: `${att}% Att`,
          icon: <Users className="h-4 w-4" />,
          onClick: () => handleSelectNav('faculty'),
        };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batches, batchMetrics, students, normalizedQuery]);

  const quickLinks: BentoCommunityItem[] = [
    ...(FEATURE_FLAGS.ONLINE_CLASSES_ENABLED
      ? [
          {
            id: 'online-classes',
            title: 'Live Online Classes',
            subtitle: 'Host & manage scheduled sessions',
            icon: <Video className="h-4 w-4" />,
            onClick: () => handleSelectNav('online-classes'),
          },
        ]
      : []),
    ...(brand.features.recordedLectures
      ? [
          {
            id: 'recorded-lectures',
            title: 'Recorded Lectures',
            subtitle: 'Manage & share class recordings',
            icon: <PlayCircle className="h-4 w-4" />,
            onClick: () => handleSelectNav('recorded-lectures'),
          },
        ]
      : []),
    ...(hasStudyLibrary
      ? [
          {
            id: 'materials',
            title: 'Study Library',
            subtitle: `${allMaterials.length} printable sheets & PDFs`,
            icon: <BookOpen className="h-4 w-4" />,
            onClick: () => handleSelectNav('materials'),
          },
        ]
      : []),
    {
      id: 'leaderboard',
      title: 'Leaderboard',
      subtitle: 'Top student XP & streak rankings',
      icon: <Trophy className="h-4 w-4" />,
      onClick: () => handleSelectNav('leaderboard'),
    },
  ];

  const firstName = currentUser?.name?.split(' ')[0] || 'Trainer';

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
            <div className="space-y-5 sm:space-y-6">
              {/* Top Header */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--fernly-text)]">
                      Welcome back, {firstName}
                    </h1>
                    {currentUser?.teacherCode && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUser.teacherCode) return;
                          navigator.clipboard?.writeText(currentUser.teacherCode).catch(() => {});
                          setCopiedCode(true);
                          window.setTimeout(() => setCopiedCode(false), 1800);
                        }}
                        title="Copy Teacher ID"
                        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold font-mono transition-opacity hover:opacity-85 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft)',
                          borderColor: 'var(--fernly-accent-border)',
                          color: 'var(--fernly-accent-text)',
                        }}
                      >
                        <span>{currentUser.teacherCode}</span>
                        {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-[var(--fernly-text-muted)]">
                    {brand.name} Faculty Workspace
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectNav('faculty')}
                    className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  >
                    <Users className="h-4 w-4 shrink-0" />
                    <span>Open Faculty Studio</span>
                  </button>

                  {brand.features.recordedLectures ? (
                    <button
                      type="button"
                      onClick={() => handleSelectNav('recorded-lectures')}
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--fernly-border)] bg-[var(--fernly-surface)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--fernly-text)] transition-colors hover:bg-[var(--fernly-canvas)] cursor-pointer"
                    >
                      <PlayCircle className="h-4 w-4 shrink-0 text-[var(--fernly-accent-text)]" />
                      <span>Recorded Lectures</span>
                    </button>
                  ) : hasStudyLibrary ? (
                    <button
                      type="button"
                      onClick={() => handleSelectNav('materials')}
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--fernly-border)] bg-[var(--fernly-surface)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--fernly-text)] transition-colors hover:bg-[var(--fernly-canvas)] cursor-pointer"
                    >
                      <BookOpen className="h-4 w-4 shrink-0 text-[var(--fernly-accent-text)]" />
                      <span>Study Library</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSelectNav('leaderboard')}
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--fernly-border)] bg-[var(--fernly-surface)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--fernly-text)] transition-colors hover:bg-[var(--fernly-canvas)] cursor-pointer"
                    >
                      <Trophy className="h-4 w-4 shrink-0 text-[var(--fernly-accent-text)]" />
                      <span>Leaderboard</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Row 1: 4-Column Responsive KPI Strip */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <BentoKpiCard
                  icon={<Users className="h-5 w-5" />}
                  value={totalStudents}
                  label="Active Students"
                  trend={{
                    text:
                      batches.length > 0
                        ? `${batches.length} ${batches.length === 1 ? 'active batch' : 'active batches'}`
                        : 'No batches created yet',
                    direction: totalStudents > 0 ? 'up' : 'neutral',
                  }}
                  onViewDetails={() => handleSelectNav('faculty')}
                  viewDetailsLabel="View Details"
                />

                <BentoKpiCard
                  icon={<ClipboardCheck className="h-5 w-5" />}
                  value={`${avgAttendance}%`}
                  label="Avg. Attendance"
                  trend={{
                    text:
                      totalStudents === 0
                        ? 'No attendance records yet'
                        : avgAttendance >= 75
                          ? `${highAttendanceCount} on track (>=75%)`
                          : `${lowAttendanceCount} need attention (<75%)`,
                    direction:
                      totalStudents === 0 ? 'neutral' : avgAttendance >= 75 ? 'up' : 'down',
                  }}
                  onViewDetails={() => handleSelectNav('faculty')}
                  viewDetailsLabel="View Details"
                />

                <BentoKpiCard
                  icon={<Layers className="h-5 w-5" />}
                  value={batches.length}
                  label="Active Batches & Homework"
                  trend={{
                    text: `${homeworkCount} homework assigned`,
                    direction: homeworkCount > 0 ? 'up' : 'neutral',
                  }}
                  onViewDetails={() => handleSelectNav('faculty')}
                  viewDetailsLabel="View Details"
                />

                {hasGamesArcade ? (
                  <BentoKpiCard
                    icon={<Gamepad2 className="h-5 w-5" />}
                    value={allGames.length}
                    label={
                      hasStudyLibrary
                        ? canViewSharedEslGames
                          ? 'Library & Games'
                          : 'Library & Arcade'
                        : canViewSharedEslGames
                          ? 'Practice Games'
                          : 'Games Arcade'
                    }
                    trend={{
                      text: hasStudyLibrary
                        ? `${allMaterials.length} study sheets`
                        : allGames.length > 0
                          ? 'Interactive practice library'
                          : 'No games published yet',
                      direction: hasStudyLibrary
                        ? allMaterials.length > 0
                          ? 'up'
                          : 'neutral'
                        : allGames.length > 0
                          ? 'up'
                          : 'neutral',
                    }}
                    onViewDetails={() => handleSelectNav('games')}
                    viewDetailsLabel="View Details"
                  />
                ) : hasStudyLibrary ? (
                  <BentoKpiCard
                    icon={<BookOpen className="h-5 w-5" />}
                    value={allMaterials.length}
                    label="Study Library"
                    trend={{
                      text: allMaterials.length > 0 ? 'Printable sheets & PDFs' : 'No study sheets yet',
                      direction: allMaterials.length > 0 ? 'up' : 'neutral',
                    }}
                    onViewDetails={() => handleSelectNav('materials')}
                    viewDetailsLabel="View Details"
                  />
                ) : (
                  <BentoKpiCard
                    icon={<Trophy className="h-5 w-5" />}
                    value={totalQuizzesSolved}
                    label="Quizzes Solved"
                    trend={{
                      text: totalQuizzesSolved > 0 ? 'Tracked across batches' : 'No quizzes solved yet',
                      direction: totalQuizzesSolved > 0 ? 'up' : 'neutral',
                    }}
                    onViewDetails={() => handleSelectNav('leaderboard')}
                    viewDetailsLabel="View Details"
                  />
                )}
              </div>

              {/* Row 2: Middle Bento Row (7 / 5) */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-7">
                  <BentoBarChartCard
                    title="Batch Attendance & Student Engagement"
                    subtitle="Live enrollment, attendance rate & recorded practice minutes"
                    ranges={engagementChartRanges}
                    defaultRangeId="batches"
                    emptyMessage="No student or batch activity recorded yet. Add students or assign batches inside Faculty Studio."
                  />
                </div>

                <div className="min-w-0 lg:col-span-5">
                  <BentoTaskListCard
                    title="Active Batches & Class Schedule"
                    actionLabel={
                      batches.length > 0 && FEATURE_FLAGS.ONLINE_CLASSES_ENABLED
                        ? 'Live Classes'
                        : 'Open Studio'
                    }
                    onAction={() =>
                      handleSelectNav(
                        batches.length > 0 && FEATURE_FLAGS.ONLINE_CLASSES_ENABLED
                          ? 'online-classes'
                          : 'faculty'
                      )
                    }
                    items={taskListItems}
                    emptyMessage={
                      normalizedQuery
                        ? 'No batches or students match your search.'
                        : 'No batches or students recorded yet. Open Faculty Studio to get started.'
                    }
                  />
                </div>
              </div>

              {/* Row 3: Bottom Bento Row (8 / 4) */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-8">
                  <BentoRadialGaugeCard
                    title="Class Attendance & Quiz Breakdown"
                    subtitle="Attendance health across your students, homework load & quizzes solved"
                    percentage={avgAttendance}
                    centerLabel="Avg. Attendance"
                    items={[
                      {
                        label: 'High Attendance (≥75%)',
                        count: highAttendanceCount,
                        color: '#10b981',
                      },
                      {
                        label: 'Attention Needed (<75%)',
                        count: lowAttendanceCount,
                        color: '#f59e0b',
                      },
                      {
                        label: 'Homework Assigned',
                        count: homeworkCount,
                        color: 'var(--fernly-accent)',
                      },
                      {
                        label: 'Quizzes Solved',
                        count: totalQuizzesSolved,
                        color: '#0ea5e9',
                      },
                    ]}
                  />
                </div>

                <div className="min-w-0 lg:col-span-4">
                  <BentoCommunityCard title="Quick Links" items={quickLinks} />
                </div>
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
          {brand.features.activityPlanner && activeSection === 'activities' && (
            <ActivitiesAndGalleryTab role="teacher" />
          )}
          {hasGamesArcade && activeSection === 'games' && <GamesHubTab />}
          {hasStudyLibrary && activeSection === 'materials' && <MaterialsTab />}
          {activeSection === 'leaderboard' && <LeaderboardTab />}
        </div>
      </FernlyShell>

      {/* Sandboxed Game Modal */}
      <GameModal />
    </>
  );
}
