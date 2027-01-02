'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  getAcademyCodePrefixFromName,
  isValidClientStudentCode,
  useAuthStore,
} from '@/lib/authStore';
import { useAppStore, FeePaymentRecord } from '@/lib/store';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { getAcademyInitials, useTenantBranding, withAcademyParam } from '@/lib/useTenantBranding';
import FernlyShell, {
  FernlyCustomNavItem,
  ShellNotificationPrefItem,
} from '@/components/FernlyShell';
import ProfilePhotoPicker from '@/components/ProfilePhotoPicker';
import CertificateModal from '@/components/CertificateModal';
import FeeReceiptModal from '@/components/FeeReceiptModal';
import AcademyUpiPaymentCard from '@/components/AcademyUpiPaymentCard';
import ParentOnlineFeesSection from '@/components/parent/ParentOnlineFeesSection';
import {
  BentoKpiCard,
  BentoBarChartCard,
  BentoRadialGaugeCard,
  BentoTaskListCard,
  BentoCommunityCard,
  type BentoBarChartRange,
  type BentoTaskListItem,
  type BentoCommunityItem,
} from '@/components/ui/BentoDashboardWidgets';
import {
  LayoutDashboard,
  Award,
  Flame,
  Mic,
  BookOpen,
  CheckCircle,
  Clock,
  Phone,
  Eye,
  Plus,
  HeartHandshake,
  Download,
  Receipt,
  Users,
  RefreshCw,
  BellRing,
  Printer,
  GraduationCap,
  Gamepad2,
  Trophy,
  MessageCircle,
  FileText,
  ExternalLink,
  CalendarDays,
} from 'lucide-react';

const ActivitiesAndGalleryTab = dynamic(
  () => import('@/components/activities/ActivitiesAndGalleryTab'),
  { ssr: false }
);

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  if (s === 0) return '0m';
  if (s < 60) return `${s}s`;
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

type ParentSection = 'overview' | 'homework' | 'activities' | 'fees' | 'certificates' | 'children';

interface LinkedChildProfile {
  id: string;
  name: string;
  studentCode: string;
  batch: string;
  cefrLevel: string;
  course: string;
  xp: number;
  level: number;
  streak: number;
  attendanceRate: number;
  testMarks: string;
  remarks: string;
  feeStatus?: 'Paid' | 'Unpaid' | 'Partial';
  feeHistory?: FeePaymentRecord[];
}

interface ChildFeeReminder {
  id: string;
  title: string;
  message: string;
  feeStatus: 'Unpaid' | 'Partial';
  sentBy: string;
  sentAt: string;
}

export default function ParentDashboardPage() {
  const router = useRouter();
  const { currentUser, accounts } = useAuthStore();
  const { speakingHistory, setCertificateModalOpen } = useAppStore();

  const [authChecked, setAuthChecked] = useState(false);
  useEffect(() => {
    setAuthChecked(true);
  }, []);

  const lastAcademySlugRef = useRef('');
  useEffect(() => {
    if (currentUser?.academySlug) {
      lastAcademySlugRef.current = currentUser.academySlug;
    }
  }, [currentUser?.academySlug]);

  useEffect(() => {
    if (!authChecked) return;
    if (!currentUser || currentUser.role !== 'parent') {
      let fallbackSlug = '';
      try {
        fallbackSlug = window.sessionStorage.getItem('fa_active_academy_slug') || '';
      } catch {}
      router.replace(
        withAcademyParam('/auth/parent/login', lastAcademySlugRef.current || fallbackSlug)
      );
    }
  }, [authChecked, currentUser, router]);

  const [activeSection, setActiveSection] = useState<ParentSection>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [hwFilter, setHwFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [selectedReceipt, setSelectedReceipt] = useState<FeePaymentRecord | null>(null);

  const linkedCodes = useMemo(
    () => (currentUser?.linkedStudentCodes || []).map((c) => c.trim().toUpperCase()).filter(Boolean),
    [currentUser?.linkedStudentCodes]
  );

  const [remoteChildren, setRemoteChildren] = useState<LinkedChildProfile[]>([]);
  const [pendingLinkRequests, setPendingLinkRequests] = useState<
    Array<{ id: string; studentCode: string; studentName: string; requestedAt: string }>
  >([]);
  const [isLoadingChildren, setIsLoadingChildren] = useState(true);
  const [selectedStudentCode, setSelectedStudentCode] = useState(linkedCodes[0] || '');
  const [newStudentCodeInput, setNewStudentCodeInput] = useState('');
  const brand = useTenantBranding();
  const exampleStudentCode = `${getAcademyCodePrefixFromName(brand.name)}-STU_101`;
  const [newStudentEmailInput, setNewStudentEmailInput] = useState('');
  const [newStudentMobileInput, setNewStudentMobileInput] = useState('');
  const [linkMessage, setLinkMessage] = useState<{ text: string; success: boolean } | null>(null);
  const [isLinking, setIsLinking] = useState(false);
  const linkedCodesKey = linkedCodes.join(',');

  const [upcomingActivities, setUpcomingActivities] = useState<
    Array<{ id: string; title: string; eventDate: string; activityType: string; targetBatch: string; venue?: string | null }>
  >([]);

  useEffect(() => {
    if (!brand.features.activityPlanner || !currentUser || currentUser.role !== 'parent') {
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

  const loadChildren = useCallback(
    async (codesOverride?: string[]) => {
      setIsLoadingChildren(true);
      try {
        const codesToQuery = codesOverride ? codesOverride.join(',') : linkedCodesKey;
        const url = codesToQuery
          ? `/api/parent/children?codes=${encodeURIComponent(codesToQuery)}&t=${Date.now()}`
          : `/api/parent/children?t=${Date.now()}`;
        const res = await fetch(url, { cache: 'no-store', credentials: 'include' });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (Array.isArray(data.children)) {
            setRemoteChildren(data.children);
            const serverCodes = data.children
              .map((c: { studentCode?: string }) => c.studentCode?.trim().toUpperCase())
              .filter(Boolean) as string[];
            if (serverCodes.length > 0) {
              useAuthStore.setState((state) => {
                if (!state.currentUser || state.currentUser.role !== 'parent') return state;
                const existing = (state.currentUser.linkedStudentCodes || []).map((c) =>
                  c.trim().toUpperCase()
                );
                const merged = Array.from(new Set([...existing, ...serverCodes]));
                if (merged.length === existing.length) return state;
                return {
                  currentUser: { ...state.currentUser, linkedStudentCodes: merged },
                };
              });
            }
          }
          if (Array.isArray(data.pendingRequests)) {
            setPendingLinkRequests(data.pendingRequests);
          }
        }
      } catch {
        // Fallback to strictly filtered local store records below
      } finally {
        setIsLoadingChildren(false);
      }
    },
    [linkedCodesKey]
  );

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'parent') {
      setIsLoadingChildren(false);
      return;
    }
    loadChildren();
  }, [currentUser, loadChildren]);

  const linkedStudents: LinkedChildProfile[] = useMemo(() => {
    const byCode = new Map<string, LinkedChildProfile>();

    // Strict local match ONLY against parent's linkedCodes (never expose other students)
    for (const a of accounts) {
      if (a.role !== 'student' || !a.studentCode) continue;
      const codeUpper = a.studentCode.trim().toUpperCase();
      if (!linkedCodes.includes(codeUpper)) continue;
      byCode.set(codeUpper, {
        id: a.id,
        name: a.name,
        studentCode: codeUpper,
        batch: a.batch || 'B1-Evening',
        cefrLevel: a.cefrLevel || 'Intermediate (B1)',
        course: a.course || 'Spoken English & Fluency',
        xp: a.xp ?? 200,
        level: a.level ?? 1,
        streak: a.streak ?? 1,
        attendanceRate: a.attendanceRate ?? 100,
        testMarks: 'Pending',
        remarks: '',
      });
    }

    // Server-verified children always take precedence
    for (const c of remoteChildren) {
      if (!c.studentCode) continue;
      byCode.set(c.studentCode.trim().toUpperCase(), c);
    }

    return Array.from(byCode.values());
  }, [accounts, linkedCodes, remoteChildren]);

  useEffect(() => {
    if (linkedStudents.length === 0) return;
    const exists = linkedStudents.some((s) => s.studentCode === selectedStudentCode);
    if (!selectedStudentCode || !exists) {
      setSelectedStudentCode(linkedStudents[0].studentCode);
    }
  }, [linkedStudents, selectedStudentCode]);

  const activeChild: LinkedChildProfile | null =
    linkedStudents.find((s) => s.studentCode === selectedStudentCode) || linkedStudents[0] || null;

  useEffect(() => {
    setSelectedReceipt(null);
  }, [activeChild?.studentCode]);

  // Child-scoped homework
  const [childHomeworks, setChildHomeworks] = useState<any[]>([]);
  const [hwLoading, setHwLoading] = useState(false);

  useEffect(() => {
    if (!activeChild?.studentCode) {
      setChildHomeworks([]);
      return;
    }
    let active = true;
    const loadHw = () => {
      setHwLoading(true);
      const params = new URLSearchParams();
      params.set('batch', activeChild.batch || 'B1-Evening');
      params.set('studentCode', activeChild.studentCode);
      params.set('t', String(Date.now()));

      fetch(`/api/homework?${params.toString()}`, {
        cache: 'no-store',
        credentials: 'include',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data || !Array.isArray(data.homeworks)) return;
          setChildHomeworks(data.homeworks);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setHwLoading(false);
        });
    };

    loadHw();
    const interval = setInterval(loadHw, 20000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [activeChild?.studentCode, activeChild?.batch]);

  // Child-scoped fee reminder alert (strictly for activeChild only)
  const [childFeeReminder, setChildFeeReminder] = useState<ChildFeeReminder | null>(null);
  const [childActivity, setChildActivity] = useState<{
    totalTimeSeconds: number;
    todayTimeSeconds: number;
    gamesPlayedCount: number;
    recentGames: Array<{ gameId: string; gameTitle: string; xpEarned: number; playedAt: string }>;
    quizzesSolvedCount: number;
    avgQuizScorePct: number;
    quizAttempts: Array<{
      id: string;
      quizTitle: string;
      score: number;
      total: number;
      percentage: number;
      completedAt: string;
    }>;
  } | null>(null);
  useEffect(() => {
    if (!activeChild || activeChild.feeStatus === 'Paid') {
      setChildFeeReminder(null);
      return;
    }
    let active = true;
    const params = new URLSearchParams();
    if (activeChild.id) params.set('studentId', activeChild.id);
    if (activeChild.name) params.set('name', activeChild.name);
    params.set('t', String(Date.now()));

    fetch(`/api/fee-reminders?${params.toString()}`, {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.reminders)) return;
        setChildFeeReminder(data.reminders[0] || null);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [activeChild]);

  // Child-scoped live website time, games played & quiz scores
  useEffect(() => {
    if (!activeChild?.studentCode && !activeChild?.id) {
      setChildActivity(null);
      return;
    }
    let active = true;
    const loadChildActivity = () => {
      const params = new URLSearchParams();
      if (activeChild.studentCode) params.set('studentCode', activeChild.studentCode);
      if (activeChild.id) params.set('studentId', activeChild.id);
      params.set('t', String(Date.now()));

      fetch(`/api/student-activity?${params.toString()}`, {
        cache: 'no-store',
        credentials: 'include',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active) setChildActivity(data?.activity || null);
        })
        .catch(() => {});
    };

    loadChildActivity();
    const interval = setInterval(loadChildActivity, 20000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [activeChild?.studentCode, activeChild?.id]);

  const handleLinkNewChild = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newStudentCodeInput.trim().toUpperCase();
    if (!cleanCode || !currentUser) return;
    if (!isValidClientStudentCode(cleanCode)) {
      setLinkMessage({
        text: `Please enter a valid Student ID Code (e.g. ${exampleStudentCode}).`,
        success: false,
      });
      return;
    }

    setIsLinking(true);
    setLinkMessage(null);

    try {
      const res = await fetch('/api/parent/children', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          studentCode: cleanCode,
          studentEmail: newStudentEmailInput.trim().toLowerCase(),
          studentMobile: newStudentMobileInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        setLinkMessage({
          text:
            data.error ||
            `Could not verify Student ID "${cleanCode}". Please check the code and contact details.`,
          success: false,
        });
        return;
      }

      if (data.pendingApproval) {
        setNewStudentCodeInput('');
        setNewStudentEmailInput('');
        setNewStudentMobileInput('');
        if (data.request) {
          setPendingLinkRequests((prev) =>
            prev.some((r) => r.id === data.request.id) ? prev : [data.request, ...prev]
          );
        }
        setLinkMessage({
          text:
            data.message ||
            `Request submitted for ${data.studentName || cleanCode}. Pending administrator approval.`,
          success: true,
        });
        return;
      }

      const nextCode = String(data.studentCode || cleanCode).toUpperCase();
      const nextLinked = Array.from(new Set([...linkedCodes, nextCode]));

      useAuthStore.setState((state) => ({
        currentUser: state.currentUser
          ? { ...state.currentUser, linkedStudentCodes: nextLinked }
          : null,
        accounts: state.accounts.map((acc) =>
          acc.id === state.currentUser?.id ? { ...acc, linkedStudentCodes: nextLinked } : acc
        ),
      }));

      setNewStudentCodeInput('');
      setNewStudentEmailInput('');
      setNewStudentMobileInput('');
      setSelectedStudentCode(nextCode);
      setLinkMessage({
        text: data.message || `Successfully linked ${data.studentName || nextCode}.`,
        success: true,
      });
      await loadChildren(nextLinked);
    } catch {
      setLinkMessage({ text: 'Unable to link student right now. Please try again.', success: false });
    } finally {
      setIsLinking(false);
    }
  };

  const pendingHomeworkCount = childHomeworks.filter((hw) => !hw.completed).length;
  const completedHomeworkCount = childHomeworks.filter((hw) => hw.completed).length;

  const filteredHomeworks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return childHomeworks.filter((hw) => {
      const matchesFilter =
        hwFilter === 'all' ||
        (hwFilter === 'pending' && !hw.completed) ||
        (hwFilter === 'completed' && hw.completed);
      const matchesSearch =
        !q ||
        (hw.title || '').toLowerCase().includes(q) ||
        (hw.description || '').toLowerCase().includes(q) ||
        (hw.dueDate || '').toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [childHomeworks, hwFilter, searchQuery]);

  const filteredFeeHistory = useMemo(() => {
    const list = activeChild?.feeHistory || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.amount.toLowerCase().includes(q) ||
        (item.method || '').toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q)
    );
  }, [activeChild?.feeHistory, searchQuery]);

  const navItems: FernlyCustomNavItem[] = [
    { id: 'overview', label: 'Child Overview', icon: LayoutDashboard },
    {
      id: 'homework',
      label: 'Homework & Tasks',
      icon: BookOpen,
      pill: pendingHomeworkCount > 0 ? pendingHomeworkCount : undefined,
    },
    ...(brand.features.activityPlanner
      ? [{ id: 'activities', label: 'Activities & Gallery', icon: CalendarDays }]
      : []),
    {
      id: 'fees',
      label: 'Fees & Receipts',
      icon: Receipt,
      pill: activeChild && activeChild.feeStatus !== 'Paid' ? 'Due' : undefined,
    },
    { id: 'certificates', label: 'Certificates & Reports', icon: Award },
    {
      id: 'children',
      label: 'Linked Children',
      icon: Users,
      pill: linkedStudents.length > 0 ? linkedStudents.length : undefined,
    },
  ];

  const clampedAttendance = Math.min(100, Math.max(0, Number(activeChild?.attendanceRate ?? 100)));
  const feeHistoryList = useMemo(() => activeChild?.feeHistory || [], [activeChild?.feeHistory]);
  const hwCompletionPct =
    childHomeworks.length > 0
      ? Math.round((completedHomeworkCount / childHomeworks.length) * 100)
      : 0;
  const gaugePercentage =
    childHomeworks.length > 0
      ? Math.round((clampedAttendance + hwCompletionPct) / 2)
      : clampedAttendance;
  const gaugeCenterLabel = childHomeworks.length > 0 ? 'Overall Progress' : 'Attendance Rate';

  const bentoChartRanges: BentoBarChartRange[] = useMemo(() => {
    const practiceData = (() => {
      if (childActivity?.quizAttempts && childActivity.quizAttempts.length > 0) {
        return childActivity.quizAttempts
          .slice(0, 6)
          .reverse()
          .map((q) => {
            const pct = Math.max(0, Math.min(100, Math.round(q.percentage)));
            const shortLabel =
              q.quizTitle.length > 10 ? `${q.quizTitle.slice(0, 9)}…` : q.quizTitle;
            return {
              label: shortLabel || 'Quiz',
              value: pct,
              displayValue: `${q.score}/${q.total} (${pct}%)`,
            };
          });
      }

      if (FEATURE_FLAGS.SPEAKING_LAB_ENABLED && speakingHistory.length > 0) {
        return speakingHistory
          .slice(0, 6)
          .reverse()
          .map((s) => {
            const score = Math.max(0, Math.min(100, Math.round(s.overallScore)));
            const shortLabel =
              s.promptTitle.length > 10 ? `${s.promptTitle.slice(0, 9)}…` : s.promptTitle;
            return {
              label: shortLabel || s.date || 'Speak',
              value: score,
              displayValue: `${score}/100`,
            };
          });
      }

      if (childActivity?.recentGames && childActivity.recentGames.length > 0) {
        return childActivity.recentGames
          .slice(0, 6)
          .reverse()
          .map((g) => {
            const xpVal = Math.max(0, Number(g.xpEarned || 0));
            const shortLabel =
              g.gameTitle.length > 10 ? `${g.gameTitle.slice(0, 9)}…` : g.gameTitle;
            return {
              label: shortLabel || 'Game',
              value: xpVal,
              displayValue: `+${xpVal} XP`,
            };
          });
      }

      const todaySec = childActivity?.todayTimeSeconds || 0;
      const totalSec = childActivity?.totalTimeSeconds || 0;
      if (todaySec > 0 || totalSec > 0) {
        return [
          {
            label: 'Today',
            value: Number((todaySec / 60).toFixed(1)),
            displayValue: formatDuration(todaySec),
          },
          {
            label: 'Total',
            value: Number((totalSec / 60).toFixed(1)),
            displayValue: formatDuration(totalSec),
          },
        ];
      }

      return [];
    })();

    const feeData = feeHistoryList
      .slice(0, 6)
      .reverse()
      .map((item) => {
        const numericAmount = Number(String(item.amount || '').replace(/[^0-9.]/g, '')) || 0;
        const rawLabel = (item.date || item.title || 'Fee').trim();
        const shortLabel = rawLabel.length > 10 ? `${rawLabel.slice(0, 9)}…` : rawLabel;
        return {
          label: shortLabel,
          value: numericAmount,
          displayValue: `${item.amount} (${item.status})`,
        };
      });

    const summaryData = [
      {
        label: 'Attendance',
        value: clampedAttendance,
        displayValue: `${clampedAttendance}%`,
      },
      ...(childHomeworks.length > 0
        ? [
            {
              label: 'Homework',
              value: hwCompletionPct,
              displayValue: `${completedHomeworkCount}/${childHomeworks.length} (${hwCompletionPct}%)`,
            },
          ]
        : []),
      ...((childActivity?.quizzesSolvedCount || 0) > 0
        ? [
            {
              label: 'Quiz Avg',
              value: Math.max(0, Math.min(100, Math.round(childActivity?.avgQuizScorePct || 0))),
              displayValue: `${Math.round(childActivity?.avgQuizScorePct || 0)}%`,
            },
          ]
        : []),
      ...(FEATURE_FLAGS.SPEAKING_LAB_ENABLED && speakingHistory?.[0]
        ? [
            {
              label: 'Speaking',
              value: Math.max(0, Math.min(100, Math.round(speakingHistory[0].overallScore))),
              displayValue: `${Math.round(speakingHistory[0].overallScore)}/100`,
            },
          ]
        : []),
    ];

    return [
      { id: 'practice', label: 'Practice', data: practiceData },
      { id: 'fees', label: 'Fee History', data: feeData },
      { id: 'summary', label: 'Summary', data: summaryData },
    ];
  }, [
    childActivity,
    childHomeworks.length,
    clampedAttendance,
    completedHomeworkCount,
    feeHistoryList,
    hwCompletionPct,
    speakingHistory,
  ]);

  const bentoTaskItems: BentoTaskListItem[] = useMemo(() => {
    const items: BentoTaskListItem[] = [];

    for (const hw of childHomeworks.slice(0, 4)) {
      items.push({
        id: `hw-${hw.id}`,
        title: hw.title || 'Assigned Homework',
        subtitle: hw.dueDate ? `Due: ${hw.dueDate}` : `Batch: ${activeChild?.batch || 'General'}`,
        status: hw.completed ? 'complete' : 'pending',
        statusLabel: hw.completed ? 'Done' : 'Pending',
        icon: hw.completed ? (
          <CheckCircle className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Clock className="h-4 w-4" aria-hidden="true" />
        ),
        onClick: () => setActiveSection('homework'),
      });
    }

    const latestFee = feeHistoryList[0];
    if (latestFee) {
      items.push({
        id: `fee-${latestFee.id}`,
        title: latestFee.title || 'Fee Receipt',
        subtitle: `${latestFee.amount} • ${latestFee.date}`,
        status: latestFee.status === 'Paid' ? 'complete' : 'pending',
        statusLabel: latestFee.status === 'Paid' ? 'Paid' : 'Due',
        icon: <Receipt className="h-4 w-4" aria-hidden="true" />,
        onClick: () => setActiveSection('fees'),
      });
    } else if (activeChild) {
      const feeStatus = activeChild.feeStatus || 'Unpaid';
      items.push({
        id: 'fee-status-summary',
        title: 'Tuition Fee Status',
        subtitle:
          feeStatus === 'Paid'
            ? 'All dues cleared'
            : 'No paid receipts recorded yet',
        status:
          feeStatus === 'Paid'
            ? 'complete'
            : feeStatus === 'Partial'
              ? 'in_progress'
              : 'pending',
        statusLabel: feeStatus,
        icon: <Receipt className="h-4 w-4" aria-hidden="true" />,
        onClick: () => setActiveSection('fees'),
      });
    }

    return items;
  }, [activeChild, childHomeworks, feeHistoryList]);

  const activeFeeStatus = activeChild?.feeStatus;
  const bentoCommunityItems: BentoCommunityItem[] = useMemo(() => {
    const items: BentoCommunityItem[] = [];

    if (brand.whatsappUrl) {
      items.push({
        id: 'whatsapp-helpline',
        title: 'Message Center Helpline',
        subtitle: 'WhatsApp support desk',
        href: brand.whatsappUrl,
        external: true,
        icon: <MessageCircle className="h-4 w-4" aria-hidden="true" />,
      });
    }

    if (brand.helplineTel) {
      items.push({
        id: 'call-academy',
        title: 'Call Academy',
        subtitle: brand.helpline || 'Direct phone support',
        href: brand.helplineTel,
        icon: <Phone className="h-4 w-4" aria-hidden="true" />,
      });
    }

    items.push({
      id: 'view-fee-receipts',
      title: 'View Fee Receipts',
      subtitle: activeFeeStatus
        ? `Status: ${activeFeeStatus} • ${feeHistoryList.length} receipt${feeHistoryList.length === 1 ? '' : 's'}`
        : 'Tuition ledger & payment receipts',
      onClick: () => setActiveSection('fees'),
      icon: <Receipt className="h-4 w-4" aria-hidden="true" />,
    });

    items.push({
      id: 'manage-linked-children',
      title: 'Manage Linked Children',
      subtitle: `${linkedStudents.length} child${linkedStudents.length === 1 ? '' : 'ren'} linked`,
      onClick: () => setActiveSection('children'),
      icon: <Users className="h-4 w-4" aria-hidden="true" />,
    });

    return items;
  }, [
    activeFeeStatus,
    brand.helpline,
    brand.helplineTel,
    brand.whatsappUrl,
    feeHistoryList.length,
    linkedStudents.length,
  ]);

  if (!authChecked || currentUser?.role !== 'parent') {
    return (
      <main className="min-h-screen w-full flex items-center justify-center bg-[#F7F6F3] dark:bg-[#0A0E0B] text-[#131A15] dark:text-[#E7EEE9] p-6">
        <div className="rounded-3xl border border-[#E3E7E4] dark:border-[#243029] bg-white dark:bg-[#172019] px-7 py-6 text-center shadow-sm space-y-2">
          <p className="text-sm font-bold">Verifying Parent Session...</p>
          <p className="text-xs text-[#646D67] dark:text-[#9BA69F]">
            Redirecting to Parent Login if not signed in.
          </p>
        </div>
      </main>
    );
  }

  const parentNotificationPrefs: ShellNotificationPrefItem[] = [
    {
      key: 'feeDue5Days',
      title: 'Fee Due 5-Day Early Alert',
      desc: 'Receive an early reminder 5 days before your child’s fee due date or when balance is pending.',
    },
    {
      key: 'attendanceAlerts',
      title: 'Child Attendance Alerts (<80%)',
      desc: 'Instant alert if your child’s attendance falls below 80%.',
    },
    {
      key: 'weeklyProgress',
      title: 'Weekly XP, Games & Quiz Summary',
      desc: 'Digest of your child’s weekly study time, games played, and quiz scores.',
    },
    {
      key: 'childLiveClasses',
      title: 'Child’s Upcoming Online Classes',
      desc: 'Reminder before your child’s scheduled live Zoom/Meet sessions.',
    },
  ];

  return (
    <>
      <FernlyShell
        customNavItems={navItems}
        activeCustomNavId={activeSection}
        onCustomNavSelect={(id) => setActiveSection(id as ParentSection)}
        brandSubtitle="Parent & Guardian Portal"
        menuLabel="Parent Portal"
        searchPlaceholder="Search homework, receipts, remarks..."
        onSearchChange={(q) => setSearchQuery(q)}
        hideQuizzesItem
        customNotificationPrefs={parentNotificationPrefs}
        notificationStorageKey={`parent_notif_prefs:${brand.slug || 'default'}`}
        notificationUpdateEvent="sys-role-notif-prefs-updated"
        promoCard={{
          badge: 'Parent Support Desk',
          description: `Questions about attendance, fees, or progress? Call ${brand.name} Help Desk.`,
          ctaLabel: brand.helpline ? `Call ${brand.helpline}` : `Contact ${brand.name}`,
          onCtaClick: () => {
            if (typeof window !== 'undefined' && brand.helplineTel) {
              window.location.href = brand.helplineTel;
            }
          },
        }}
      >
        <div className="w-full space-y-6">
          {/* Header & Child Switcher */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft)',
                    color: 'var(--fernly-accent-text)',
                  }}
                >
                  <HeartHandshake className="w-3 h-3" />
                  Read-Only Child Oversight
                </span>
                {currentUser?.relationship && (
                  <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Guardian: {currentUser.name} ({currentUser.relationship})
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {activeSection === 'overview' && 'Child Progress Overview'}
                {activeSection === 'homework' && 'Assigned Homework & Tasks'}
                {activeSection === 'activities' && 'Activities & Center Gallery'}
                {activeSection === 'fees' && 'Fees & Payment History'}
                {activeSection === 'certificates' && 'Certificates & Academic Report'}
                {activeSection === 'children' && 'Linked Children & Guardian'}
              </h1>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
                Verified spoken English growth, attendance, assessment marks, fees, and faculty notes for your child only.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeSection !== 'overview' && linkedStudents.length > 1 &&
                linkedStudents.map((child) => {
                  const isSelected = selectedStudentCode === child.studentCode;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => setSelectedStudentCode(child.studentCode)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                        isSelected ? 'text-white shadow-xs' : 'hover:opacity-85'
                      }`}
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--fernly-accent)',
                              borderColor: 'var(--fernly-accent)',
                            }
                          : {
                              backgroundColor: 'var(--fernly-surface)',
                              borderColor: 'var(--fernly-border)',
                            }
                      }
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>
                        {child.name} ({child.studentCode})
                      </span>
                    </button>
                  );
                })}

              <button
                type="button"
                onClick={() => loadChildren()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
                title="Refresh child data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingChildren ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('children')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-accent-text)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Link Child</span>
              </button>
            </div>
          </div>

          {/* Empty / Linking State when no linked child */}
          {!activeChild ? (
            <div
              className="rounded-3xl border p-8 text-center max-w-xl mx-auto space-y-4 shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div
                className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft)',
                  color: 'var(--fernly-accent-text)',
                }}
              >
                <HeartHandshake className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold">
                {isLoadingChildren ? 'Loading your child’s verified profile...' : 'No Child Profile Linked Yet'}
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
                {isLoadingChildren
                  ? 'Please wait while we fetch your linked student record.'
                  : `Enter your child’s unique Student ID Code (e.g. ${exampleStudentCode}) below to view their attendance, performance, fees, and teacher remarks.`}
              </p>
              {!isLoadingChildren && (
                <form onSubmit={handleLinkNewChild} className="space-y-2.5 max-w-sm mx-auto text-left">
                  <input
                    type="text"
                    required
                    placeholder={`Student ID Code (e.g. ${exampleStudentCode})`}
                    value={newStudentCodeInput}
                    onChange={(e) => setNewStudentCodeInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 border rounded-xl text-xs font-mono uppercase focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                  <input
                    type="email"
                    required
                    placeholder="Child's Registered Email"
                    value={newStudentEmailInput}
                    onChange={(e) => setNewStudentEmailInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 border rounded-xl text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="tel"
                      placeholder="Child's Registered Mobile (10 digits)"
                      value={newStudentMobileInput}
                      onChange={(e) => setNewStudentMobileInput(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 border rounded-xl text-xs focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={isLinking}
                      className="px-4 py-2.5 text-white rounded-xl text-xs font-bold disabled:opacity-60 cursor-pointer shrink-0"
                      style={{ backgroundColor: 'var(--fernly-accent)' }}
                    >
                      {isLinking ? 'Submitting...' : 'Request Link'}
                    </button>
                  </div>
                </form>
              )}
              {pendingLinkRequests.length > 0 && (
                <div className="max-w-sm mx-auto rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-left text-xs space-y-1">
                  <p className="font-bold text-amber-600 dark:text-amber-400">
                    Pending Administrator Approval:
                  </p>
                  {pendingLinkRequests.map((req) => (
                    <p key={req.id} style={{ color: 'var(--fernly-text-muted)' }}>
                      {req.studentName} ({req.studentCode}) — awaiting admin review
                    </p>
                  ))}
                </div>
              )}
              {linkMessage && (
                <p
                  className={`text-xs font-bold ${
                    linkMessage.success ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {linkMessage.text}
                </p>
              )}
            </div>
          ) : (
            <>
              {/* SECTION 1: CHILD OVERVIEW */}
              {activeSection === 'overview' && (
                <div className="w-full min-w-0 space-y-5">
                  {/* Multi-Child Switcher Bar (when >1 child linked) */}
                  {linkedStudents.length > 1 && (
                    <div
                      className="flex flex-wrap items-center gap-2 rounded-2xl border p-2.5 sm:px-3.5"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <span
                        className="px-1.5 text-[11px] font-bold uppercase tracking-wider shrink-0"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        Switch Child:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {linkedStudents.map((child) => {
                          const isSelected = selectedStudentCode === child.studentCode;
                          return (
                            <button
                              key={child.id}
                              type="button"
                              onClick={() => setSelectedStudentCode(child.studentCode)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                                isSelected ? 'text-white shadow-xs' : 'hover:opacity-85'
                              }`}
                              style={
                                isSelected
                                  ? {
                                      backgroundColor: 'var(--fernly-accent)',
                                      borderColor: 'var(--fernly-accent)',
                                    }
                                  : {
                                      backgroundColor: 'var(--fernly-canvas)',
                                      borderColor: 'var(--fernly-border)',
                                      color: 'var(--fernly-text)',
                                    }
                              }
                            >
                              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate max-w-[180px]">
                                {child.name} ({child.studentCode})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Child-Scoped Fee Reminder Alert (if sent by Admin) */}
                  {childFeeReminder && activeChild.feeStatus !== 'Paid' && (
                    <div className="rounded-2xl border border-rose-500/30 bg-rose-500/[0.07] dark:bg-rose-500/10 p-4 sm:p-5 shadow-2xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                            <BellRing className="w-5 h-5" />
                          </div>
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                Fee Notice • {childFeeReminder.feeStatus}
                              </span>
                              <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                                Sent {childFeeReminder.sentAt} by {childFeeReminder.sentBy}
                              </span>
                            </div>
                            <h2 className="text-sm sm:text-base font-bold">{childFeeReminder.title}</h2>
                            <p className="text-xs sm:text-[13px] leading-relaxed" style={{ color: 'var(--fernly-text-muted)' }}>
                              {childFeeReminder.message}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveSection('fees')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-white shadow-xs hover:opacity-95 cursor-pointer"
                            style={{ backgroundColor: 'var(--fernly-accent)' }}
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            <span>View Fees &amp; Receipts</span>
                          </button>
                          {brand.helpline && brand.helplineTel && (
                            <a
                              href={brand.helplineTel}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold hover:opacity-85"
                              style={{
                                backgroundColor: 'var(--fernly-surface)',
                                borderColor: 'var(--fernly-border)',
                              }}
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>{brand.helpline}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Crisp Selected-Child Overview Header + 2 Pill CTAs */}
                  <div
                    className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border p-4 sm:p-5"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
                          {activeChild.name}
                        </h2>
                        <span
                          className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold font-mono"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text-muted)',
                          }}
                        >
                          {activeChild.studentCode}
                        </span>
                      </div>
                      <div
                        className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        <span>{activeChild.batch || 'General Batch'}</span>
                        <span aria-hidden="true">•</span>
                        <span
                          className="font-semibold"
                          style={{ color: 'var(--fernly-accent-text)' }}
                        >
                          {activeChild.cefrLevel || 'Intermediate (B1)'}
                        </span>
                        <span aria-hidden="true">•</span>
                        <span className="truncate">
                          {activeChild.course || 'Spoken English & Fluency'}
                        </span>
                        {activeChild.testMarks && (
                          <>
                            <span aria-hidden="true">•</span>
                            <span>Assessment: {activeChild.testMarks}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveSection('fees')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        <Receipt className="w-3.5 h-3.5 shrink-0" />
                        <span>View Fees &amp; Receipts</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCertificateModalOpen(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold transition-opacity hover:opacity-85 cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                      >
                        <Award className="w-3.5 h-3.5 shrink-0" />
                        <span>View Certificate</span>
                      </button>
                    </div>
                  </div>

                  {/* 4-Column Responsive Bento KPI Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <BentoKpiCard
                      icon={<GraduationCap className="h-5 w-5" aria-hidden="true" />}
                      value={`${clampedAttendance}%`}
                      label="Attendance Rate"
                      accentBadge={activeChild.batch || undefined}
                      trend={{
                        text:
                          clampedAttendance >= 80
                            ? 'Regular attendance standing'
                            : 'Below 80% — needs attention',
                        direction: clampedAttendance >= 80 ? 'up' : 'down',
                      }}
                      onViewDetails={() => setActiveSection('children')}
                    />

                    <BentoKpiCard
                      icon={<Flame className="h-5 w-5" aria-hidden="true" />}
                      value={`${(activeChild.xp ?? 0).toLocaleString()} XP`}
                      label="XP & Level"
                      accentBadge={activeChild.cefrLevel || undefined}
                      trend={{
                        text: `Lv ${activeChild.level ?? 1} • ${activeChild.streak ?? 0}d streak`,
                        direction: (activeChild.streak ?? 0) > 0 ? 'up' : 'neutral',
                      }}
                      onViewDetails={() => setActiveSection('certificates')}
                    />

                    <BentoKpiCard
                      icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
                      value={activeChild.feeStatus || 'Unpaid'}
                      label="Fee Status"
                      accentBadge={
                        activeChild.feeStatus === 'Paid' ? 'Cleared' : 'Action Due'
                      }
                      trend={{
                        text:
                          activeChild.feeStatus === 'Paid'
                            ? `${feeHistoryList.length} receipt${feeHistoryList.length === 1 ? '' : 's'} recorded`
                            : activeChild.feeStatus === 'Partial'
                              ? `Partial • ${feeHistoryList.length} receipt${feeHistoryList.length === 1 ? '' : 's'}`
                              : feeHistoryList.length > 0
                                ? `${feeHistoryList.length} ledger entr${feeHistoryList.length === 1 ? 'y' : 'ies'}`
                                : 'No paid receipts yet',
                        direction:
                          activeChild.feeStatus === 'Paid'
                            ? 'up'
                            : activeChild.feeStatus === 'Partial'
                              ? 'neutral'
                              : 'down',
                      }}
                      onViewDetails={() => setActiveSection('fees')}
                    />

                    <BentoKpiCard
                      icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
                      value={
                        childHomeworks.length > 0
                          ? `${completedHomeworkCount}/${childHomeworks.length}`
                          : formatDuration(childActivity?.totalTimeSeconds || 0)
                      }
                      label="Homework & Practice"
                      accentBadge={
                        pendingHomeworkCount > 0 ? `${pendingHomeworkCount} Pending` : undefined
                      }
                      trend={{
                        text:
                          childHomeworks.length > 0
                            ? `${pendingHomeworkCount} pending • ${formatDuration(childActivity?.todayTimeSeconds || 0)} today`
                            : `Today: ${formatDuration(childActivity?.todayTimeSeconds || 0)} • ${childActivity?.gamesPlayedCount || 0} games`,
                        direction:
                          completedHomeworkCount > 0 || (childActivity?.todayTimeSeconds || 0) > 0
                            ? 'up'
                            : 'neutral',
                      }}
                      onViewDetails={() => setActiveSection('homework')}
                    />
                  </div>

                  {/* Middle Bento Row (7 / 5) */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
                    <div className="lg:col-span-7 min-w-0">
                      <BentoBarChartCard
                        title="Child Progress & Activity Trend"
                        subtitle={`Live practice scores, fee ledger & completion summary for ${activeChild.name}`}
                        ranges={bentoChartRanges}
                        defaultRangeId="practice"
                        emptyMessage={`No entries recorded yet for ${activeChild.name} in this view.`}
                      />
                    </div>

                    <div className="lg:col-span-5 min-w-0">
                      <BentoTaskListCard
                        title="Recent Homework & Fee Updates"
                        actionLabel="View All"
                        onAction={() => setActiveSection('homework')}
                        items={bentoTaskItems}
                        emptyMessage={`No homework or fee updates recorded for ${activeChild.name} yet.`}
                      />
                    </div>
                  </div>

                  {/* Bottom Bento Row (8 / 4) */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
                    <div className="lg:col-span-8 min-w-0">
                      <BentoRadialGaugeCard
                        title="Attendance & Homework Breakdown"
                        subtitle={`Attendance standing, homework progress & streak for ${activeChild.name}`}
                        percentage={gaugePercentage}
                        centerLabel={gaugeCenterLabel}
                        items={[
                          {
                            label: 'Attendance Rate',
                            count: `${clampedAttendance}%`,
                            color: 'var(--fernly-accent)',
                          },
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
                            label: 'Current Streak',
                            count: `${activeChild.streak ?? 0}d`,
                            color: '#3b82f6',
                          },
                        ]}
                      />
                    </div>

                    <div className="lg:col-span-4 min-w-0">
                      <BentoCommunityCard
                        title="Support & Quick Links"
                        items={bentoCommunityItems}
                      />
                    </div>
                  </div>

                  {/* Preserved Faculty Academic Remarks & Live Activity Details */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
                    {/* Teacher Academic Remarks */}
                    <div
                      className="lg:col-span-5 min-w-0 rounded-2xl border p-4 sm:p-5 space-y-3"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm sm:text-base flex items-center gap-2 min-w-0">
                          <span
                            className="w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0"
                            style={{
                              backgroundColor: 'var(--fernly-accent-soft)',
                              color: 'var(--fernly-accent-text)',
                            }}
                          >
                            {getAcademyInitials(brand.name)}
                          </span>
                          <span className="truncate">
                            Teacher&apos;s Academic Remarks
                            {brand.founderName ? ` • ${brand.founderName}` : ''}
                          </span>
                        </h3>
                        <span
                          className="text-[11px] shrink-0"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          Faculty Note
                        </span>
                      </div>
                      <div
                        className="p-4 rounded-xl border text-xs sm:text-sm leading-relaxed italic"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        {activeChild.remarks
                          ? `“${activeChild.remarks}”`
                          : `Enrolled in ${activeChild.batch || 'General Batch'}. Faculty academic remarks for ${activeChild.name} (${activeChild.studentCode}) will appear here once updated by ${brand.founderName || 'your faculty'}.`}
                      </div>

                      {/* Speaking Assessment Summary (only when Speaking Lab feature flag is active) */}
                      {FEATURE_FLAGS.SPEAKING_LAB_ENABLED && speakingHistory?.[0] && (
                        <div
                          className="p-3 rounded-xl border text-xs space-y-1"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--fernly-accent-text)' }}>
                            <Mic className="w-3.5 h-3.5 shrink-0" />
                            <span>Recent Speaking Session</span>
                          </div>
                          <p className="font-bold truncate">{speakingHistory[0].promptTitle}</p>
                        </div>
                      )}
                    </div>

                    {/* Child Website Time, Games Played & Quiz Scores Card */}
                    <div
                      className="lg:col-span-7 min-w-0 rounded-2xl border p-4 sm:p-5 space-y-4"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-bold text-sm sm:text-base">
                            Website Time, Games &amp; Quiz Activity
                          </h3>
                          <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                            Live tracking of {activeChild.name}&apos;s time spent, games played &amp; solved quizzes
                          </p>
                        </div>
                        <span
                          className="px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums shrink-0"
                          style={{
                            backgroundColor: 'var(--fernly-accent-soft)',
                            color: 'var(--fernly-accent-text)',
                          }}
                        >
                          Today: {formatDuration(childActivity?.todayTimeSeconds || 0)}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div
                          className="p-3.5 rounded-xl border space-y-1 min-w-0"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                            <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--fernly-accent-text)' }} />
                            <span className="truncate">Time on Website</span>
                          </div>
                          <p className="text-xl font-bold tabular-nums">
                            {formatDuration(childActivity?.totalTimeSeconds || 0)}
                          </p>
                          <p className="text-[11px] tabular-nums" style={{ color: 'var(--fernly-text-muted)' }}>
                            Today: {formatDuration(childActivity?.todayTimeSeconds || 0)}
                          </p>
                        </div>

                        <div
                          className="p-3.5 rounded-xl border space-y-1 min-w-0"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                            <Gamepad2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--fernly-accent-text)' }} />
                            <span className="truncate">Games Played</span>
                          </div>
                          <p className="text-xl font-bold tabular-nums">
                            {childActivity?.gamesPlayedCount || 0}
                          </p>
                          <p className="text-[11px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                            {childActivity?.recentGames?.[0]?.gameTitle
                              ? `Last: ${childActivity.recentGames[0].gameTitle}`
                              : 'No games logged yet'}
                          </p>
                        </div>

                        <div
                          className="p-3.5 rounded-xl border space-y-1 min-w-0"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                            <Trophy className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--fernly-accent-text)' }} />
                            <span className="truncate">Quizzes Solved</span>
                          </div>
                          <p className="text-xl font-bold tabular-nums">
                            {childActivity?.quizzesSolvedCount || 0}{' '}
                            <span className="text-xs font-semibold" style={{ color: 'var(--fernly-accent-text)' }}>
                              ({childActivity?.avgQuizScorePct || 0}% avg)
                            </span>
                          </p>
                          <p className="text-[11px] truncate tabular-nums" style={{ color: 'var(--fernly-text-muted)' }}>
                            {childActivity?.quizAttempts?.[0]
                              ? `Latest: ${childActivity.quizAttempts[0].score}/${childActivity.quizAttempts[0].total}`
                              : 'No quiz scores logged'}
                          </p>
                        </div>
                      </div>

                      {((childActivity?.recentGames?.length || 0) > 0 ||
                        (childActivity?.quizAttempts?.length || 0) > 0) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          {childActivity?.recentGames && childActivity.recentGames.length > 0 && (
                            <div
                              className="p-3.5 rounded-xl border space-y-2 min-w-0"
                              style={{
                                backgroundColor: 'var(--fernly-canvas)',
                                borderColor: 'var(--fernly-border)',
                              }}
                            >
                              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--fernly-text-muted)' }}>
                                Recent Games Played
                              </p>
                              <div className="space-y-1.5 text-xs">
                                {childActivity.recentGames.slice(0, 3).map((g, idx) => (
                                  <div key={`${g.gameId}-${idx}`} className="flex items-center justify-between gap-2 min-w-0">
                                    <span className="font-semibold truncate">{g.gameTitle}</span>
                                    <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: 'var(--fernly-accent-text)' }}>
                                      +{g.xpEarned} XP
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {childActivity?.quizAttempts && childActivity.quizAttempts.length > 0 && (
                            <div
                              className="p-3.5 rounded-xl border space-y-2 min-w-0"
                              style={{
                                backgroundColor: 'var(--fernly-canvas)',
                                borderColor: 'var(--fernly-border)',
                              }}
                            >
                              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--fernly-text-muted)' }}>
                                Recent Quiz Scores
                              </p>
                              <div className="space-y-1.5 text-xs">
                                {childActivity.quizAttempts.slice(0, 3).map((q) => (
                                  <div key={q.id} className="flex items-center justify-between gap-2 min-w-0">
                                    <span className="font-semibold truncate">{q.quizTitle}</span>
                                    <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: 'var(--fernly-accent-text)' }}>
                                      {q.score}/{q.total} ({q.percentage}%)
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {brand.features.activityPlanner && upcomingActivities.length > 0 && (
                    <div
                      className="rounded-3xl border p-5 space-y-3 shadow-2xs"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CalendarDays className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
                          <h3 className="text-sm font-extrabold">Upcoming Center Activities</h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveSection('activities')}
                          className="text-xs font-bold cursor-pointer hover:underline"
                          style={{ color: 'var(--fernly-accent-text)' }}
                        >
                          View Calendar &amp; Gallery
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {upcomingActivities.slice(0, 3).map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => setActiveSection('activities')}
                            className="rounded-2xl border p-3 text-left space-y-1 cursor-pointer hover:opacity-90"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                            }}
                          >
                            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--fernly-accent-text)' }}>
                              {act.eventDate} &bull; {act.targetBatch}
                            </p>
                            <p className="text-xs font-bold truncate">{act.title}</p>
                            {act.venue && (
                              <p className="text-[11px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                                {act.venue}
                              </p>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SECTION: ACTIVITIES & CENTER GALLERY */}
              {brand.features.activityPlanner && activeSection === 'activities' && (
                <ActivitiesAndGalleryTab
                  role="parent"
                  childStudentIds={linkedStudents
                    .flatMap((s) => [s.id, s.studentCode])
                    .filter(Boolean) as string[]}
                />
              )}

              {/* SECTION 2: HOMEWORK & TASKS */}
              {activeSection === 'homework' && (
                <div
                  className="rounded-3xl border p-5 sm:p-7 space-y-5 shadow-2xs"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold">
                        {activeChild.name}&apos;s Assigned Homework
                      </h2>
                      <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                        Showing {filteredHomeworks.length} of {childHomeworks.length} assignments for batch {activeChild.batch}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 p-1 rounded-full border" style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}>
                      {(['all', 'pending', 'completed'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setHwFilter(tab)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize transition-colors cursor-pointer ${
                            hwFilter === tab ? 'text-white' : 'hover:opacity-80'
                          }`}
                          style={
                            hwFilter === tab
                              ? { backgroundColor: 'var(--fernly-accent)' }
                              : { color: 'var(--fernly-text-muted)' }
                          }
                        >
                          {tab}
                        </button>
                      ))}
                    </div>
                  </div>

                  {hwLoading && filteredHomeworks.length === 0 ? (
                    <p className="text-xs py-6 text-center" style={{ color: 'var(--fernly-text-muted)' }}>
                      Loading assigned homework...
                    </p>
                  ) : filteredHomeworks.length === 0 ? (
                    <div
                      className="p-8 rounded-2xl border border-dashed text-center text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text-muted)',
                      }}
                    >
                      No matching homework assignments found for {activeChild.name}.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredHomeworks.map((hw) => (
                        <div
                          key={hw.id}
                          className="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          <div className="flex items-start gap-3">
                            {hw.completed ? (
                              <CheckCircle className="w-5 h-5 text-emerald-500 mt-0.5 shrink-0" />
                            ) : (
                              <Clock className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
                            )}
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-bold">{hw.title}</h3>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                    hw.completed
                                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  {hw.completed ? 'Completed' : 'Pending'}
                                </span>
                              </div>
                              {hw.description && (
                                <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                                  {hw.description}
                                </p>
                              )}
                              <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                                Due: {hw.dueDate}
                              </p>
                            </div>
                          </div>
                          {typeof hw.attachmentUrl === 'string' &&
                            (hw.attachmentUrl.startsWith('/api/pdf') ||
                              hw.attachmentUrl.startsWith('https://')) && (
                              <a
                                href={hw.attachmentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="self-start sm:self-center inline-flex shrink-0 items-center gap-1.5 rounded-full bg-sky-500/15 hover:bg-sky-500/25 px-3 py-1.5 text-xs font-bold text-sky-700 dark:text-sky-300 transition-colors whitespace-nowrap"
                                title={
                                  hw.attachmentTitle ||
                                  hw.attachmentFileName ||
                                  'Open attached homework PDF'
                                }
                              >
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span>Open PDF</span>
                                <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                              </a>
                            )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SECTION 3: FEES & RECEIPTS */}
              {activeSection === 'fees' && (
                <div className="space-y-6">
                  <div
                    className="rounded-3xl border p-5 sm:p-7 space-y-5 shadow-2xs"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-bold">
                          Fee Status &amp; Payment Receipts
                        </h2>
                        <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                          Verified tuition ledger for {activeChild.name} ({activeChild.studentCode})
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold ${
                          activeChild.feeStatus === 'Paid'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : activeChild.feeStatus === 'Partial'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        Overall Status: {activeChild.feeStatus || 'Unpaid'}
                      </span>
                    </div>

                    {childFeeReminder && activeChild.feeStatus !== 'Paid' && (
                      <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/[0.07] text-xs space-y-1">
                        <div className="flex items-center gap-2 font-bold text-rose-600 dark:text-rose-400">
                          <BellRing className="w-4 h-4" />
                          <span>{childFeeReminder.title}</span>
                        </div>
                        <p style={{ color: 'var(--fernly-text-muted)' }}>{childFeeReminder.message}</p>
                      </div>
                    )}

                    <AcademyUpiPaymentCard
                      studentName={activeChild.name}
                      studentCode={activeChild.studentCode}
                      feeStatus={activeChild.feeStatus}
                    />

                    <ParentOnlineFeesSection
                      studentId={activeChild.id}
                      studentName={activeChild.name}
                      studentCode={activeChild.studentCode}
                      batch={activeChild.batch}
                    />

                    {filteredFeeHistory.length === 0 ? (
                      <div
                        className="p-8 rounded-2xl border border-dashed text-center text-xs"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }}
                      >
                        No fee payment entries recorded yet for {activeChild.name}.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {filteredFeeHistory.map((item) => (
                          <div
                            key={item.id}
                            className="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                            }}
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-sm">{item.title}</p>
                              <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                                {item.status === 'Paid' ? 'Paid on' : 'Due'} {item.date}
                                {item.method ? ` • ${item.method}` : ''}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <span
                                className={`font-bold px-3 py-1 rounded-full text-xs shrink-0 tabular-nums ${
                                  item.status === 'Paid'
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {item.amount} ({item.status})
                              </span>
                              <button
                                type="button"
                                onClick={() => setSelectedReceipt(item)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold fy-btn-soft cursor-pointer whitespace-nowrap"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Receipt PDF</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SECTION 4: CERTIFICATES & ACADEMIC REPORT */}
              {activeSection === 'certificates' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div
                    className="rounded-3xl border p-6 space-y-4 shadow-2xs"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-10 h-10 rounded-2xl flex items-center justify-center"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft)',
                          color: 'var(--fernly-accent-text)',
                        }}
                      >
                        <Award className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold">Verified Course Certificate</h2>
                        <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                          Official {brand.name} achievement credential
                        </p>
                      </div>
                    </div>

                    <div
                      className="p-4 rounded-2xl border space-y-2 text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <p className="font-bold text-sm">Spoken English &amp; Soft Skills Completion</p>
                      <p style={{ color: 'var(--fernly-text-muted)' }}>
                        Recipient: <strong>{activeChild.name}</strong> ({activeChild.studentCode})
                      </p>
                      <p style={{ color: 'var(--fernly-text-muted)' }}>
                        CEFR Standing: <strong>{activeChild.cefrLevel || 'Intermediate (B1)'}</strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setCertificateModalOpen(true)}
                        className="flex-1 py-2.5 px-4 rounded-xl text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 hover:opacity-95 cursor-pointer"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        <Eye className="w-4 h-4" />
                        <span>Preview Certificate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCertificateModalOpen(true)}
                        className="py-2.5 px-4 rounded-xl border font-bold text-xs inline-flex items-center gap-1.5 hover:opacity-85 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <Download className="w-4 h-4" />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>

                  <div
                    className="rounded-3xl border p-6 space-y-4 shadow-2xs"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold">Academic Progress Report</h2>
                        <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                          Print-ready summary for {activeChild.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-85 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}>
                        <span style={{ color: 'var(--fernly-text-muted)' }}>Attendance</span>
                        <p className="text-lg font-bold tabular-nums mt-0.5">{clampedAttendance}%</p>
                      </div>
                      <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}>
                        <span style={{ color: 'var(--fernly-text-muted)' }}>Latest Marks</span>
                        <p className="text-lg font-bold tabular-nums mt-0.5">{activeChild.testMarks || 'Pending'}</p>
                      </div>
                      <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}>
                        <span style={{ color: 'var(--fernly-text-muted)' }}>Total XP</span>
                        <p className="text-lg font-bold tabular-nums mt-0.5">{activeChild.xp ?? 200} XP</p>
                      </div>
                      <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}>
                        <span style={{ color: 'var(--fernly-text-muted)' }}>Fee Status</span>
                        <p className="text-lg font-bold mt-0.5">{activeChild.feeStatus || 'Unpaid'}</p>
                      </div>
                      <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}>
                        <span style={{ color: 'var(--fernly-text-muted)' }}>Website Time</span>
                        <p className="text-lg font-bold tabular-nums mt-0.5">{formatDuration(childActivity?.totalTimeSeconds || 0)}</p>
                      </div>
                      <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}>
                        <span style={{ color: 'var(--fernly-text-muted)' }}>Games &amp; Quizzes</span>
                        <p className="text-lg font-bold tabular-nums mt-0.5">
                          {childActivity?.gamesPlayedCount || 0} Games • {childActivity?.quizzesSolvedCount || 0} Quizzes
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 5: LINKED CHILDREN & GUARDIAN */}
              {activeSection === 'children' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 space-y-4">
                    <div
                      className="rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xs"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <h2 className="text-base font-bold">
                        Your Linked Children ({linkedStudents.length})
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {linkedStudents.map((child) => {
                          const isCurrent = child.studentCode === activeChild.studentCode;
                          return (
                            <div
                              key={child.id}
                              className="p-4 rounded-2xl border space-y-3"
                              style={{
                                backgroundColor: 'var(--fernly-canvas)',
                                borderColor: isCurrent ? 'var(--fernly-accent)' : 'var(--fernly-border)',
                              }}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-bold text-sm">{child.name}</p>
                                  <p className="text-[11px] font-mono" style={{ color: 'var(--fernly-text-muted)' }}>
                                    {child.studentCode} • {child.batch}
                                  </p>
                                </div>
                                {isCurrent && (
                                  <span
                                    className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                                    style={{
                                      backgroundColor: 'var(--fernly-accent-soft)',
                                      color: 'var(--fernly-accent-text)',
                                    }}
                                  >
                                    Active
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center justify-between text-xs tabular-nums" style={{ color: 'var(--fernly-text-muted)' }}>
                                <span>{child.attendanceRate}% Att.</span>
                                <span>{child.xp} XP</span>
                                <span>{child.feeStatus || 'Unpaid'}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStudentCode(child.studentCode);
                                  setActiveSection('overview');
                                }}
                                className="w-full py-2 rounded-xl text-xs font-bold cursor-pointer transition-opacity hover:opacity-90"
                                style={
                                  isCurrent
                                    ? {
                                        backgroundColor: 'var(--fernly-surface)',
                                        border: '1px solid var(--fernly-border)',
                                      }
                                    : {
                                        backgroundColor: 'var(--fernly-accent)',
                                        color: '#ffffff',
                                      }
                                }
                              >
                                {isCurrent ? 'Open Overview' : 'Switch & View Child'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 space-y-6">
                    {/* Link Another Child */}
                    <div
                      className="rounded-3xl border p-5 sm:p-6 space-y-3 shadow-2xs"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <h3 className="font-bold text-sm flex items-center gap-1.5">
                        <Plus className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
                        <span>Link Sibling / Another Student</span>
                      </h3>
                      <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                        Have another child studying at {brand.name}? Verify their Student ID and registered details to request an Admin-approved link.
                      </p>
                      <form onSubmit={handleLinkNewChild} className="space-y-2">
                        <input
                          type="text"
                          required
                          placeholder={`Student ID Code (e.g. ${exampleStudentCode})`}
                          value={newStudentCodeInput}
                          onChange={(e) => setNewStudentCodeInput(e.target.value)}
                          className="w-full px-3 py-2.5 border rounded-xl text-xs font-mono uppercase focus:outline-none"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        />
                        <input
                          type="email"
                          required
                          placeholder="Child's Registered Email"
                          value={newStudentEmailInput}
                          onChange={(e) => setNewStudentEmailInput(e.target.value)}
                          className="w-full px-3 py-2.5 border rounded-xl text-xs focus:outline-none"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        />
                        <div className="flex gap-2">
                          <input
                            type="tel"
                            placeholder="Child's Registered Mobile"
                            value={newStudentMobileInput}
                            onChange={(e) => setNewStudentMobileInput(e.target.value)}
                            className="flex-1 px-3 py-2.5 border rounded-xl text-xs focus:outline-none"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                            }}
                          />
                          <button
                            type="submit"
                            disabled={isLinking}
                            className="px-4 py-2.5 text-white rounded-xl text-xs font-bold disabled:opacity-60 cursor-pointer"
                            style={{ backgroundColor: 'var(--fernly-accent)' }}
                          >
                            {isLinking ? 'Submitting...' : 'Request Link'}
                          </button>
                        </div>
                      </form>
                      {pendingLinkRequests.length > 0 && (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs space-y-1">
                          <p className="font-bold text-amber-600 dark:text-amber-400">
                            Pending Admin Review:
                          </p>
                          {pendingLinkRequests.map((req) => (
                            <p key={req.id} style={{ color: 'var(--fernly-text-muted)' }}>
                              {req.studentName} ({req.studentCode})
                            </p>
                          ))}
                        </div>
                      )}
                      {linkMessage && (
                        <p
                          className={`text-xs font-bold ${
                            linkMessage.success ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                          }`}
                        >
                          {linkMessage.text}
                        </p>
                      )}
                    </div>

                    {/* Guardian Profile Photo */}
                    <div
                      className="rounded-3xl border p-5 sm:p-6 space-y-3 shadow-2xs"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <h3 className="font-bold text-sm">Guardian Profile Photo</h3>
                      <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                        Update your parent account display photo shown in the top bar.
                      </p>
                      <ProfilePhotoPicker name={currentUser?.name || 'Parent'} size="md" showButton />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </FernlyShell>

      {/* Certificate Modal */}
      <CertificateModal
        recipientName={activeChild?.name}
        recipientCefr={activeChild?.cefrLevel}
      />

      {/* Fee Receipt Modal */}
      {activeChild && (
        <FeeReceiptModal
          isOpen={Boolean(selectedReceipt)}
          onClose={() => setSelectedReceipt(null)}
          receipt={selectedReceipt}
          student={{
            name: activeChild.name,
            studentCode: activeChild.studentCode,
            batch: activeChild.batch,
          }}
          overallFeeStatus={activeChild.feeStatus}
        />
      )}
    </>
  );
}
