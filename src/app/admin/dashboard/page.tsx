'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getAcademyCodePrefixFromName, useAuthStore, UserAccount } from '@/lib/authStore';
import { useAppStore } from '@/lib/store';
import { useModalEscape } from '@/lib/useModalEscape';
import { useTenantBranding, withAcademyParam } from '@/lib/useTenantBranding';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import FernlyShell, {
  FernlyCustomNavItem,
  ShellNotificationPrefItem,
} from '@/components/FernlyShell';
import FacultyPortalTab from '@/components/FacultyPortalTab';
import QuotaAndBroadcastBanner from '@/components/admin/QuotaAndBroadcastBanner';
import AdminBrandingCard from '@/components/admin/AdminBrandingCard';
import AdminFeesTab from '@/components/admin/AdminFeesTab';
import AdminExpensesTab from '@/components/admin/AdminExpensesTab';
import ImpersonationBanner from '@/components/admin/ImpersonationBanner';
import {
  BentoBarChartCard,
  BentoBarChartRange,
  BentoCommunityCard,
  BentoKpiCard,
  BentoRadialGaugeCard,
  BentoTaskListCard,
  BentoTaskListItem,
} from '@/components/ui/BentoDashboardWidgets';
import {
  LayoutDashboard,
  ShieldCheck,
  Users,
  GraduationCap,
  BookOpen,
  CheckCircle,
  XCircle,
  Clock,
  FileText,
  Search,
  RefreshCw,
  Trash2,
  UserCheck,
  UserPlus,
  Ban,
  ArrowUpRight,
  SlidersHorizontal,
  Activity,
  Bell,
  Plus,
  Pencil,
  Save,
  X,
  IndianRupee,
  CalendarDays,
  AlertCircle,
  Layers,
  Briefcase,
  KeyRound,
  Copy,
  Check,
  Video,
  PlayCircle,
  MessageCircle,
  Lock,
  Unlock,
  Sparkles,
  ArrowRight,
  Building2,
  MapPin,
  Phone,
  TrendingUp,
} from 'lucide-react';
import {
  CourseDurationMonths,
} from '@/lib/certificateUtils';
import {
  createFeeReminderWhatsAppUrl,
  createWeeklyProgressWhatsAppUrl,
  getPendingFeeAmount,
} from '@/lib/whatsappTemplates';

const OnlineClassesModule = dynamic(() => import('@/components/OnlineClassesModule'), {
  ssr: false,
});
const StaffRecordedLecturesTab = dynamic(
  () => import('@/components/lectures/StaffRecordedLecturesTab'),
  { ssr: false }
);
const ActivitiesAndGalleryTab = dynamic(
  () => import('@/components/activities/ActivitiesAndGalleryTab'),
  { ssr: false }
);

type AdminSection = 'overview' | 'teachers' | 'users' | 'lms' | 'fees' | 'expenses' | 'online-classes' | 'recorded-lectures' | 'activities' | 'notifications' | 'audit';

interface CloudNotifItem {
  id: string;
  title: string;
  message: string;
  mode: 'online' | 'offline' | 'hybrid';
  timing?: string;
  createdAt: string;
}

interface CloudBatchItem {
  id: string;
  name: string;
  mode: 'online' | 'offline' | 'hybrid';
  timing?: string;
  level?: string;
  createdAt?: string;
}

interface TeacherInviteItem {
  id: string;
  code: string;
  isUsed: boolean;
  expiresAt: string | null;
  createdAt: string | null;
  status: 'active' | 'used' | 'expired';
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const {
    accounts,
    accountsHydrated,
    auditLogs,
    approveTeacher,
    rejectTeacher,
    currentUser,
    syncRemoteAccounts,
    applyRemoteAccountDeletions,
    removeStudentAccount,
  } = useAuthStore();
  const { students, reconcileStudentsFromServer, deleteStudent, applyRemoteStudentDeletions } = useAppStore();
  const brand = useTenantBranding();
  const academyCodePrefix = getAcademyCodePrefixFromName(brand.name);

  const [activeTab, setActiveTab] = useState<AdminSection>('overview');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (
      tabParam === 'overview' ||
      tabParam === 'teachers' ||
      tabParam === 'users' ||
      tabParam === 'lms' ||
      tabParam === 'expenses' ||
      tabParam === 'notifications' ||
      tabParam === 'audit'
    ) {
      setActiveTab(tabParam);
    } else if (tabParam === 'fees' && brand.features.feeCollection) {
      setActiveTab('fees');
    } else if (tabParam === 'online-classes' && FEATURE_FLAGS.ONLINE_CLASSES_ENABLED) {
      setActiveTab('online-classes');
    } else if (tabParam === 'recorded-lectures' && brand.features.recordedLectures) {
      setActiveTab('recorded-lectures');
    }
  }, [brand.features.feeCollection, brand.features.recordedLectures]);
  const [roleFilter, setRoleFilter] = useState('All');
  const [searchUser, setSearchUser] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    password: '',
    mobile: '',
    role: 'student' as 'student' | 'teacher' | 'parent' | 'admin',
    batch: 'B1-Evening',
  });
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Cloud Batches state
  const [batches, setBatches] = useState<CloudBatchItem[]>([
    { id: 'batch-b1-evening', name: 'B1-Evening', mode: 'hybrid', timing: 'Mon–Fri • 6:00 PM', level: 'B1 Intermediate' },
    { id: 'batch-a2-morning', name: 'A2-Morning', mode: 'offline', timing: 'Mon–Fri • 10:00 AM', level: 'A2 Elementary' },
    { id: 'batch-b2-advanced', name: 'B2-Advanced', mode: 'hybrid', timing: 'Mon–Fri • 7:30 PM', level: 'B2 Upper-Intermediate' },
    { id: 'batch-ielts', name: 'IELTS-Batch', mode: 'online', timing: 'Mon–Sat • 8:00 PM', level: 'IELTS 7.0+ Target' },
  ]);
  const [showCreateBatchModal, setShowCreateBatchModal] = useState(false);

  useModalEscape(
    Boolean(showCreateModal || showCreateBatchModal),
    () => {
      if (showCreateModal) setShowCreateModal(false);
      else if (showCreateBatchModal) setShowCreateBatchModal(false);
    }
  );
  const [newBatchForm, setNewBatchForm] = useState({
    name: '',
    mode: 'hybrid' as 'hybrid' | 'online' | 'offline',
    timing: '',
    level: '',
  });
  const [creatingBatch, setCreatingBatch] = useState(false);
  const [batchError, setBatchError] = useState('');

  // Notifications Control Room state
  const [notifList, setNotifList] = useState<CloudNotifItem[]>([]);
  const [pendingParentLinks, setPendingParentLinks] = useState<
    Array<{
      id: string;
      parentId: string;
      parentName: string;
      parentEmail: string;
      studentCode: string;
      studentName: string;
      requestedAt: string;
    }>
  >([]);
  const [teacherInvites, setTeacherInvites] = useState<TeacherInviteItem[]>([]);
  const [studentActivities, setStudentActivities] = useState<
    Array<{
      studentKey: string;
      studentId?: string;
      studentCode?: string;
      studentEmail?: string;
      gamesPlayedCount: number;
      quizzesSolvedCount: number;
      avgQuizScorePct: number;
    }>
  >([]);
  const [envInviteCodes, setEnvInviteCodes] = useState<string[]>([]);
  const [customInviteCode, setCustomInviteCode] = useState('');
  const [inviteExpiryDays, setInviteExpiryDays] = useState(30);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [deletingInviteId, setDeletingInviteId] = useState<string | null>(null);
  const [copiedInviteCode, setCopiedInviteCode] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState('');
  const [notifLoading, setNotifLoading] = useState(false);
  const [newNotif, setNewNotif] = useState({
    title: '',
    mode: 'online' as 'online' | 'offline' | 'hybrid',
    timing: '',
    message: '',
  });
  const [editingNotifId, setEditingNotifId] = useState<string | null>(null);
  const [editNotifDraft, setEditNotifDraft] = useState({
    title: '',
    mode: 'online' as 'online' | 'offline' | 'hybrid',
    timing: '',
    message: '',
  });
  const [promoDraft, setPromoDraft] = useState({
    enabled: false,
    badge: '',
    description: '',
    ctaLabel: '',
    ctaUrl: '',
  });
  const [promoSaving, setPromoSaving] = useState(false);
  const [promoStatus, setPromoStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/promo-card?academy=${encodeURIComponent(brand.slug || '')}&t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.promoCard) return;
        setPromoDraft({
          enabled: Boolean(data.promoCard.enabled),
          badge: String(data.promoCard.badge || ''),
          description: String(data.promoCard.description || ''),
          ctaLabel: String(data.promoCard.ctaLabel || ''),
          ctaUrl: String(data.promoCard.ctaUrl || ''),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [brand.slug]);

  const handleSavePromoCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoSaving(true);
    setPromoStatus(null);
    try {
      const res = await fetch('/api/admin/promo-card', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(promoDraft),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPromoStatus({ type: 'err', text: data.error || 'Failed to save promo card.' });
        return;
      }
      setPromoStatus({
        type: 'ok',
        text: promoDraft.enabled
          ? 'Promo card saved and published to student sidebars.'
          : 'Promo card saved (currently hidden).',
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sys-promo-card-updated'));
      }
    } catch {
      setPromoStatus({ type: 'err', text: 'Network error while saving promo card.' });
    } finally {
      setPromoSaving(false);
    }
  };

  const handleClearPromoCard = async () => {
    setPromoSaving(true);
    setPromoStatus(null);
    try {
      const res = await fetch('/api/admin/promo-card', {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        setPromoStatus({ type: 'err', text: 'Failed to remove promo card.' });
        return;
      }
      setPromoDraft({ enabled: false, badge: '', description: '', ctaLabel: '', ctaUrl: '' });
      setPromoStatus({ type: 'ok', text: 'Promo card removed from sidebars.' });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sys-promo-card-updated'));
      }
    } catch {
      setPromoStatus({ type: 'err', text: 'Network error while removing promo card.' });
    } finally {
      setPromoSaving(false);
    }
  };

  const loadNotifications = useCallback(async () => {
    setNotifLoading(true);
    try {
      const res = await fetch(`/api/notifications?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.notifications)) {
        setNotifList(data.notifications);
      }
    } catch {
      // keep current state
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handlePublishNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNotif.title.trim() || !newNotif.message.trim()) return;
    const res = await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(newNotif),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.notifications)) setNotifList(data.notifications);
      setNewNotif({ title: '', mode: 'online', timing: '', message: '' });
    }
  };

  const handleSaveNotifEdit = async (id: string) => {
    const res = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id, ...editNotifDraft }),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.notifications)) setNotifList(data.notifications);
      setEditingNotifId(null);
    }
  };

  const handleDeleteNotif = async (id: string) => {
    const res = await fetch(`/api/notifications?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.notifications)) setNotifList(data.notifications);
    }
  };

  const syncAllUsers = useCallback(async () => {
    setIsSyncing(true);
    try {
      const ts = Date.now();
      const [
        usersResult,
        studentsResult,
        batchesResult,
        parentLinksResult,
        invitesResult,
        activitiesResult,
      ] = await Promise.allSettled([
          fetch(`/api/users?t=${ts}`, {
            cache: 'no-store',
            credentials: 'include',
          }),
          fetch(`/api/students?t=${ts}`, {
            cache: 'no-store',
            credentials: 'include',
          }),
          fetch(`/api/batches?t=${ts}`, {
            cache: 'no-store',
            credentials: 'include',
          }),
          fetch(`/api/parent/children?pending=1&t=${ts}`, {
            cache: 'no-store',
            credentials: 'include',
          }),
          fetch(`/api/admin/teacher-invites?t=${ts}`, {
            cache: 'no-store',
            credentials: 'include',
          }),
          fetch(`/api/student-activity?t=${ts}`, {
            cache: 'no-store',
            credentials: 'include',
          }),
        ]);

      let syncedSomething = false;

      if (usersResult.status === 'fulfilled' && usersResult.value.ok) {
        const data = await usersResult.value.json();
        const remoteUsers = Array.isArray(data.users) ? data.users : null;
        const deletedKeys = Array.isArray(data.deletedKeys) ? data.deletedKeys : [];

        if (deletedKeys.length > 0) {
          applyRemoteAccountDeletions(deletedKeys);
          applyRemoteStudentDeletions(deletedKeys);
        }
        if (remoteUsers) {
          syncRemoteAccounts(remoteUsers, deletedKeys);
        }
        syncedSomething = true;
      }

      if (studentsResult.status === 'fulfilled' && studentsResult.value.ok) {
        const studentData = await studentsResult.value.json();
        if (Array.isArray(studentData.students)) {
          const studentDeletedKeys = Array.isArray(studentData.deletedKeys)
            ? studentData.deletedKeys
            : [];
          reconcileStudentsFromServer(studentData.students, studentDeletedKeys);
          syncedSomething = true;
        }
      }

      if (batchesResult.status === 'fulfilled' && batchesResult.value.ok) {
        const batchData = await batchesResult.value.json();
        if (Array.isArray(batchData.batches) && batchData.batches.length > 0) {
          setBatches(batchData.batches);
        }
      }

      if (parentLinksResult.status === 'fulfilled' && parentLinksResult.value.ok) {
        const linksData = await parentLinksResult.value.json();
        if (Array.isArray(linksData.pendingRequests)) {
          setPendingParentLinks(linksData.pendingRequests);
        }
      }

      if (invitesResult.status === 'fulfilled' && invitesResult.value.ok) {
        const invData = await invitesResult.value.json();
        if (Array.isArray(invData.invites)) {
          setTeacherInvites(invData.invites);
        }
        if (Array.isArray(invData.envCodes)) {
          setEnvInviteCodes(invData.envCodes);
        }
      }

      if (activitiesResult.status === 'fulfilled' && activitiesResult.value.ok) {
        const actData = await activitiesResult.value.json();
        if (Array.isArray(actData.list)) {
          setStudentActivities(actData.list);
        }
      }

      if (syncedSomething) {
        setLastSyncedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      }
    } catch {
      // ignore transient network errors
    } finally {
      setIsSyncing(false);
    }
  }, [syncRemoteAccounts, applyRemoteAccountDeletions, applyRemoteStudentDeletions, reconcileStudentsFromServer]);

  useEffect(() => {
    syncAllUsers();
    const onFocus = () => syncAllUsers();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncAllUsers();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = setInterval(syncAllUsers, 5000);

    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
    };
  }, [syncAllUsers]);

  // Redirect to /auth/admin/login immediately if admin signs out
  const hadAdminRef = useRef(false);
  const lastAcademySlugRef = useRef('');
  useEffect(() => {
    if (currentUser?.academySlug) {
      lastAcademySlugRef.current = currentUser.academySlug;
    }
  }, [currentUser?.academySlug]);
  useEffect(() => {
    if (currentUser?.role === 'admin') {
      hadAdminRef.current = true;
    } else if (hadAdminRef.current || accountsHydrated) {
      let fallbackSlug = '';
      try {
        fallbackSlug = window.sessionStorage.getItem('fa_active_academy_slug') || '';
      } catch {}
      router.replace(
        withAcademyParam('/auth/admin/login', lastAcademySlugRef.current || fallbackSlug)
      );
    }
  }, [currentUser, accountsHydrated, router]);

  const handleApproveTeacher = async (teacher: UserAccount) => {
    approveTeacher(teacher.id);
    await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: teacher.id, email: teacher.email, status: 'active' }),
    }).catch(() => {});
    syncAllUsers();
  };

  const handleRejectTeacher = async (teacher: UserAccount) => {
    rejectTeacher(teacher.id);
    await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: teacher.id, email: teacher.email, status: 'disabled' }),
    }).catch(() => {});
    syncAllUsers();
  };

  const handleCopyInviteCode = (code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedInviteCode(code);
    setTimeout(() => {
      setCopiedInviteCode((curr) => (curr === code ? null : curr));
    }, 2000);
  };

  const handleCreateTeacherInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError('');
    setCreatingInvite(true);
    try {
      const res = await fetch('/api/admin/teacher-invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          customCode: customInviteCode.trim() || undefined,
          expiresInDays: inviteExpiryDays,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.invite) {
        setInviteError(data.error || 'Failed to generate invitation code.');
        return;
      }
      setTeacherInvites((prev) => [data.invite, ...prev]);
      setCustomInviteCode('');
      handleCopyInviteCode(data.invite.code);
    } catch {
      setInviteError('Network error while creating invitation code.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleDeleteTeacherInvite = async (id: string) => {
    setDeletingInviteId(id);
    setInviteError('');
    try {
      const res = await fetch(`/api/admin/teacher-invites?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setInviteError(data.error || 'Failed to revoke invitation code.');
        return;
      }
      setTeacherInvites((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setInviteError('Network error while revoking invitation code.');
    } finally {
      setDeletingInviteId(null);
    }
  };

  const [certUpdatingKey, setCertUpdatingKey] = useState<string | null>(null);

  const handleUpdateStudentCertificate = async (
    user: UserAccount,
    updates: { courseDurationMonths?: CourseDurationMonths; certificateReleased?: boolean }
  ) => {
    const key = user.id || user.email;
    setCertUpdatingKey(key);
    try {
      const res = await fetch('/api/students', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: user.id,
          email: user.email,
          ...updates,
        }),
      });
      if (res.ok) {
        await syncAllUsers();
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setCertUpdatingKey(null);
    }
  };

  const handleToggleUserStatus = async (user: UserAccount) => {
    const nextStatus = user.status === 'active' ? 'disabled' : 'active';
    await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: user.id, email: user.email, status: nextStatus }),
    }).catch(() => {});
    syncAllUsers();
  };

  const handleDeleteUserAccount = async (user: UserAccount) => {
    removeStudentAccount(user.id, user.email);
    if (user.role === 'student') {
      deleteStudent(user.id);
    }
    const params = new URLSearchParams();
    params.set('id', user.id);
    if (user.email) params.set('email', user.email);
    await fetch(`/api/users?${params.toString()}`, {
      method: 'DELETE',
      credentials: 'include',
    }).catch(() => {});
    syncAllUsers();
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(createForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCreateError(data.error || 'Failed to create user.');
        return;
      }
      setShowCreateModal(false);
      setCreateForm({
        name: '',
        email: '',
        password: '',
        mobile: '',
        role: 'student',
        batch: 'B1-Evening',
      });
      await syncAllUsers();
    } catch {
      setCreateError('Network error while creating user.');
    } finally {
      setCreating(false);
    }
  };

  const handleReviewParentLink = async (requestId: string, action: 'approve' | 'reject') => {
    try {
      const res = await fetch('/api/parent/children', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ requestId, action }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (Array.isArray(data.pendingRequests)) {
          setPendingParentLinks(data.pendingRequests);
        }
        await syncAllUsers();
      }
    } catch {
      // ignore transient network errors
    }
  };

  const syncedAccounts = accountsHydrated ? accounts : [];
  const pendingTeachers = syncedAccounts.filter(
    (a) => a.role === 'teacher' && a.status === 'pending_approval'
  );
  const activeTeachers = syncedAccounts.filter(
    (a) => a.role === 'teacher' && a.status === 'active'
  );

  const findStudentActivity = (std?: (typeof students)[number], u?: UserAccount) => {
    const targetId = std?.id || u?.id;
    const targetCode = (std?.studentCode || u?.studentCode || '').toUpperCase();
    const targetEmail = (std?.email || u?.email || '').trim().toLowerCase();
    return studentActivities.find(
      (a) =>
        (targetCode && a.studentCode?.toUpperCase() === targetCode) ||
        (targetEmail && a.studentEmail?.toLowerCase() === targetEmail) ||
        (targetId && a.studentId === targetId)
    );
  };

  const findStudentForAccount = (u: UserAccount) =>
    students.find(
      (s) =>
        s.id === u.id ||
        (u.studentCode && s.studentCode?.toUpperCase() === u.studentCode.toUpperCase()) ||
        (u.email && s.email?.toLowerCase() === u.email.trim().toLowerCase())
    );

  const resolvePhoneForStudent = (s: (typeof students)[number]): string | undefined => {
    if (s.phone && s.phone.trim()) return s.phone;
    const matched = syncedAccounts.find(
      (a) =>
        a.id === s.id ||
        (s.studentCode && a.studentCode?.toUpperCase() === s.studentCode.toUpperCase()) ||
        (s.email && a.email.toLowerCase() === s.email.trim().toLowerCase())
    );
    return matched?.mobile;
  };

  const pendingFeeStudents = students.filter((s) => (s.feeStatus || 'Unpaid') !== 'Paid');

  const feeAndAttendanceMetrics = useMemo(() => {
    const totalStudentsCount = students.length;
    const feesPaidStudents = students.filter((s) => s.feeStatus === 'Paid');
    const partialFeeStudents = students.filter((s) => s.feeStatus === 'Partial');
    const unpaidFeeStudents = students.filter((s) => !s.feeStatus || s.feeStatus === 'Unpaid');
    const pendingFeesCount = partialFeeStudents.length + unpaidFeeStudents.length;
    const feeCollectionRate =
      totalStudentsCount > 0 ? Math.round((feesPaidStudents.length / totalStudentsCount) * 100) : 0;

    const totalCollectedAmount = students
      .flatMap((s) => s.feeHistory || [])
      .filter((f) => f.status === 'Paid')
      .reduce((sum, f) => {
        const numeric = Number(String(f.amount || '').replace(/[^\d.]/g, ''));
        return sum + (Number.isFinite(numeric) ? numeric : 0);
      }, 0);

    const avgAttendance =
      totalStudentsCount > 0
        ? Math.round(
            students.reduce(
              (sum, s) => sum + (typeof s.attendance === 'number' ? s.attendance : 0),
              0
            ) / totalStudentsCount
          )
        : 0;

    const batchMap = new Map<
      string,
      { count: number; attendanceSum: number; paidCount: number; pendingCount: number }
    >();
    for (const b of batches) {
      const bName = b.name.trim();
      if (bName && !batchMap.has(bName)) {
        batchMap.set(bName, { count: 0, attendanceSum: 0, paidCount: 0, pendingCount: 0 });
      }
    }
    for (const s of students) {
      const batchName = (s.batch || 'General').trim() || 'General';
      const entry = batchMap.get(batchName) || {
        count: 0,
        attendanceSum: 0,
        paidCount: 0,
        pendingCount: 0,
      };
      entry.count += 1;
      entry.attendanceSum += typeof s.attendance === 'number' ? s.attendance : 0;
      if (s.feeStatus === 'Paid') {
        entry.paidCount += 1;
      } else {
        entry.pendingCount += 1;
      }
      batchMap.set(batchName, entry);
    }

    const batchMetrics = Array.from(batchMap.entries())
      .map(([batch, info]) => ({
        batch,
        count: info.count,
        avgAttendance: info.count > 0 ? Math.round(info.attendanceSum / info.count) : 0,
        paidCount: info.paidCount,
        pendingCount: info.pendingCount,
      }))
      .sort((a, b) => a.batch.localeCompare(b.batch));

    return {
      totalStudentsCount,
      feesPaidCount: feesPaidStudents.length,
      partialFeesCount: partialFeeStudents.length,
      unpaidFeesCount: unpaidFeeStudents.length,
      pendingFeesCount,
      feeCollectionRate,
      totalCollectedAmount,
      avgAttendance,
      batchMetrics,
    };
  }, [students, batches]);

  const feeTrendRanges: BentoBarChartRange[] = useMemo(() => {
    const parsePaymentAmount = (raw?: string): number => {
      const numeric = Number(String(raw || '').replace(/[^\d.]/g, ''));
      return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
    };

    const parsePaymentDate = (raw?: string): Date | null => {
      if (!raw) return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      const parsed = new Date(trimmed);
      if (!Number.isNaN(parsed.getTime())) return parsed;
      // Handle DD/MM/YYYY or DD-MM-YYYY fallback
      const match = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
      if (match) {
        const day = Number(match[1]);
        const month = Number(match[2]) - 1;
        const year = Number(match[3]);
        const fallback = new Date(year, month, day);
        if (!Number.isNaN(fallback.getTime())) return fallback;
      }
      return null;
    };

    const paidEntries = students.flatMap((s) =>
      (s.feeHistory || [])
        .filter((f) => f.status === 'Paid')
        .map((f) => ({
          date: parsePaymentDate(f.date),
          amount: parsePaymentAmount(f.amount),
        }))
        .filter((entry): entry is { date: Date; amount: number } => Boolean(entry.date) && entry.amount > 0)
    );

    const today = new Date();
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const dayKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const dailyMap = new Map<string, number>();
    for (const entry of paidEntries) {
      const k = dayKey(entry.date);
      dailyMap.set(k, (dailyMap.get(k) || 0) + entry.amount);
    }

    const dailyData = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(startOfToday);
      d.setDate(startOfToday.getDate() - (6 - i));
      const amount = dailyMap.get(dayKey(d)) || 0;
      return {
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        value: amount,
        displayValue: `₹${Math.round(amount).toLocaleString('en-IN')}`,
      };
    });

    const weeklyData = Array.from({ length: 4 }, (_, i) => {
      const endOffset = (3 - i) * 7;
      const start = new Date(startOfToday);
      start.setDate(startOfToday.getDate() - endOffset - 6);
      const end = new Date(startOfToday);
      end.setDate(startOfToday.getDate() - endOffset);
      end.setHours(23, 59, 59, 999);

      const amount = paidEntries.reduce((sum, entry) => {
        const ts = entry.date.getTime();
        return ts >= start.getTime() && ts <= end.getTime() ? sum + entry.amount : sum;
      }, 0);

      return {
        label: i === 3 ? 'This Wk' : `W-${3 - i}`,
        value: amount,
        displayValue: `₹${Math.round(amount).toLocaleString('en-IN')}`,
      };
    });

    const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthlyMap = new Map<string, number>();
    for (const entry of paidEntries) {
      const k = monthKey(entry.date);
      monthlyMap.set(k, (monthlyMap.get(k) || 0) + entry.amount);
    }

    const monthlyData = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth() - (5 - i), 1);
      const amount = monthlyMap.get(monthKey(d)) || 0;
      return {
        label: d.toLocaleDateString('en-IN', { month: 'short' }),
        value: amount,
        displayValue: `₹${Math.round(amount).toLocaleString('en-IN')}`,
      };
    });

    return [
      { id: 'daily', label: 'Daily', data: dailyData },
      { id: 'weekly', label: 'Weekly', data: weeklyData },
      { id: 'monthly', label: 'Monthly', data: monthlyData },
    ];
  }, [students]);

  const recentStudentTaskItems: BentoTaskListItem[] = useMemo(() => {
    const targetTab: AdminSection = brand.features.feeCollection ? 'fees' : 'users';
    const sorted = [...students].sort((a, b) => {
      const tsA = Date.parse(a.enrolledAt || a.createdDate || '') || 0;
      const tsB = Date.parse(b.enrolledAt || b.createdDate || '') || 0;
      if (tsA !== tsB) return tsB - tsA;
      return 0;
    });

    return sorted.slice(0, 6).map((s) => {
      const pendingAmount = getPendingFeeAmount(s.feeHistory);
      const att = Math.min(100, Math.max(0, Math.round(Number(s.attendance) || 0)));
      const status: BentoTaskListItem['status'] =
        s.feeStatus === 'Paid'
          ? 'complete'
          : s.feeStatus === 'Partial'
          ? 'in_progress'
          : 'pending';
      const statusLabel =
        s.feeStatus === 'Paid'
          ? 'Paid'
          : s.feeStatus === 'Partial'
          ? 'Partial'
          : 'Unpaid';

      return {
        id: s.id,
        title: s.name,
        subtitle: `${s.batch || 'General'} • ${att}% att.${
          status !== 'complete' && pendingAmount ? ` • ₹${pendingAmount.toLocaleString('en-IN')} due` : ''
        }`,
        status,
        statusLabel,
        icon: <GraduationCap className="w-4 h-4" />,
        onClick: () => setActiveTab(targetTab),
      };
    });
  }, [students, brand.features.feeCollection]);

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBatchError('');
    if (newBatchForm.name.trim().length < 2) {
      setBatchError('Batch name must be at least 2 characters.');
      return;
    }
    setCreatingBatch(true);
    try {
      const res = await fetch('/api/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: newBatchForm.name.trim(),
          mode: newBatchForm.mode,
          timing: newBatchForm.timing.trim() || undefined,
          level: newBatchForm.level.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBatchError(data.error || 'Failed to create batch.');
        return;
      }
      if (Array.isArray(data.batches)) {
        setBatches(data.batches);
      }
      setShowCreateBatchModal(false);
      setNewBatchForm({ name: '', mode: 'hybrid', timing: '', level: '' });
    } catch {
      setBatchError('Network error while creating batch.');
    } finally {
      setCreatingBatch(false);
    }
  };

  const filteredUsers = syncedAccounts.filter((u) => {
    const matchesRole = roleFilter === 'All' || u.role === roleFilter;
    const matchesSearch =
      !searchUser.trim() ||
      u.name.toLowerCase().includes(searchUser.toLowerCase()) ||
      u.email.toLowerCase().includes(searchUser.toLowerCase()) ||
      (u.mobile && u.mobile.includes(searchUser)) ||
      (u.studentCode && u.studentCode.toLowerCase().includes(searchUser.toLowerCase())) ||
      (u.teacherCode && u.teacherCode.toLowerCase().includes(searchUser.toLowerCase()));
    return matchesRole && matchesSearch;
  });

  const filteredAuditLogs = auditLogs.filter(
    (log) =>
      !searchUser.trim() ||
      log.email.toLowerCase().includes(searchUser.toLowerCase()) ||
      log.action.toLowerCase().includes(searchUser.toLowerCase()) ||
      log.details.toLowerCase().includes(searchUser.toLowerCase())
  );

  const navItems: FernlyCustomNavItem[] = [
    { id: 'overview', label: 'Command Center', icon: LayoutDashboard },
    {
      id: 'teachers',
      label: 'Faculty Approvals',
      icon: UserCheck,
      pill:
        pendingTeachers.length + pendingParentLinks.length > 0
          ? pendingTeachers.length + pendingParentLinks.length
          : undefined,
    },
    {
      id: 'users',
      label: 'Users & Roles',
      icon: Users,
      pill: students.length > 0 ? students.length : undefined,
    },
    { id: 'lms', label: 'LMS & Content', icon: SlidersHorizontal },
    ...(brand.features.feeCollection
      ? [
          {
            id: 'fees',
            label: 'Fees & Receipts',
            icon: IndianRupee,
            pill: pendingFeeStudents.length > 0 ? pendingFeeStudents.length : undefined,
          },
        ]
      : []),
    { id: 'expenses', label: 'Expense & Profit', icon: TrendingUp },
    ...(FEATURE_FLAGS.ONLINE_CLASSES_ENABLED
      ? [{ id: 'online-classes', label: 'Online Classes', icon: Video, pill: 'Live' }]
      : []),
    ...(brand.features.recordedLectures
      ? [{ id: 'recorded-lectures', label: 'Recorded Lectures', icon: PlayCircle }]
      : []),
    ...(brand.features.activityPlanner
      ? [{ id: 'activities', label: 'Activities & Gallery', icon: CalendarDays }]
      : []),
    { id: 'crm', label: 'AI CRM & Leads', icon: Briefcase, pill: 'CRM' },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      pill: notifList.length > 0 ? notifList.length : undefined,
    },
    { id: 'audit', label: 'Security & Audit', icon: ShieldCheck },
  ];

  const adminNotificationPrefs: ShellNotificationPrefItem[] = [
    {
      key: 'facultyApprovals',
      title: 'Faculty Registration Approvals',
      desc: 'Alert when new teachers sign up and await admin verification.',
    },
    {
      key: 'overdueFees',
      title: 'Pending & Overdue Student Fees',
      desc: 'Notify when students have pending balances or overdue installments.',
    },
    {
      key: 'parentLinkRequests',
      title: 'Parent–Child Link Requests',
      desc: 'Alert when guardians submit a student code to link their account.',
    },
    {
      key: 'capacityAlerts',
      title: 'Plan Capacity & Quota Alerts',
      desc: 'Warn when student or teacher count approaches your plan limit.',
    },
  ];

  const adminInitials = (currentUser?.name || brand.name || 'AD')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const adminProfilePanel = (
    <div
      className="rounded-2xl border p-6 space-y-6"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center font-extrabold text-lg shrink-0"
            style={{
              backgroundColor: 'var(--fernly-accent-soft)',
              color: 'var(--fernly-accent-text)',
            }}
          >
            {adminInitials || 'AD'}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold truncate">
                {currentUser?.name || 'Academy Owner'}
              </h2>
              <span
                className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft)',
                  color: 'var(--fernly-accent-text)',
                }}
              >
                Coaching Admin
              </span>
            </div>
            <p className="text-xs truncate" style={{ color: 'var(--fernly-text-muted)' }}>
              {currentUser?.email || '—'}
            </p>
            <div
              className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px]"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              <span className="inline-flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5" />
                {brand.name}
              </span>
              {brand.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {brand.location}
                </span>
              )}
              {brand.helpline && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" />
                  {brand.helpline}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/crm/dashboard"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white hover:opacity-95 transition-opacity"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Open AI CRM</span>
          </Link>
          <button
            type="button"
            onClick={syncAllUsers}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-semibold cursor-pointer disabled:opacity-60"
            style={{ borderColor: 'var(--fernly-border)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Supabase'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Accounts', value: syncedAccounts.length },
          { label: 'Active Students', value: students.length },
          { label: 'Faculty Members', value: activeTeachers.length },
          { label: 'Active Batches', value: batches.length },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <p className="text-[11px] font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
              {stat.label}
            </p>
            <p className="text-xl font-extrabold mt-0.5 tabular-nums">{stat.value}</p>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <FernlyShell
      customNavItems={navItems}
      activeCustomNavId={activeTab}
      onCustomNavSelect={(id) => {
        if (id === 'crm') {
          router.push('/crm/dashboard');
          return;
        }
        setActiveTab(id as AdminSection);
      }}
      brandSubtitle="Admin Control Room"
      menuLabel="Control Room"
      searchPlaceholder="Search users, roles, logs..."
      onSearchChange={(q) => setSearchUser(q)}
      hideQuizzesItem
      customProfilePanel={adminProfilePanel}
      customAppearanceExtras={<AdminBrandingCard />}
      customNotificationPrefs={adminNotificationPrefs}
      notificationStorageKey={`admin_notif_prefs:${brand.slug || 'default'}`}
      notificationUpdateEvent="sys-role-notif-prefs-updated"
      promoCard={{
        badge: isSyncing ? 'Syncing Supabase...' : 'Supabase Live Sync',
        description: lastSyncedAt
          ? `Synced at ${lastSyncedAt} • ${syncedAccounts.length} accounts`
          : 'Postgres user_accounts & Storage synced.',
        ctaLabel: isSyncing ? 'Syncing...' : 'Sync Now',
        onCtaClick: syncAllUsers,
      }}
    >
      <div className="w-full space-y-6">
        <ImpersonationBanner />
        <QuotaAndBroadcastBanner />
        {/* Control Room Header (non-overview tabs) */}
        {activeTab !== 'overview' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft)',
                    color: 'var(--fernly-accent-text)',
                  }}
                >
                  <Activity className="w-3 h-3" />
                  Live Control Room
                </span>
                {lastSyncedAt && (
                  <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Synced {lastSyncedAt}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {activeTab === 'teachers' && 'Faculty & Approvals'}
                {activeTab === 'users' && 'Users & Role Control'}
                {activeTab === 'lms' && 'LMS & Curriculum Control'}
                {activeTab === 'fees' && 'Online Fee Collection & Auto-Receipts'}
                {activeTab === 'expenses' && 'Expense & Profit Tracker'}
                {activeTab === 'online-classes' && 'Online Classes Master Control'}
                {activeTab === 'recorded-lectures' && 'Recorded Lectures'}
                {activeTab === 'activities' && 'Activities & Center Gallery'}
                {activeTab === 'notifications' && 'Notifications & Announcements'}
                {activeTab === 'audit' && 'Security & Audit Trail'}
              </h1>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
                Centralized oversight of accounts, faculty approvals, curriculum, and Supabase security.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/crm/dashboard"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-semibold transition-colors hover:opacity-90"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>AI CRM Portal</span>
              </Link>
              <button
                type="button"
                onClick={syncAllUsers}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncing...' : 'Refresh'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-white text-xs sm:text-sm font-semibold shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Account</span>
              </button>
            </div>
          </div>
        )}

        {/* SECTION 1: COMMAND OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Crisp Overview Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    <Activity className="w-3 h-3" />
                    Command Center
                  </span>
                  {lastSyncedAt && (
                    <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                      Synced {lastSyncedAt}
                    </span>
                  )}
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight truncate">
                  {brand.name} Overview
                </h1>
                <p className="text-xs sm:text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
                  Track enrolled students, faculty capacity, fee collections, and daily center activity.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link
                  href="/admin/expenses"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-semibold transition-colors hover:opacity-90 whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <TrendingUp className="w-4 h-4 shrink-0" />
                  <span>Expense &amp; Profit</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setCreateForm((prev) => ({ ...prev, role: 'student' }));
                    setShowCreateModal(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-white text-xs sm:text-sm font-semibold shadow-xs hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>+ Add Student</span>
                </button>
              </div>
            </div>

            {/* 4-Column Responsive Bento KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <BentoKpiCard
                icon={<GraduationCap className="w-5 h-5" />}
                value={students.length}
                label="Total Students"
                trend={{
                  text:
                    students.length > 0
                      ? `${feeAndAttendanceMetrics.avgAttendance}% avg attendance`
                      : 'Ready for enrollments',
                  direction:
                    students.length === 0
                      ? 'neutral'
                      : feeAndAttendanceMetrics.avgAttendance >= 75
                      ? 'up'
                      : 'neutral',
                }}
                onViewDetails={() => setActiveTab('users')}
                viewDetailsLabel="View Details"
              />

              <BentoKpiCard
                icon={<BookOpen className="w-5 h-5" />}
                value={activeTeachers.length}
                label="Faculty & Batches"
                accentBadge={pendingTeachers.length > 0 ? `${pendingTeachers.length} Pending` : undefined}
                trend={{
                  text: `${batches.length} active ${batches.length === 1 ? 'batch' : 'batches'}`,
                  direction: activeTeachers.length > 0 ? 'up' : 'neutral',
                }}
                onViewDetails={() => setActiveTab('teachers')}
                viewDetailsLabel="View Details"
              />

              <BentoKpiCard
                icon={<IndianRupee className="w-5 h-5" />}
                value={`₹${feeAndAttendanceMetrics.totalCollectedAmount.toLocaleString('en-IN')}`}
                label="Fees Collected"
                trend={{
                  text: `${feeAndAttendanceMetrics.feesPaidCount} of ${feeAndAttendanceMetrics.totalStudentsCount} paid`,
                  direction: feeAndAttendanceMetrics.totalCollectedAmount > 0 ? 'up' : 'neutral',
                }}
                onViewDetails={
                  brand.features.feeCollection ? () => setActiveTab('fees') : undefined
                }
                viewDetailsLabel="View Details"
              />

              <BentoKpiCard
                icon={<AlertCircle className="w-5 h-5" />}
                value={pendingFeeStudents.length}
                label="Pending Fee Dues"
                trend={{
                  text:
                    pendingFeeStudents.length > 0
                      ? `${feeAndAttendanceMetrics.unpaidFeesCount} unpaid • ${feeAndAttendanceMetrics.partialFeesCount} partial`
                      : 'All dues cleared',
                  direction: pendingFeeStudents.length > 0 ? 'down' : 'up',
                }}
                onViewDetails={() =>
                  setActiveTab(brand.features.feeCollection ? 'fees' : 'users')
                }
                viewDetailsLabel="View Details"
              />
            </div>

            {/* Middle Bento Row (7 / 5) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 min-w-0">
                <BentoBarChartCard
                  title="Fee Collection & Enrollment Trend"
                  subtitle={`${students.length} enrolled • ${feeAndAttendanceMetrics.feesPaidCount} paid`}
                  ranges={feeTrendRanges}
                  defaultRangeId="monthly"
                  emptyMessage="No fee payments recorded yet. Collected receipts will appear here automatically."
                />
              </div>
              <div className="lg:col-span-5 min-w-0">
                <BentoTaskListCard
                  title="Student Fee & Admission Status"
                  actionLabel="View All"
                  onAction={() =>
                    setActiveTab(brand.features.feeCollection ? 'fees' : 'users')
                  }
                  items={recentStudentTaskItems}
                  emptyMessage="No students enrolled yet. Add a student to track status."
                />
              </div>
            </div>

            {/* Bottom Bento Row (8 / 4) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 min-w-0">
                <BentoRadialGaugeCard
                  title="Monthly Fee Collection Breakdown"
                  subtitle="Live fee settlement across enrolled learners"
                  percentage={feeAndAttendanceMetrics.feeCollectionRate}
                  centerLabel="Collection Rate"
                  items={[
                    {
                      label: 'Paid',
                      count: feeAndAttendanceMetrics.feesPaidCount,
                      color: '#10b981',
                    },
                    {
                      label: 'Partial',
                      count: feeAndAttendanceMetrics.partialFeesCount,
                      color: '#f59e0b',
                    },
                    {
                      label: 'Unpaid',
                      count: feeAndAttendanceMetrics.unpaidFeesCount,
                      color: '#f43f5e',
                    },
                    {
                      label: 'Total Students',
                      count: feeAndAttendanceMetrics.totalStudentsCount,
                      color: 'var(--fernly-accent)',
                    },
                  ]}
                />
              </div>
              <div className="lg:col-span-4 min-w-0">
                <BentoCommunityCard
                  title="Quick Center Links"
                  items={[
                    {
                      id: 'expenses-tracker',
                      title: 'Expense & Profit Tracker',
                      subtitle: 'Income, costs & net margin',
                      href: '/admin/expenses',
                      icon: <TrendingUp className="w-4 h-4" />,
                    },
                    {
                      id: 'white-label-portal',
                      title: 'White-Label Portal',
                      subtitle: 'Preview public landing page',
                      href: brand.slug ? `/c/${brand.slug}` : '/',
                      icon: <Building2 className="w-4 h-4" />,
                    },
                    ...(brand.features.recordedLectures
                      ? [
                          {
                            id: 'recorded-lectures-link',
                            title: 'Recorded Lectures',
                            subtitle: 'Manage video library',
                            onClick: () => setActiveTab('recorded-lectures'),
                            icon: <PlayCircle className="w-4 h-4" />,
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            </div>

            {/* Batch Attendance & Fee Breakdown */}
            <div
              className="rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">Batch Attendance &amp; Fee Breakdown</h2>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    Live batch-wise attendance average and fee collection status
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBatchError('');
                      setShowCreateBatchModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Batch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('lms')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <span>Manage Records</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {feeAndAttendanceMetrics.batchMetrics.length === 0 ? (
                <p className="text-xs py-4 text-center" style={{ color: 'var(--fernly-text-muted)' }}>
                  No student batch records loaded yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {feeAndAttendanceMetrics.batchMetrics.map((b) => (
                    <div
                      key={b.batch}
                      className="rounded-2xl border p-4 space-y-2.5"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold truncate">{b.batch}</span>
                        <span
                          className="text-[11px] font-semibold tabular-nums shrink-0"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          {b.count} {b.count === 1 ? 'student' : 'students'}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span style={{ color: 'var(--fernly-text-muted)' }}>Avg Attendance</span>
                          <span className="font-bold tabular-nums">{b.avgAttendance}%</span>
                        </div>
                        <div
                          className="h-1.5 w-full rounded-full overflow-hidden"
                          style={{ backgroundColor: 'var(--fernly-surface)' }}
                        >
                          <div
                            className={`h-full rounded-full ${
                              b.avgAttendance >= 85
                                ? 'bg-emerald-500'
                                : b.avgAttendance >= 70
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, b.avgAttendance))}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] font-semibold tabular-nums">
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {b.paidCount} Paid
                        </span>
                        <span
                          className={
                            b.pendingCount > 0 ? 'text-rose-500' : ''
                          }
                          style={b.pendingCount === 0 ? { color: 'var(--fernly-text-muted)' } : undefined}
                        >
                          {b.pendingCount} Pending
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pending Fee Follow-ups (1-Tap WhatsApp) */}
            {pendingFeeStudents.length > 0 && (
              <div
                className="rounded-3xl border overflow-hidden shadow-2xs"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div
                  className="p-5 border-b flex flex-wrap items-center justify-between gap-2"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <div>
                    <h2 className="text-base font-semibold">Pending Fee Follow-ups (WhatsApp)</h2>
                    <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                      Send 1-tap fee reminders or weekly progress reports directly to parents
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-bold rounded-full tabular-nums">
                      {pendingFeeStudents.length} Pending
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('lms')}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full border text-xs font-semibold hover:opacity-85 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <span>View All</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead
                      className="uppercase tracking-wider font-semibold border-b"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text-muted)',
                      }}
                    >
                      <tr>
                        <th className="py-3 px-5">Student</th>
                        <th className="py-3 px-4">Batch</th>
                        <th className="py-3 px-4">Fee Status</th>
                        <th className="py-3 px-4">Attendance</th>
                        <th className="py-3 px-5 text-right">1-Tap WhatsApp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                      {pendingFeeStudents.slice(0, 8).map((s) => {
                        const phone = resolvePhoneForStudent(s);
                        const pendingAmount = getPendingFeeAmount(s.feeHistory);
                        const act = findStudentActivity(s);
                        const feeUrl = createFeeReminderWhatsAppUrl({
                          phone,
                          studentName: s.name,
                          batch: s.batch,
                          feeStatus: s.feeStatus || 'Unpaid',
                          pendingAmount,
                          academyName: brand.name,
                          academyLocation: brand.location,
                          academyHelpline: brand.helpline,
                        });
                        const reportUrl = createWeeklyProgressWhatsAppUrl({
                          phone,
                          studentName: s.name,
                          batch: s.batch,
                          attendancePct: s.attendance,
                          gamesPlayed: act?.gamesPlayedCount || 0,
                          quizAvgPct: act?.avgQuizScorePct || 0,
                          xp: s.xp,
                          academyName: brand.name,
                          academyLocation: brand.location,
                          academyHelpline: brand.helpline,
                        });
                        const missingPhoneTitle = 'No valid 10-digit Indian mobile number on file';

                        return (
                          <tr key={s.id} className="hover:opacity-95 transition-opacity">
                            <td className="py-3 px-5">
                              <span className="font-bold block">{s.name}</span>
                              {phone ? (
                                <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                                  {phone}
                                </span>
                              ) : (
                                <span className="text-[11px] italic opacity-60">No phone</span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">{s.batch}</td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                  s.feeStatus === 'Partial'
                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {s.feeStatus || 'Unpaid'}
                                {pendingAmount ? ` • ₹${pendingAmount.toLocaleString('en-IN')}` : ''}
                              </span>
                            </td>
                            <td className="py-3 px-4 tabular-nums font-semibold">
                              {Math.min(100, Math.max(0, Math.round(Number(s.attendance) || 0)))}%
                            </td>
                            <td className="py-3 px-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {feeUrl ? (
                                  <a
                                    href={feeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`Send Fee Reminder to ${s.name}'s parent on WhatsApp`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/22 transition-colors"
                                  >
                                    <MessageCircle className="w-3 h-3 shrink-0" />
                                    <span>Fee Reminder</span>
                                  </a>
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    title={missingPhoneTitle}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold opacity-45 cursor-not-allowed"
                                    style={{
                                      borderColor: 'var(--fernly-border)',
                                      color: 'var(--fernly-text-muted)',
                                    }}
                                  >
                                    <MessageCircle className="w-3 h-3 shrink-0" />
                                    <span>Fee Reminder</span>
                                  </button>
                                )}

                                {reportUrl ? (
                                  <a
                                    href={reportUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`Send Weekly Progress Report to ${s.name}'s parent on WhatsApp`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold bg-[#25D366]/12 border-[#25D366]/35 text-emerald-700 dark:text-emerald-300 hover:bg-[#25D366]/22 transition-colors"
                                  >
                                    <MessageCircle className="w-3 h-3 shrink-0" />
                                    <span>Report</span>
                                  </a>
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    title={missingPhoneTitle}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold opacity-45 cursor-not-allowed"
                                    style={{
                                      borderColor: 'var(--fernly-border)',
                                      color: 'var(--fernly-text-muted)',
                                    }}
                                  >
                                    <MessageCircle className="w-3 h-3 shrink-0" />
                                    <span>Report</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Quick Control Launchpad */}
            <div
              className="rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Quick Control Launchpad</h2>
                <span className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                  Jump to any portal or module
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('lms')}
                  className="p-4 rounded-2xl border text-left hover:opacity-90 transition-all cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <SlidersHorizontal className="w-5 h-5 mb-2" style={{ color: 'var(--fernly-accent-text)' }} />
                  <p className="text-sm font-bold">Manage LMS &amp; Marks</p>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Games, PDFs, Fees, Quizzes
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className="p-4 rounded-2xl border text-left hover:opacity-90 transition-all cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <Users className="w-5 h-5 mb-2" style={{ color: 'var(--fernly-accent-text)' }} />
                  <p className="text-sm font-bold">User Roster</p>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Activate, suspend, delete
                  </p>
                </button>
                <Link
                  href="/teacher/dashboard"
                  className="p-4 rounded-2xl border text-left hover:opacity-90 transition-all"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <BookOpen className="w-5 h-5 mb-2" style={{ color: 'var(--fernly-accent-text)' }} />
                  <p className="text-sm font-bold">Teacher Portal</p>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Open faculty view
                  </p>
                </Link>
                <Link
                  href="/student/dashboard"
                  className="p-4 rounded-2xl border text-left hover:opacity-90 transition-all"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <GraduationCap className="w-5 h-5 mb-2" style={{ color: 'var(--fernly-accent-text)' }} />
                  <p className="text-sm font-bold">Student Portal</p>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Preview learner view
                  </p>
                </Link>
                <Link
                  href="/crm/dashboard"
                  className="p-4 rounded-2xl border text-left hover:opacity-90 transition-all"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <Briefcase className="w-5 h-5 mb-2" style={{ color: 'var(--fernly-accent-text)' }} />
                  <p className="text-sm font-bold">AI CRM &amp; Leads</p>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Counselor pipeline &amp; enquiries
                  </p>
                </Link>
              </div>
            </div>

            {/* Pending Teacher Approvals Queue */}
            <div
              className="rounded-3xl border overflow-hidden shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div
                className="p-5 border-b flex items-center justify-between"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-500" />
                  <h2 className="font-bold text-base">Pending Teacher Approval Requests</h2>
                </div>
                <span className="px-3 py-1 bg-amber-500/15 text-amber-500 text-xs font-bold rounded-full">
                  {pendingTeachers.length} Waiting
                </span>
              </div>

              {pendingTeachers.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto" />
                  <p className="text-sm font-bold">All faculty requests have been reviewed!</p>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    New teacher signups using institutional invitation codes appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                  {pendingTeachers.map((teacher) => (
                    <div
                      key={teacher.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm">{teacher.name}</h3>
                          <span className="px-2 py-0.5 bg-amber-500/15 text-amber-500 text-[10px] font-bold rounded-full">
                            Code: {teacher.invitationCodeUsed || 'Verified'}
                          </span>
                        </div>
                        <p className="text-xs mt-1" style={{ color: 'var(--fernly-text-muted)' }}>
                          {teacher.email} &bull; {teacher.mobile || 'No mobile'}
                        </p>
                        <p className="text-[11px] font-semibold mt-1" style={{ color: 'var(--fernly-accent-text)' }}>
                          {teacher.qualification || 'Faculty'} &bull; {teacher.experienceYears || 'N/A'} &bull;{' '}
                          {teacher.specialisation || 'Spoken English'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleApproveTeacher(teacher)}
                          className="px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          style={{ backgroundColor: 'var(--fernly-accent)' }}
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRejectTeacher(teacher)}
                          className="px-4 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {pendingParentLinks.length > 0 && (
              <div
                className="rounded-3xl border overflow-hidden shadow-2xs"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div
                  className="p-5 border-b flex items-center justify-between"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-amber-500" />
                    <h2 className="font-bold text-base">Pending Parent-Child Link Requests</h2>
                  </div>
                  <span className="px-3 py-1 bg-amber-500/15 text-amber-500 text-xs font-bold rounded-full">
                    {pendingParentLinks.length} Waiting
                  </span>
                </div>
                <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                  {pendingParentLinks.map((req) => (
                    <div
                      key={req.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <p className="font-bold text-sm">
                          {req.parentName}{' '}
                          <span className="font-normal" style={{ color: 'var(--fernly-text-muted)' }}>
                            ({req.parentEmail})
                          </span>
                        </p>
                        <p className="text-xs mt-1" style={{ color: 'var(--fernly-accent-text)' }}>
                          Requesting link to: <strong>{req.studentName}</strong> ({req.studentCode})
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleReviewParentLink(req.id, 'approve')}
                          className="px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          style={{ backgroundColor: 'var(--fernly-accent)' }}
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          Approve Link
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewParentLink(req.id, 'reject')}
                          className="px-4 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SECTION 2: FACULTY & APPROVALS */}
        {activeTab === 'teachers' && (
          <div className="space-y-6">
            {/* Teacher Invitation Code Manager */}
            <div
              className="rounded-3xl border overflow-hidden shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div
                className="p-5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-base">Teacher Invitation Codes</h2>
                    <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                      Generate single-use expiring codes or copy your master academy code to share with new teachers.
                    </p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold self-start sm:self-auto" style={{ backgroundColor: 'var(--fernly-accent-soft)', color: 'var(--fernly-accent-text)' }}>
                  {teacherInvites.filter((i) => i.status === 'active').length} Single-Use Active
                </span>
              </div>

              <div className="p-5 space-y-5">
                {envInviteCodes.length > 0 && (
                  <div
                    className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--fernly-text-muted)' }}>
                        Master Reusable Code (from Server Environment)
                      </p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                        Reusable across multiple faculty signups; rotated via Vercel / .env.local.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {envInviteCodes.map((code) => (
                        <div
                          key={code}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono font-bold"
                          style={{
                            backgroundColor: 'var(--fernly-surface)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          <span>{code}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyInviteCode(code)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-sans font-bold cursor-pointer transition-opacity hover:opacity-85"
                            style={{
                              backgroundColor: 'var(--fernly-accent-soft)',
                              color: 'var(--fernly-accent-text)',
                            }}
                          >
                            {copiedInviteCode === code ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={handleCreateTeacherInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--fernly-text-muted)' }}>
                      Custom Single-Use Code (Optional)
                    </label>
                    <input
                      type="text"
                      value={customInviteCode}
                      onChange={(e) => setCustomInviteCode(e.target.value.toUpperCase())}
                      placeholder={`Leave blank to auto-generate (e.g. ${academyCodePrefix}-FACULTY-${new Date().getFullYear()}-7K9P)`}
                      maxLength={40}
                      className="w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono font-bold uppercase focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--fernly-text-muted)' }}>
                      Expires In
                    </label>
                    <select
                      value={inviteExpiryDays}
                      onChange={(e) => setInviteExpiryDays(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <option value={7}>7 Days</option>
                      <option value={14}>14 Days</option>
                      <option value={30}>30 Days</option>
                      <option value={90}>90 Days</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <button
                      type="submit"
                      disabled={creatingInvite}
                      className="w-full px-4 py-2.5 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-opacity hover:opacity-95"
                      style={{ backgroundColor: 'var(--fernly-accent)' }}
                    >
                      <Plus className="w-4 h-4" />
                      <span>{creatingInvite ? 'Generating...' : 'Generate Single-Use Code'}</span>
                    </button>
                  </div>
                </form>

                {inviteError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{inviteError}</span>
                  </div>
                )}

                {teacherInvites.length === 0 ? (
                  <p className="text-xs py-2" style={{ color: 'var(--fernly-text-muted)' }}>
                    No single-use invitation codes generated yet. Click &ldquo;Generate Single-Use Code&rdquo; to create one for a new teacher.
                  </p>
                ) : (
                  <div
                    className="rounded-2xl border divide-y overflow-hidden"
                    style={{ borderColor: 'var(--fernly-border)' }}
                  >
                    {teacherInvites.map((inv) => (
                      <div
                        key={inv.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        style={{ borderColor: 'var(--fernly-border)' }}
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-xs font-bold">{inv.code}</span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                              inv.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : inv.status === 'used'
                                  ? 'bg-slate-500/15 text-slate-400'
                                  : 'bg-rose-500/15 text-rose-500'
                            }`}
                          >
                            {inv.status.toUpperCase()}
                          </span>
                          {inv.expiresAt && (
                            <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                              Expires {new Date(inv.expiresAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {inv.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => handleCopyInviteCode(inv.code)}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-85"
                              style={{
                                backgroundColor: 'var(--fernly-accent-soft)',
                                color: 'var(--fernly-accent-text)',
                              }}
                            >
                              {copiedInviteCode === inv.code ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Copied!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy Code</span>
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteTeacherInvite(inv.id)}
                            disabled={deletingInviteId === inv.id}
                            className="px-2.5 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold rounded-xl inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            title="Revoke / Delete Code"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div
              className="rounded-3xl border overflow-hidden shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="p-5 border-b" style={{ borderColor: 'var(--fernly-border)' }}>
                <h2 className="font-bold text-base">Faculty Verification Queue</h2>
                <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                  Approve or suspend faculty accounts across {brand.name}.
                </p>
              </div>
              <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                {syncedAccounts
                  .filter((a) => a.role === 'teacher')
                  .map((teacher) => (
                    <div
                      key={teacher.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm">{teacher.name}</span>
                          {teacher.teacherCode && (
                            <span
                              className="px-2 py-0.5 text-[10px] font-bold font-mono rounded-full"
                              style={{
                                backgroundColor: 'var(--fernly-accent-soft)',
                                color: 'var(--fernly-accent-text)',
                              }}
                            >
                              {teacher.teacherCode}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                              teacher.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : teacher.status === 'pending_approval'
                                  ? 'bg-amber-500/15 text-amber-500'
                                  : 'bg-rose-500/15 text-rose-500'
                            }`}
                          >
                            {teacher.status.replace('_', ' ').toUpperCase()}
                          </span>
                        </div>
                        <p className="text-xs mt-1" style={{ color: 'var(--fernly-text-muted)' }}>
                          {teacher.email} &bull; {teacher.mobile || 'No mobile'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {teacher.status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => handleApproveTeacher(teacher)}
                            className="px-3.5 py-2 text-white text-xs font-bold rounded-xl cursor-pointer"
                            style={{ backgroundColor: 'var(--fernly-accent)' }}
                          >
                            Activate Faculty
                          </button>
                        )}
                        {teacher.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => handleRejectTeacher(teacher)}
                            className="px-3.5 py-2 bg-rose-500/10 text-rose-500 text-xs font-bold rounded-xl cursor-pointer"
                          >
                            Suspend
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Parent-Child Guardian Verification Queue */}
            <div
              className="rounded-3xl border overflow-hidden shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div
                className="p-5 border-b flex items-center justify-between"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div>
                  <h2 className="font-bold text-base">Parent-Child Guardian Link Requests</h2>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    Approve verified guardian requests before granting parent access to student academic &amp; fee records.
                  </p>
                </div>
                <span className="px-3 py-1 bg-amber-500/15 text-amber-500 text-xs font-bold rounded-full">
                  {pendingParentLinks.length} Pending
                </span>
              </div>
              {pendingParentLinks.length === 0 ? (
                <div className="p-8 text-center text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                  No pending parent-child link requests.
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                  {pendingParentLinks.map((req) => (
                    <div
                      key={req.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <p className="font-bold text-sm">
                          {req.parentName}{' '}
                          <span className="font-normal" style={{ color: 'var(--fernly-text-muted)' }}>
                            ({req.parentEmail})
                          </span>
                        </p>
                        <p className="text-xs mt-1" style={{ color: 'var(--fernly-accent-text)' }}>
                          Student: <strong>{req.studentName}</strong> ({req.studentCode})
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleReviewParentLink(req.id, 'approve')}
                          className="px-3.5 py-2 text-white text-xs font-bold rounded-xl cursor-pointer"
                          style={{ backgroundColor: 'var(--fernly-accent)' }}
                        >
                          Approve Link
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewParentLink(req.id, 'reject')}
                          className="px-3.5 py-2 bg-rose-500/10 text-rose-500 text-xs font-bold rounded-xl cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SECTION 3: USERS & ROLE CONTROL */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div
              className="rounded-3xl border p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="relative w-full sm:w-80">
                <Search
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--fernly-text-muted)' }}
                />
                <input
                  type="text"
                  placeholder="Filter by name, email, code, or mobile..."
                  value={searchUser}
                  onChange={(e) => setSearchUser(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
                {['All', 'student', 'teacher', 'parent', 'admin'].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-colors cursor-pointer"
                    style={
                      roleFilter === r
                        ? {
                            backgroundColor: 'var(--fernly-accent)',
                            color: '#ffffff',
                          }
                        : {
                            backgroundColor: 'var(--fernly-canvas)',
                            color: 'var(--fernly-text-muted)',
                          }
                    }
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="rounded-3xl border overflow-hidden shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead
                    className="uppercase tracking-wider font-semibold border-b"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text-muted)',
                    }}
                  >
                    <tr>
                      <th className="py-3.5 px-5">Name / Identity</th>
                      <th className="py-3.5 px-5">Role</th>
                      <th className="py-3.5 px-5">Details / Batch</th>
                      <th className="py-3.5 px-5">Status</th>
                      <th className="py-3.5 px-5 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:opacity-95 transition-opacity">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center font-bold text-[11px] shrink-0"
                              style={{
                                backgroundColor: 'var(--fernly-accent-soft)',
                                color: 'var(--fernly-accent-text)',
                              }}
                            >
                              {u.avatar ? (
                                <img src={u.avatar} alt={u.name} className="w-full h-full object-cover" />
                              ) : (
                                u.name.slice(0, 2).toUpperCase()
                              )}
                            </div>
                            <div>
                              <span className="font-bold block">{u.name}</span>
                              <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                                {u.email}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-5">
                          <span
                            className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase"
                            style={{
                              backgroundColor: 'var(--fernly-accent-soft)',
                              color: 'var(--fernly-accent-text)',
                            }}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          {u.role === 'student' && `${u.studentCode || 'No Code'} • ${u.batch || 'B1'}`}
                          {u.role === 'teacher' &&
                            `${u.teacherCode ? `${u.teacherCode} • ` : ''}${u.specialisation || 'Trainer'}`}
                          {u.role === 'parent' && `${u.relationship || 'Guardian'}`}
                          {u.role === 'admin' && 'Super Administrator'}
                        </td>
                        <td className="py-3.5 px-5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              u.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : u.status === 'pending_approval'
                                  ? 'bg-amber-500/15 text-amber-500'
                                  : 'bg-rose-500/15 text-rose-500'
                            }`}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          {u.email !== 'admin@fuzion.com' ? (
                            <div className="inline-flex items-center gap-1.5">
                              {u.role === 'student' && (() => {
                                const std = findStudentForAccount(u);
                                const phone = std?.phone || u.mobile;
                                const act = findStudentActivity(std, u);
                                const feeUrl = createFeeReminderWhatsAppUrl({
                                  phone,
                                  studentName: std?.name || u.name,
                                  batch: std?.batch || u.batch,
                                  feeStatus: std?.feeStatus || 'Unpaid',
                                  pendingAmount: getPendingFeeAmount(std?.feeHistory),
                                  academyName: brand.name,
                                  academyLocation: brand.location,
                                  academyHelpline: brand.helpline,
                                });
                                const reportUrl = createWeeklyProgressWhatsAppUrl({
                                  phone,
                                  studentName: std?.name || u.name,
                                  batch: std?.batch || u.batch,
                                  attendancePct: std?.attendance ?? u.attendanceRate ?? 0,
                                  gamesPlayed: act?.gamesPlayedCount || 0,
                                  quizAvgPct: act?.avgQuizScorePct || 0,
                                  xp: std?.xp ?? u.xp ?? 0,
                                  level: u.level,
                                  academyName: brand.name,
                                  academyLocation: brand.location,
                                  academyHelpline: brand.helpline,
                                });
                                const missingPhoneTitle = 'No valid 10-digit Indian mobile number on file';
                                const currentDuration: CourseDurationMonths =
                                  std?.courseDurationMonths ?? u.courseDurationMonths ?? 3;
                                const isCertReleased = Boolean(
                                  std?.certificateReleased ?? u.certificateReleased
                                );
                                const isCertBusy = certUpdatingKey === (u.id || u.email);

                                return (
                                  <>
                                    <select
                                      aria-label={`Course duration for ${u.name}`}
                                      disabled={isCertBusy}
                                      value={currentDuration}
                                      onChange={(e) =>
                                        handleUpdateStudentCertificate(u, {
                                          courseDurationMonths: Number(
                                            e.target.value
                                          ) as CourseDurationMonths,
                                        })
                                      }
                                      className="px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                      style={{
                                        backgroundColor: 'var(--fernly-surface)',
                                        borderColor: 'var(--fernly-border)',
                                      }}
                                      title="Course Duration Milestone"
                                    >
                                      <option value={3}>3M</option>
                                      <option value={6}>6M</option>
                                      <option value={12}>12M</option>
                                    </select>
                                    <button
                                      type="button"
                                      disabled={isCertBusy}
                                      onClick={() =>
                                        handleUpdateStudentCertificate(u, {
                                          certificateReleased: !isCertReleased,
                                        })
                                      }
                                      title={
                                        isCertReleased
                                          ? 'Certificate Released — click to Revoke/Lock'
                                          : 'Certificate Locked — click to Release'
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                        isCertReleased
                                          ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                                          : 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                                      }`}
                                    >
                                      {isCertReleased ? (
                                        <>
                                          <Unlock className="w-3 h-3 shrink-0" />
                                          <span>Lock Cert</span>
                                        </>
                                      ) : (
                                        <>
                                          <Lock className="w-3 h-3 shrink-0" />
                                          <span>Release Cert</span>
                                        </>
                                      )}
                                    </button>
                                    {feeUrl ? (
                                      <a
                                        href={feeUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={`Send Fee Reminder to ${u.name}'s parent on WhatsApp`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/22 transition-colors"
                                      >
                                        <MessageCircle className="w-3 h-3 shrink-0" />
                                        <span>Fee</span>
                                      </a>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled
                                        title={missingPhoneTitle}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold opacity-45 cursor-not-allowed"
                                        style={{
                                          borderColor: 'var(--fernly-border)',
                                          color: 'var(--fernly-text-muted)',
                                        }}
                                      >
                                        <MessageCircle className="w-3 h-3 shrink-0" />
                                        <span>Fee</span>
                                      </button>
                                    )}
                                    {reportUrl ? (
                                      <a
                                        href={reportUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={`Send Weekly Progress Report to ${u.name}'s parent on WhatsApp`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold bg-[#25D366]/12 border-[#25D366]/35 text-emerald-700 dark:text-emerald-300 hover:bg-[#25D366]/22 transition-colors"
                                      >
                                        <MessageCircle className="w-3 h-3 shrink-0" />
                                        <span>Report</span>
                                      </a>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled
                                        title={missingPhoneTitle}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold opacity-45 cursor-not-allowed"
                                        style={{
                                          borderColor: 'var(--fernly-border)',
                                          color: 'var(--fernly-text-muted)',
                                        }}
                                      >
                                        <MessageCircle className="w-3 h-3 shrink-0" />
                                        <span>Report</span>
                                      </button>
                                    )}
                                  </>
                                );
                              })()}
                              <button
                                type="button"
                                onClick={() => handleToggleUserStatus(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer"
                                style={{ borderColor: 'var(--fernly-border)' }}
                                title={u.status === 'active' ? 'Suspend Account' : 'Activate Account'}
                              >
                                <Ban className="w-3 h-3" />
                                <span>{u.status === 'active' ? 'Suspend' : 'Activate'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUserAccount(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[11px] font-bold cursor-pointer"
                                title="Delete Account"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                              Root Protected
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Parent-Child Guardian Verification Queue */}
            <div
              className="rounded-3xl border overflow-hidden shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div
                className="p-5 border-b flex items-center justify-between"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div>
                  <h2 className="font-bold text-base">Parent-Child Guardian Link Requests</h2>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    Approve verified guardian requests before granting parent access to student academic &amp; fee records.
                  </p>
                </div>
                <span className="px-3 py-1 bg-amber-500/15 text-amber-500 text-xs font-bold rounded-full">
                  {pendingParentLinks.length} Pending
                </span>
              </div>
              {pendingParentLinks.length === 0 ? (
                <div className="p-8 text-center text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                  No pending parent-child link requests.
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                  {pendingParentLinks.map((req) => (
                    <div
                      key={req.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <p className="font-bold text-sm">
                          {req.parentName}{' '}
                          <span className="font-normal" style={{ color: 'var(--fernly-text-muted)' }}>
                            ({req.parentEmail})
                          </span>
                        </p>
                        <p className="text-xs mt-1" style={{ color: 'var(--fernly-accent-text)' }}>
                          Student: <strong>{req.studentName}</strong> ({req.studentCode})
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleReviewParentLink(req.id, 'approve')}
                          className="px-3.5 py-2 text-white text-xs font-bold rounded-xl cursor-pointer"
                          style={{ backgroundColor: 'var(--fernly-accent)' }}
                        >
                          Approve Link
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewParentLink(req.id, 'reject')}
                          className="px-3.5 py-2 bg-rose-500/10 text-rose-500 text-xs font-bold rounded-xl cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SECTION 4: LMS & CURRICULUM CONTROL */}
        {activeTab === 'lms' && (
          <div className="space-y-4">
            <FacultyPortalTab />
          </div>
        )}

        {/* SECTION 4B: ONLINE CLASSES MASTER VIEW */}
        {FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && activeTab === 'online-classes' && (
          <OnlineClassesModule
            mode="admin"
            batches={batches}
            students={students}
            teachers={activeTeachers.map((t) => ({ id: t.id, name: t.name, email: t.email }))}
          />
        )}

        {/* SECTION: RECORDED LECTURES LIBRARY */}
        {brand.features.recordedLectures && activeTab === 'recorded-lectures' && (
          <StaffRecordedLecturesTab batches={batches} />
        )}

        {/* SECTION: ACTIVITIES & CENTER GALLERY */}
        {brand.features.activityPlanner && activeTab === 'activities' && (
          <ActivitiesAndGalleryTab role="admin" />
        )}

        {/* SECTION: ONLINE FEE COLLECTION & AUTO-RECEIPTS */}
        {activeTab === 'fees' && brand.features.feeCollection && (
          <AdminFeesTab
            students={students}
            batches={batches}
            onDataChanged={syncAllUsers}
          />
        )}

        {/* SECTION: EXPENSE & PROFIT TRACKER */}
        {activeTab === 'expenses' && (
          <AdminExpensesTab academyName={brand.name} />
        )}

        {/* SECTION 5: NOTIFICATIONS & ANNOUNCEMENTS CONTROL */}
        {activeTab === 'notifications' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Publish New Announcement (5 cols) */}
            <form
              onSubmit={handlePublishNotif}
              className="lg:col-span-5 rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5" style={{ color: 'var(--fernly-accent-text)' }} />
                <h2 className="font-bold text-base">Publish New Batch Update</h2>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold block mb-1">Announcement Title</label>
                  <input
                    type="text"
                    required
                    value={newNotif.title}
                    onChange={(e) => setNewNotif((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. New Spoken English Evening Batch (B1-B2)"
                    className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-semibold block mb-1">Mode</label>
                    <select
                      value={newNotif.mode}
                      onChange={(e) =>
                        setNewNotif((p) => ({
                          ...p,
                          mode: e.target.value as 'online' | 'offline' | 'hybrid',
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <option value="online">Online Batch</option>
                      <option value="offline">Offline Batch</option>
                      <option value="hybrid">Online + Offline</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Schedule / Timing</label>
                    <input
                      type="text"
                      value={newNotif.timing}
                      onChange={(e) => setNewNotif((p) => ({ ...p, timing: e.target.value }))}
                      placeholder="Mon-Fri • 7:00 PM IST"
                      className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold block mb-1">Message Details</label>
                  <textarea
                    required
                    rows={3}
                    value={newNotif.message}
                    onChange={(e) => setNewNotif((p) => ({ ...p, message: e.target.value }))}
                    placeholder="Batch start date, center info, or key highlights..."
                    className="w-full px-3 py-2 rounded-xl border focus:outline-none resize-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl text-white font-bold text-xs cursor-pointer hover:opacity-95 transition-opacity"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  Publish to All Portals
                </button>
              </div>
            </form>

            {/* Right: Live Announcements Roster with Edit & Delete (7 cols) */}
            <div
              className="lg:col-span-7 rounded-3xl border overflow-hidden shadow-2xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div
                className="p-5 border-b flex items-center justify-between"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="flex items-center gap-2">
                  <Bell className="w-5 h-5" style={{ color: 'var(--fernly-accent-text)' }} />
                  <h2 className="font-bold text-base">Live Batch &amp; Academy Updates</h2>
                </div>
                <span className="text-xs font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                  {notifLoading ? 'Loading...' : `${notifList.length} Active`}
                </span>
              </div>

              {notifList.length === 0 ? (
                <div className="p-10 text-center text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                  No announcements published yet. Use the form to add one.
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                  {notifList.map((n) => {
                    const isEditing = editingNotifId === n.id;
                    return (
                      <div key={n.id} className="p-5 space-y-2.5">
                        {isEditing ? (
                          <div className="space-y-2.5 text-xs">
                            <input
                              type="text"
                              value={editNotifDraft.title}
                              onChange={(e) =>
                                setEditNotifDraft((p) => ({ ...p, title: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-xl border focus:outline-none font-semibold"
                              style={{
                                backgroundColor: 'var(--fernly-canvas)',
                                borderColor: 'var(--fernly-border)',
                              }}
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <select
                                value={editNotifDraft.mode}
                                onChange={(e) =>
                                  setEditNotifDraft((p) => ({
                                    ...p,
                                    mode: e.target.value as 'online' | 'offline' | 'hybrid',
                                  }))
                                }
                                className="px-3 py-2 rounded-xl border focus:outline-none"
                                style={{
                                  backgroundColor: 'var(--fernly-canvas)',
                                  borderColor: 'var(--fernly-border)',
                                }}
                              >
                                <option value="online">Online Batch</option>
                                <option value="offline">Offline Batch</option>
                                <option value="hybrid">Online + Offline</option>
                              </select>
                              <input
                                type="text"
                                value={editNotifDraft.timing}
                                onChange={(e) =>
                                  setEditNotifDraft((p) => ({ ...p, timing: e.target.value }))
                                }
                                placeholder="Timing"
                                className="px-3 py-2 rounded-xl border focus:outline-none"
                                style={{
                                  backgroundColor: 'var(--fernly-canvas)',
                                  borderColor: 'var(--fernly-border)',
                                }}
                              />
                            </div>
                            <textarea
                              rows={2}
                              value={editNotifDraft.message}
                              onChange={(e) =>
                                setEditNotifDraft((p) => ({ ...p, message: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-xl border focus:outline-none resize-none"
                              style={{
                                backgroundColor: 'var(--fernly-canvas)',
                                borderColor: 'var(--fernly-border)',
                              }}
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSaveNotifEdit(n.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-white font-bold cursor-pointer"
                                style={{ backgroundColor: 'var(--fernly-accent)' }}
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Save</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingNotifId(null)}
                                className="px-3 py-1.5 rounded-xl border font-semibold cursor-pointer"
                                style={{ borderColor: 'var(--fernly-border)' }}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase"
                                  style={{
                                    backgroundColor: 'var(--fernly-accent-soft)',
                                    color: 'var(--fernly-accent-text)',
                                  }}
                                >
                                  {n.mode === 'online'
                                    ? 'Online Batch'
                                    : n.mode === 'offline'
                                      ? 'Offline Batch'
                                      : 'Online + Offline'}
                                </span>
                                <span
                                  className="text-[11px]"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  {n.createdAt}
                                </span>
                              </div>
                              <h3 className="font-bold text-sm">{n.title}</h3>
                              <p
                                className="text-xs leading-relaxed"
                                style={{ color: 'var(--fernly-text-muted)' }}
                              >
                                {n.message}
                              </p>
                              {n.timing && (
                                <p
                                  className="inline-flex items-center gap-1 text-[11px] font-medium pt-0.5"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  <Clock className="w-3 h-3" />
                                  <span>{n.timing}</span>
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNotifId(n.id);
                                  setEditNotifDraft({
                                    title: n.title,
                                    mode: n.mode,
                                    timing: n.timing || '',
                                    message: n.message,
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer"
                                style={{ borderColor: 'var(--fernly-border)' }}
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteNotif(n.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[11px] font-bold cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sidebar Promo Card Builder */}
            <div
              className="lg:col-span-12 rounded-3xl border p-5 sm:p-6 shadow-2xs space-y-5"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-bold text-base">Sidebar Promo Card Builder</h2>
                    <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                      Display a custom dark callout card at the bottom of your student sidebar across {brand.name}.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={promoDraft.enabled}
                  onClick={() => setPromoDraft((p) => ({ ...p, enabled: !p.enabled }))}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer"
                  style={{
                    borderColor: promoDraft.enabled ? 'var(--fernly-accent)' : 'var(--fernly-border)',
                    backgroundColor: promoDraft.enabled ? 'var(--fernly-accent-soft)' : 'transparent',
                    color: promoDraft.enabled ? 'var(--fernly-accent-text)' : 'var(--fernly-text-muted)',
                  }}
                >
                  <span>{promoDraft.enabled ? 'Enabled on Sidebar' : 'Hidden'}</span>
                  <span
                    className="w-8 h-4 rounded-full p-0.5 transition-colors inline-flex items-center"
                    style={{
                      backgroundColor: promoDraft.enabled ? 'var(--fernly-accent)' : 'var(--fernly-border)',
                    }}
                  >
                    <span
                      className={`w-3 h-3 rounded-full bg-white shadow transition-transform ${
                        promoDraft.enabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <form onSubmit={handleSavePromoCard} className="lg:col-span-8 space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold block mb-1">Badge Title</label>
                      <input
                        type="text"
                        maxLength={60}
                        value={promoDraft.badge}
                        onChange={(e) => setPromoDraft((p) => ({ ...p, badge: e.target.value }))}
                        placeholder="e.g. Live Hybrid Batches"
                        className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      />
                    </div>
                    <div>
                      <label className="font-semibold block mb-1">Button Label</label>
                      <input
                        type="text"
                        maxLength={40}
                        value={promoDraft.ctaLabel}
                        onChange={(e) => setPromoDraft((p) => ({ ...p, ctaLabel: e.target.value }))}
                        placeholder="e.g. Book Free Demo"
                        className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Short Description</label>
                    <textarea
                      rows={2}
                      maxLength={180}
                      value={promoDraft.description}
                      onChange={(e) => setPromoDraft((p) => ({ ...p, description: e.target.value }))}
                      placeholder="e.g. New spoken English & IELTS batch starting Monday."
                      className="w-full px-3 py-2 rounded-xl border focus:outline-none resize-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Button Link / WhatsApp / Phone URL</label>
                    <input
                      type="text"
                      maxLength={500}
                      value={promoDraft.ctaUrl}
                      onChange={(e) => setPromoDraft((p) => ({ ...p, ctaUrl: e.target.value }))}
                      placeholder="https://wa.me/91XXXXXXXXXX or tel:+91XXXXXXXXXX"
                      className="w-full px-3 py-2 rounded-xl border focus:outline-none font-mono text-[11px]"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    />
                  </div>
                  {promoStatus && (
                    <p
                      className={`text-xs font-semibold ${
                        promoStatus.type === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                      }`}
                    >
                      {promoStatus.text}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={promoSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white font-bold cursor-pointer hover:opacity-95 disabled:opacity-60"
                      style={{ backgroundColor: 'var(--fernly-accent)' }}
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{promoSaving ? 'Saving...' : 'Save Promo Card'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={promoSaving}
                      onClick={handleClearPromoCard}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Card</span>
                    </button>
                  </div>
                </form>

                {/* Live Dark-Card Preview */}
                <div className="lg:col-span-4 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--fernly-text-muted)' }}>
                    Live Sidebar Preview
                  </p>
                  <div className="relative overflow-hidden rounded-2xl bg-[#111614] text-white p-4 border border-white/10 shadow-sm">
                    <div
                      className="absolute inset-0 opacity-30 pointer-events-none"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(-45deg, rgba(255,255,255,0.08), rgba(255,255,255,0.08) 6px, transparent 6px, transparent 12px)',
                      }}
                    />
                    <div
                      className="absolute -right-6 -top-6 w-20 h-20 rounded-full opacity-35 blur-xl pointer-events-none"
                      style={{ backgroundColor: 'var(--fernly-accent)' }}
                    />
                    <div className="relative z-10 space-y-2.5">
                      <div
                        className="inline-flex items-center gap-1.5 text-[11px] font-extrabold"
                        style={{ color: 'var(--fernly-accent-text)' }}
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-white">
                          {promoDraft.badge.trim() || 'Live Hybrid Batches'}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-300 leading-snug">
                        {promoDraft.description.trim() ||
                          'Promote upcoming batches, workshops, or free demo classes directly inside your student sidebar.'}
                      </p>
                      <div
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold text-white"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        <span>{promoDraft.ctaLabel.trim() || 'Book Free Demo'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                  {!promoDraft.enabled && (
                    <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                      Toggle &ldquo;Enabled on Sidebar&rdquo; above and click Save to display this card to students.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {pendingParentLinks.length > 0 && (
              <div
                className="rounded-3xl border overflow-hidden shadow-2xs"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div
                  className="p-5 border-b flex items-center justify-between"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-amber-500" />
                    <h2 className="font-bold text-base">Pending Parent-Child Link Requests</h2>
                  </div>
                  <span className="px-3 py-1 bg-amber-500/15 text-amber-500 text-xs font-bold rounded-full">
                    {pendingParentLinks.length} Waiting
                  </span>
                </div>
                <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                  {pendingParentLinks.map((req) => (
                    <div
                      key={req.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <p className="font-bold text-sm">
                          {req.parentName}{' '}
                          <span className="font-normal" style={{ color: 'var(--fernly-text-muted)' }}>
                            ({req.parentEmail})
                          </span>
                        </p>
                        <p className="text-xs mt-1" style={{ color: 'var(--fernly-accent-text)' }}>
                          Requesting link to: <strong>{req.studentName}</strong> ({req.studentCode})
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleReviewParentLink(req.id, 'approve')}
                          className="px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          style={{ backgroundColor: 'var(--fernly-accent)' }}
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          Approve Link
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewParentLink(req.id, 'reject')}
                          className="px-4 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SECTION 5: SECURITY & AUDIT LOGS */}
        {activeTab === 'audit' && (
          <div
            className="rounded-3xl border overflow-hidden shadow-2xs"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div
              className="p-5 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5" style={{ color: 'var(--fernly-accent-text)' }} />
                <h2 className="font-bold text-base">Live Security &amp; Authentication Audit Trail</h2>
              </div>
              <span className="text-xs font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                {filteredAuditLogs.length} Events Logged
              </span>
            </div>

            {filteredAuditLogs.length === 0 ? (
              <div className="p-10 text-center text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                No audit events captured in this browser session yet.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                {filteredAuditLogs.map((log) => (
                  <div key={log.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                          log.action.includes('FAILED') || log.action.includes('REJECTED')
                            ? 'bg-rose-500/15 text-rose-500'
                            : 'bg-emerald-500/15 text-emerald-500'
                        }`}
                      >
                        {log.action}
                      </span>
                      <div>
                        <span className="font-bold">{log.email}</span>{' '}
                        <span style={{ color: 'var(--fernly-text-muted)' }}>({log.role})</span>
                        <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          {log.details}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono shrink-0" style={{ color: 'var(--fernly-text-muted)' }}>
                      {log.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* CREATE ACCOUNT MODAL */}
      {showCreateModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateModal(false);
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className="w-full max-w-md rounded-3xl border p-6 space-y-4 shadow-2xl"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Create New Account</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="p-3 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-semibold">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={createForm.email}
                  onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold block mb-1">Role</label>
                  <select
                    value={createForm.role}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        role: e.target.value as 'student' | 'teacher' | 'parent' | 'admin',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <option value="student">Student</option>
                    <option value="teacher">Teacher</option>
                    <option value="parent">Parent</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Mobile</label>
                  <input
                    type="text"
                    value={createForm.mobile}
                    onChange={(e) => setCreateForm((p) => ({ ...p, mobile: e.target.value }))}
                    placeholder="98XXXXXXXX"
                    className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </div>
              </div>
              {createForm.role === 'student' && (
                <div>
                  <label className="font-semibold block mb-1">Assign Batch</label>
                  <select
                    value={createForm.batch}
                    onChange={(e) => setCreateForm((p) => ({ ...p, batch: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    {batches.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="font-semibold block mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={createForm.password}
                  onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={creating}
                className="w-full py-2.5 rounded-xl text-white font-bold text-xs cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                {creating ? 'Creating in Supabase...' : 'Create Account'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create New Batch Modal */}
      {showCreateBatchModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateBatchModal(false);
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className="w-full max-w-md rounded-3xl border p-6 space-y-4 shadow-xl"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5" style={{ color: 'var(--fernly-accent-text)' }} />
                <h3 className="text-lg font-bold">Create New Batch</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateBatchModal(false)}
                className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Close create batch modal"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            {batchError && (
              <p className="text-xs font-semibold text-rose-500 bg-rose-500/10 px-3 py-2 rounded-xl">
                {batchError}
              </p>
            )}
            <form onSubmit={handleCreateBatch} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Batch Name *</label>
                <input
                  type="text"
                  required
                  value={newBatchForm.name}
                  onChange={(e) => setNewBatchForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. C1-Morning or Spoken-Weekend"
                  className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold block mb-1">Class Mode</label>
                  <select
                    value={newBatchForm.mode}
                    onChange={(e) =>
                      setNewBatchForm((p) => ({
                        ...p,
                        mode: e.target.value as 'hybrid' | 'online' | 'offline',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <option value="hybrid">Hybrid</option>
                    <option value="online">Online</option>
                    <option value="offline">Offline</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Level</label>
                  <input
                    type="text"
                    value={newBatchForm.level}
                    onChange={(e) => setNewBatchForm((p) => ({ ...p, level: e.target.value }))}
                    placeholder="e.g. B1 Intermediate"
                    className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Timing / Schedule</label>
                <input
                  type="text"
                  value={newBatchForm.timing}
                  onChange={(e) => setNewBatchForm((p) => ({ ...p, timing: e.target.value }))}
                  placeholder="e.g. Mon–Fri • 5:00 PM"
                  className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={creatingBatch}
                className="w-full py-2.5 rounded-xl text-white font-bold text-xs cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                {creatingBatch ? 'Creating Batch...' : 'Create Batch'}
              </button>
            </form>
          </div>
        </div>
      )}
    </FernlyShell>
  );
}
