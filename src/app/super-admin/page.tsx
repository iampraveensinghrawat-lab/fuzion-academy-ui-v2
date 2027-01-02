'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  Check,
  Copy,
  CreditCard,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Gamepad2,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import FernlyShell, { FernlyCustomNavItem } from '@/components/FernlyShell';
import PlansBillingPanel from '@/components/super-admin/PlansBillingPanel';
import SuperAdminLeadsTab from '@/components/super-admin/SuperAdminLeadsTab';
import CenterInspectorDrawer from '@/components/super-admin/CenterInspectorDrawer';
import AuditLogsPanel from '@/components/super-admin/AuditLogsPanel';
import SuperAdminAlertBell, {
  SA_NOTIF_PREFS_EVENT,
  SA_NOTIF_PREFS_STORAGE_KEY,
} from '@/components/super-admin/SuperAdminAlertBell';
import { useAuthStore, type UserAccount } from '@/lib/authStore';
import type {
  AcademyAccent,
  AcademyCategory,
  AcademyCurrency,
  AcademyPlan,
  AcademyRecord,
  AcademyStatus,
} from '@/lib/academiesStore';
import type {
  PlanFeatureDefaults,
  SubscriptionPlanRecord,
} from '@/lib/saasPlatformStore';
import type { SaasLeadRecord, SaasLeadsSummary } from '@/lib/saasLeadsUtils';

type SuperAdminFilter = 'all' | 'leads' | 'active' | 'games' | 'paused' | 'plans' | 'audit';

interface ProvisionedOwnerInfo {
  academyName: string;
  slug: string;
  created: boolean;
  alreadyExists: boolean;
  email: string;
  name: string;
  loginUrl: string;
  temporaryPassword?: string;
}

interface SummaryMetrics {
  totalCenters: number;
  activeCenters: number;
  pausedCenters: number;
  totalStudentCapacity: number;
  gamesEnabledCenters: number;
  monthlyRevenueInr?: number;
  payingCenters?: number;
}

const PLAN_MONTHLY_INR: Record<AcademyPlan, number> = {
  starter: 1499,
  pro: 2999,
  whitelabel: 5999,
  flagship: 0,
};

interface AcademyFormState {
  id?: string;
  name: string;
  academyCategory: AcademyCategory;
  slug: string;
  tagline: string;
  founderName: string;
  ownerEmail: string;
  logoUrl: string;
  accentColor: AcademyAccent;
  primaryHex: string;
  secondaryHex: string;
  textHex: string;
  canEditBranding: boolean;
  location: string;
  helpline: string;
  whatsappNumber: string;
  upiId: string;
  upiPayee: string;
  googleBusinessUrl: string;
  googleReviewUrl: string;
  customDomain: string;
  currency: AcademyCurrency;
  timezone: string;
  plan: AcademyPlan;
  status: AcademyStatus;
  studentLimit: number;
  teacherLimit: number;
  gamesLibraryEnabled: boolean;
  whatsappAlertsEnabled: boolean;
  features: PlanFeatureDefaults;
}

const DEFAULT_FEATURE_FLAGS: PlanFeatureDefaults = {
  portal_access_enabled: true,
  ai_speaking_coach_enabled: true,
  games_library_enabled: true,
  parent_portal_enabled: true,
  online_classes_enabled: true,
  admissions_test_enabled: true,
  whatsapp_alerts_enabled: true,
  ai_crm_enabled: true,
  fee_collection_enabled: true,
  recorded_lectures_enabled: true,
  shared_pdf_library_enabled: true,
  pdf_uploader_enabled: true,
  html_game_uploader_enabled: false,
  activity_planner_enabled: true,
};

const MASTER_FEATURE_ITEMS: Array<{
  key: keyof PlanFeatureDefaults;
  title: string;
  desc: string;
}> = [
  {
    key: 'portal_access_enabled',
    title: 'Center Portal Access',
    desc: 'Master kill-switch for this coaching center portal.',
  },
  {
    key: 'games_library_enabled',
    title: '200+ Shared ESL Games',
    desc: 'Unlock the global interactive HTML5 games library.',
  },
  {
    key: 'html_game_uploader_enabled',
    title: 'HTML Game Uploader',
    desc: 'Allow teachers & admins to upload custom HTML5 games strictly for this center.',
  },
  {
    key: 'ai_speaking_coach_enabled',
    title: 'AI Speaking Coach',
    desc: 'Show the AI Speaking Lab in student & teacher workspaces.',
  },
  {
    key: 'parent_portal_enabled',
    title: 'Parent Portal',
    desc: 'Allow parents to view read-only attendance, marks & fee receipts.',
  },
  {
    key: 'online_classes_enabled',
    title: 'Online Classes / Meet & Zoom',
    desc: 'Enable live online classes scheduling and joining.',
  },
  {
    key: 'admissions_test_enabled',
    title: 'Admissions Level Test',
    desc: 'Display the free English CEFR level test CTA on the portal.',
  },
  {
    key: 'whatsapp_alerts_enabled',
    title: '1-Tap WhatsApp Alerts',
    desc: 'Allow faculty to send absent, progress & fee reminders.',
  },
  {
    key: 'ai_crm_enabled',
    title: 'AI CRM & Lead Capture',
    desc: 'Enable lead management & WhatsApp CRM workflows.',
  },
  {
    key: 'fee_collection_enabled',
    title: 'Online Fee Collection & Auto-Receipts',
    desc: 'Enable center UPI/QR fee collection, UTR verification & downloadable PDF receipts.',
  },
  {
    key: 'recorded_lectures_enabled',
    title: 'Recorded Video Lectures Library',
    desc: 'Enable YouTube Unlisted & Google Drive class recordings for absent student catch-up.',
  },
  {
    key: 'shared_pdf_library_enabled',
    title: 'Shared 120+ English PDFs',
    desc: 'Include the 120+ preloaded English study PDFs. Turn OFF for Maths/Science/non-English centers so teachers upload only their own branded PDFs.',
  },
  {
    key: 'pdf_uploader_enabled',
    title: 'PDF Uploader',
    desc: 'Allow teachers & admins to upload, watermark, batch-scope, and assign their own branded PDFs.',
  },
  {
    key: 'activity_planner_enabled',
    title: 'Activity Planner & Gallery',
    desc: 'Enable date-wise event calendar, student registration, photo-gated closure & center photo gallery.',
  },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const DEFAULT_FORM: AcademyFormState = {
  name: '',
  academyCategory: 'english',
  slug: '',
  tagline: 'Learn English. Speak Confidently. Grow Professionally.',
  founderName: '',
  ownerEmail: '',
  logoUrl: '',
  accentColor: 'ocean',
  primaryHex: '#1D4ED8',
  secondaryHex: '#082F1E',
  textHex: '#141816',
  canEditBranding: false,
  location: '',
  helpline: '',
  whatsappNumber: '',
  upiId: '',
  upiPayee: '',
  googleBusinessUrl: '',
  googleReviewUrl: '',
  customDomain: '',
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  plan: 'pro',
  status: 'active',
  studentLimit: 200,
  teacherLimit: 10,
  gamesLibraryEnabled: true,
  whatsappAlertsEnabled: true,
  features: { ...DEFAULT_FEATURE_FLAGS },
};

const ACCENT_OPTIONS: Array<{ value: AcademyAccent; label: string; hex: string }> = [
  { value: 'forest', label: 'Forest Green', hex: '#0F5132' },
  { value: 'ocean', label: 'Royal Blue', hex: '#1D4ED8' },
  { value: 'teal', label: 'Deep Teal', hex: '#0F766E' },
  { value: 'ember', label: 'Warm Ember', hex: '#9A3412' },
];

const PLAN_LABELS: Record<AcademyPlan, string> = {
  flagship: 'Flagship',
  starter: 'Starter',
  pro: 'Pro Plan',
  whitelabel: 'White-Label',
};

function slugifyInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export default function SuperAdminPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<SuperAdminFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [academies, setAcademies] = useState<AcademyRecord[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>([]);
  const [usageByAcademy, setUsageByAcademy] = useState<
    Record<string, { students: number; teachers: number }>
  >({});
  const [deleteTarget, setDeleteTarget] = useState<AcademyRecord | null>(null);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState('');
  const [deletingAcademy, setDeletingAcademy] = useState(false);
  const [inspectAcademyId, setInspectAcademyId] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryMetrics>({
    totalCenters: 0,
    activeCenters: 0,
    pausedCenters: 0,
    totalStudentCapacity: 0,
    gamesEnabledCenters: 0,
    monthlyRevenueInr: 0,
    payingCenters: 0,
  });
  const [storageMode, setStorageMode] = useState<'postgres' | 'private-storage'>('postgres');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<AcademyFormState>(DEFAULT_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [loadingFeatures, setLoadingFeatures] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [provisionedOwner, setProvisionedOwner] = useState<ProvisionedOwnerInfo | null>(null);
  const [showTempPassword, setShowTempPassword] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [dueFollowUpCount, setDueFollowUpCount] = useState(0);
  const [convertingLeadId, setConvertingLeadId] = useState<string | null>(null);
  const [leadsRefreshKey, setLeadsRefreshKey] = useState(0);

  const handleCopyText = (text: string, field: string) => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedField(field);
        window.setTimeout(() => setCopiedField(null), 1800);
      })
      .catch(() => {});
  };

  useEffect(() => {
    let active = true;
    fetch(`/api/super-admin/auth?t=${Date.now()}`, {
      credentials: 'include',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          router.replace('/super-admin/login');
          return;
        }
        const data = await res.json();
        setOwnerEmail(typeof data?.email === 'string' ? data.email : null);
        setAuthChecked(true);
      })
      .catch(() => {
        if (active) router.replace('/super-admin/login');
      });
    return () => {
      active = false;
    };
  }, [router]);

  const handleSignOut = async () => {
    await fetch('/api/super-admin/auth', {
      method: 'DELETE',
      credentials: 'include',
    }).catch(() => {});
    router.replace('/super-admin/login');
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  const fetchAcademies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [acadRes, plansRes] = await Promise.all([
        fetch(`/api/super-admin/academies?t=${Date.now()}`, {
          credentials: 'include',
          cache: 'no-store',
        }),
        fetch(`/api/super-admin/plans?t=${Date.now()}`, {
          credentials: 'include',
          cache: 'no-store',
        }),
      ]);
      const data = await acadRes.json();
      if (!acadRes.ok) {
        setError(data?.error || 'Could not load coaching centers.');
        return;
      }
      setAcademies(Array.isArray(data.academies) ? data.academies : []);
      if (data.summary) setSummary(data.summary);
      if (data.storageMode) setStorageMode(data.storageMode);
      if (data.usageByAcademy && typeof data.usageByAcademy === 'object') {
        setUsageByAcademy(data.usageByAcademy);
      }
      if (plansRes.ok) {
        const plansData = await plansRes.json().catch(() => null);
        if (Array.isArray(plansData?.plans)) setPlans(plansData.plans);
      }
    } catch {
      setError('Network error while loading coaching centers.');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshLeadsCount = useCallback(async () => {
    try {
      const res = await fetch(`/api/super-admin/leads?t=${Date.now()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data?.summary) {
        const overdue = Number(data.summary.overdueCount) || 0;
        const dueToday = Number(data.summary.dueTodayCount) || 0;
        setDueFollowUpCount(overdue + dueToday);
      }
    } catch {
      // Non-blocking badge hydration
    }
  }, []);

  const handleLeadsSummaryChange = useCallback((nextSummary: SaasLeadsSummary) => {
    setDueFollowUpCount((Number(nextSummary.overdueCount) || 0) + (Number(nextSummary.dueTodayCount) || 0));
  }, []);

  useEffect(() => {
    if (authChecked) {
      fetchAcademies();
      refreshLeadsCount();
    }
  }, [authChecked, fetchAcademies, refreshLeadsCount]);

  const openCreateDrawer = useCallback(() => {
    setConvertingLeadId(null);
    setForm(DEFAULT_FORM);
    setSlugTouched(false);
    setFormError(null);
    setLoadingFeatures(false);
    setDrawerOpen(true);
  }, []);

  const handleConvertLeadToCenter = useCallback(
    (lead: SaasLeadRecord) => {
      const validPlans: AcademyPlan[] = ['starter', 'pro', 'whitelabel', 'flagship'];
      const candidate = (lead.targetPlan || '').trim().toLowerCase() as AcademyPlan;
      const resolvedPlan: AcademyPlan = validPlans.includes(candidate) ? candidate : 'pro';
      const matched = plans.find((p) => p.code === resolvedPlan);
      setConvertingLeadId(lead.id);
      setForm({
        ...DEFAULT_FORM,
        name: lead.coachingName,
        slug: slugifyInput(lead.coachingName),
        founderName: lead.ownerName,
        ownerEmail: lead.email || '',
        helpline: lead.phone,
        whatsappNumber: lead.phone,
        location: lead.city || '',
        plan: resolvedPlan,
        ...(matched
          ? {
              studentLimit: matched.maxStudents,
              teacherLimit: matched.maxTeachers,
              features: { ...DEFAULT_FEATURE_FLAGS, ...matched.defaultFeatures },
              gamesLibraryEnabled: matched.defaultFeatures.games_library_enabled !== false,
              whatsappAlertsEnabled: matched.defaultFeatures.whatsapp_alerts_enabled !== false,
            }
          : {}),
      });
      setSlugTouched(false);
      setFormError(null);
      setLoadingFeatures(false);
      setDrawerOpen(true);
    },
    [plans]
  );

  const openEditDrawer = (academy: AcademyRecord) => {
    setConvertingLeadId(null);
    const initialFlags: PlanFeatureDefaults = {
      ...DEFAULT_FEATURE_FLAGS,
      games_library_enabled: academy.gamesLibraryEnabled,
      whatsapp_alerts_enabled: academy.whatsappAlertsEnabled,
    };
    setForm({
      id: academy.id,
      name: academy.name,
      academyCategory: academy.academyCategory === 'general' ? 'general' : 'english',
      slug: academy.slug,
      tagline: academy.tagline,
      founderName: academy.founderName,
      ownerEmail: academy.ownerEmail,
      logoUrl: academy.logoUrl || '',
      accentColor: academy.accentColor,
      primaryHex: academy.primaryHex || '#0F5132',
      secondaryHex: academy.secondaryHex || '#082F1E',
      textHex: academy.textHex || '#141816',
      canEditBranding: Boolean(academy.canEditBranding),
      location: academy.location,
      helpline: academy.helpline,
      whatsappNumber: academy.whatsappNumber,
      upiId: academy.upiId || '',
      upiPayee: academy.upiPayee || '',
      googleBusinessUrl: academy.googleBusinessUrl || '',
      googleReviewUrl: academy.googleReviewUrl || '',
      customDomain: academy.customDomain || '',
      currency: academy.currency,
      timezone: academy.timezone,
      plan: academy.plan,
      status: academy.status,
      studentLimit: academy.studentLimit,
      teacherLimit: academy.teacherLimit ?? 10,
      gamesLibraryEnabled: academy.gamesLibraryEnabled,
      whatsappAlertsEnabled: academy.whatsappAlertsEnabled,
      features: initialFlags,
    });
    setSlugTouched(true);
    setFormError(null);
    setDrawerOpen(true);
    setLoadingFeatures(true);
    fetch(`/api/super-admin/academies/${encodeURIComponent(academy.id)}/features?t=${Date.now()}`, {
      credentials: 'include',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (data?.features && typeof data.features === 'object') {
          setForm((prev) =>
            prev.id === academy.id
              ? {
                  ...prev,
                  features: { ...DEFAULT_FEATURE_FLAGS, ...data.features },
                  gamesLibraryEnabled: data.features.games_library_enabled !== false,
                  whatsappAlertsEnabled: data.features.whatsapp_alerts_enabled !== false,
                }
              : prev
          );
        }
      })
      .catch(() => {})
      .finally(() => setLoadingFeatures(false));
  };

  const handleUploadCenterLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setFormError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (form.id) fd.append('academyId', form.id);
      const res = await fetch('/api/branding/logo', {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        setFormError(data?.error || 'Could not upload logo image.');
        return;
      }
      setForm((prev) => ({ ...prev, logoUrl: data.url }));
    } catch {
      setFormError('Network error while uploading logo.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleToggle = async (
    academy: AcademyRecord,
    patch: Partial<Pick<AcademyRecord, 'gamesLibraryEnabled' | 'status'>>
  ) => {
    setSavingId(academy.id);
    try {
      const res = await fetch('/api/super-admin/academies', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id: academy.id, ...patch }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Update failed.');
        return;
      }
      await fetchAcademies();
      showToast(`Updated ${academy.name}`);
    } catch {
      setError('Failed to save change.');
    } finally {
      setSavingId(null);
    }
  };

  const handleResetOwnerPassword = async (academy: AcademyRecord) => {
    setSavingId(academy.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/super-admin/academies/${encodeURIComponent(academy.id)}/reset-owner`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({}),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ownerAccount) {
        setError(data?.error || 'Could not reset owner credentials.');
        return;
      }
      setShowTempPassword(false);
      setProvisionedOwner({
        academyName: academy.name,
        slug: academy.slug,
        created: Boolean(data.ownerAccount.created),
        alreadyExists: false,
        email: data.ownerAccount.email,
        name: data.ownerAccount.name,
        loginUrl: data.ownerAccount.loginUrl,
        temporaryPassword: data.ownerAccount.temporaryPassword,
      });
      showToast(`Reset Owner Admin password for ${academy.name}`);
    } catch {
      setError('Network error resetting owner password.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteAcademy = async (permanent: boolean) => {
    if (!deleteTarget) return;
    setDeletingAcademy(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ id: deleteTarget.id });
      if (permanent) {
        qs.set('permanent', 'true');
        qs.set('confirmSlug', deleteConfirmSlug.trim());
      }
      const res = await fetch(`/api/super-admin/academies?${qs.toString()}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not delete coaching center.');
        return;
      }
      const removedName = deleteTarget.name;
      setDeleteTarget(null);
      setDeleteConfirmSlug('');
      await fetchAcademies();
      showToast(
        permanent
          ? `Permanently deleted ${removedName}`
          : `Archived ${removedName} (soft deleted)`
      );
    } catch {
      setError('Network error deleting coaching center.');
    } finally {
      setDeletingAcademy(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.name.trim() || !form.ownerEmail.trim()) {
      setFormError('Academy Name and Owner Admin Email are required.');
      return;
    }

    const trimmedGoogleBusinessUrl = form.googleBusinessUrl.trim();
    if (trimmedGoogleBusinessUrl && !/^https:\/\/.+/i.test(trimmedGoogleBusinessUrl)) {
      setFormError('Google Business / Maps Profile URL must start with https://');
      return;
    }
    const trimmedGoogleReviewUrl = form.googleReviewUrl.trim();
    if (trimmedGoogleReviewUrl && !/^https:\/\/.+/i.test(trimmedGoogleReviewUrl)) {
      setFormError('Google Review Link must start with https://');
      return;
    }

    setSubmitting(true);
    try {
      const isEditing = Boolean(form.id);
      const res = await fetch('/api/super-admin/academies', {
        method: isEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...form,
          academyCategory: form.academyCategory,
          slug: slugifyInput(form.slug || form.name),
          logoUrl: form.logoUrl.trim() || null,
          primaryHex: HEX_COLOR_RE.test(form.primaryHex) ? form.primaryHex.toUpperCase() : undefined,
          secondaryHex: HEX_COLOR_RE.test(form.secondaryHex) ? form.secondaryHex.toUpperCase() : undefined,
          textHex: HEX_COLOR_RE.test(form.textHex) ? form.textHex.toUpperCase() : undefined,
          studentLimit: Number(form.studentLimit) || 200,
          teacherLimit: Number(form.teacherLimit) || 10,
          customDomain: form.customDomain.trim() || null,
          upiId: form.upiId.trim() || null,
          upiPayee: form.upiPayee.trim() || null,
          googleBusinessUrl: trimmedGoogleBusinessUrl || null,
          googleReviewUrl: trimmedGoogleReviewUrl || null,
          gamesLibraryEnabled:
            form.academyCategory === 'general' ? false : form.features.games_library_enabled,
          whatsappAlertsEnabled: form.features.whatsapp_alerts_enabled,
          features:
            form.academyCategory === 'general'
              ? {
                  ...form.features,
                  shared_pdf_library_enabled: false,
                  games_library_enabled: false,
                }
              : form.features,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error || 'Could not save coaching center.');
        return;
      }
      setDrawerOpen(false);
      if (!isEditing && convertingLeadId && data.academy?.id) {
        try {
          await fetch('/api/super-admin/leads', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              id: convertingLeadId,
              stage: 'won',
              convertedAcademyId: data.academy.id,
            }),
          });
        } catch {
          // Non-blocking lead conversion linkage
        }
        setConvertingLeadId(null);
        refreshLeadsCount();
        setLeadsRefreshKey((k) => k + 1);
      }
      await fetchAcademies();
      if (!isEditing && data.ownerAccount && data.academy) {
        setShowTempPassword(false);
        setProvisionedOwner({
          academyName: data.academy.name,
          slug: data.academy.slug,
          created: Boolean(data.ownerAccount.created),
          alreadyExists: Boolean(data.ownerAccount.alreadyExists),
          email: data.ownerAccount.email,
          name: data.ownerAccount.name,
          loginUrl: data.ownerAccount.loginUrl,
          temporaryPassword: data.ownerAccount.temporaryPassword,
        });
      }
      showToast(
        isEditing
          ? `Saved changes for ${data.academy?.name || form.name}`
          : `Launched ${data.academy?.name || form.name} at /c/${data.academy?.slug}`
      );
    } catch {
      setFormError('Network error while saving coaching center.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImpersonate = useCallback(
    async (academyId: string) => {
      setError(null);
      try {
        const res = await fetch(
          `/api/super-admin/academies/${encodeURIComponent(academyId)}/impersonate`,
          {
            method: 'POST',
            credentials: 'include',
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.user) {
          setError(data?.error || 'Could not start impersonation session.');
          return;
        }
        useAuthStore.setState({ currentUser: data.user as UserAccount });
        try {
          if (data.academySlug) {
            window.sessionStorage.setItem('fa_active_academy_slug', String(data.academySlug));
          }
        } catch {
          // Ignore storage errors
        }
        setInspectAcademyId(null);
        router.push(data.redirectUrl || '/admin/dashboard');
      } catch {
        setError('Network error while starting impersonation session.');
      }
    },
    [router]
  );

  const navItems: FernlyCustomNavItem[] = useMemo(
    () => [
      { id: 'all', label: 'All Centers', icon: LayoutDashboard, pill: summary.totalCenters },
      {
        id: 'leads',
        label: 'Leads & CRM',
        icon: Briefcase,
        ...(dueFollowUpCount > 0 ? { pill: dueFollowUpCount } : {}),
      },
      { id: 'active', label: 'Active Centers', icon: Building2, pill: summary.activeCenters },
      { id: 'games', label: '200+ Games', icon: Gamepad2, pill: summary.gamesEnabledCenters },
      { id: 'paused', label: 'Paused', icon: PauseCircle, pill: summary.pausedCenters },
      { id: 'plans', label: 'Plans & Billing', icon: CreditCard },
      { id: 'audit', label: 'Audit Logs', icon: ShieldAlert },
      { id: 'onboard', label: 'Onboard Center', icon: Plus, pill: 'New' },
    ],
    [summary, dueFollowUpCount]
  );

  const handleNavSelect = (id: string) => {
    if (id === 'onboard') {
      openCreateDrawer();
      return;
    }
    setActiveSection(id as SuperAdminFilter);
  };

  const filteredAcademies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return academies.filter((academy) => {
      if (activeSection === 'active' && academy.status !== 'active') return false;
      if (activeSection === 'games' && !academy.gamesLibraryEnabled) return false;
      if (activeSection === 'paused' && academy.status !== 'paused') return false;
      if (!q) return true;
      return (
        academy.name.toLowerCase().includes(q) ||
        academy.slug.toLowerCase().includes(q) ||
        academy.ownerEmail.toLowerCase().includes(q) ||
        academy.plan.toLowerCase().includes(q) ||
        (academy.location || '').toLowerCase().includes(q)
      );
    });
  }, [academies, activeSection, searchQuery]);

  if (!authChecked) {
    return (
      <main
        className="min-h-screen flex items-center justify-center p-6"
        style={{ backgroundColor: 'var(--fernly-canvas)', color: 'var(--fernly-text)' }}
      >
        <div
          className="rounded-3xl border px-7 py-6 text-center shadow-sm space-y-2"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <Loader2
            className="w-5 h-5 animate-spin mx-auto mb-1"
            style={{ color: 'var(--fernly-accent-text)' }}
          />
          <p className="text-sm font-bold">Verifying Platform Owner Session...</p>
          <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
            Redirecting to private owner login if not signed in.
          </p>
        </div>
      </main>
    );
  }

  return (
    <>
      <FernlyShell
        customNavItems={navItems}
        activeCustomNavId={activeSection}
        onCustomNavSelect={handleNavSelect}
        brandSubtitle="Online Learning ERP & LMS"
        brandOverride={{
          name: 'Shine Your Skill',
          logoUrl: '/brand/shine-your-skill/svg/symbol/sys-symbol-color.svg',
          darkLogoUrl: '/brand/shine-your-skill/svg/symbol/sys-symbol-color-dark.svg',
          noLogoFilter: true,
        }}
        menuLabel="SaaS Control"
        searchPlaceholder="Search coaching centers, slugs, emails, plans..."
        onSearchChange={(q) => setSearchQuery(q)}
        hideQuizzesItem
        customNotificationBell={
          <SuperAdminAlertBell
            academies={academies}
            storageMode={storageMode}
            onOpenPlansBilling={() => setActiveSection('plans')}
            onInspectAcademy={(id) => setInspectAcademyId(id)}
            onOpenAuditLogs={() => setActiveSection('audit')}
          />
        }
        notificationStorageKey={SA_NOTIF_PREFS_STORAGE_KEY}
        notificationUpdateEvent={SA_NOTIF_PREFS_EVENT}
        customNotificationPrefs={[
          {
            key: 'renewalAlerts',
            title: 'Subscription Renewal & Expiry Alerts',
            desc: 'Notify when any coaching center is paused, on trial, or within 7 days of expiry.',
          },
          {
            key: 'quotaWarnings',
            title: 'Plan Quota & Setup Warnings',
            desc: 'Alert when a center is missing owner credentials or UPI fee collection details.',
          },
          {
            key: 'onboardingPayments',
            title: 'New Center & UPI Payment Alerts',
            desc: 'Show recent center launches and subscription renewal confirmations.',
          },
          {
            key: 'securityAudit',
            title: 'Security & Platform Health Alerts',
            desc: 'Monitor Supabase Postgres RLS status, password resets, and impersonation audits.',
          },
        ]}
        customProfilePanel={
          <div
            className="rounded-2xl border p-6 space-y-5"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div
                  className="w-14 h-14 rounded-2xl border p-2 flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <img
                    src="/brand/shine-your-skill/svg/symbol/sys-symbol-color.svg"
                    alt="Shine Your Skill"
                    className="w-full h-full object-contain dark:hidden"
                  />
                  <img
                    src="/brand/shine-your-skill/svg/symbol/sys-symbol-color-dark.svg"
                    alt="Shine Your Skill"
                    className="w-full h-full object-contain hidden dark:block"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold truncate">
                      {ownerEmail || 'Platform Owner'}
                    </h2>
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider"
                      style={{
                        backgroundColor: 'var(--fernly-accent-soft)',
                        color: 'var(--fernly-accent-text)',
                      }}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      SUPER ADMIN
                    </span>
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                    Isolated SaaS Owner session • Separate from all academy admin, teacher &amp; student logins
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleNavSelect('plans')}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  Plans &amp; Billing
                </button>
                <button
                  type="button"
                  onClick={() => handleNavSelect('audit')}
                  className="px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  Audit Logs
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {[
                {
                  label: 'Active Centers',
                  value: `${summary.activeCenters} / ${summary.totalCenters}`,
                },
                {
                  label: 'Monthly Revenue',
                  value: `₹${(typeof summary.monthlyRevenueInr === 'number'
                    ? summary.monthlyRevenueInr
                    : academies.reduce(
                        (sum, a) => sum + (a.status === 'active' ? PLAN_MONTHLY_INR[a.plan] || 0 : 0),
                        0
                      )
                  ).toLocaleString('en-IN')}`,
                },
                {
                  label: 'Storage & RLS',
                  value: storageMode === 'postgres' ? 'Postgres + RLS' : 'Private Storage',
                },
                {
                  label: 'Platform Domain',
                  value: 'shineyourskill.com',
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    {stat.label}
                  </p>
                  <p className="text-sm font-extrabold mt-0.5 truncate">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>
        }
        customUserBadge={{
          name: ownerEmail || 'Platform Owner',
          roleLabel: 'SUPER ADMIN',
          onLogout: handleSignOut,
        }}
        promoCard={{
          badge: storageMode === 'postgres' ? 'Supabase Postgres' : 'Private Storage',
          description:
            storageMode === 'postgres'
              ? 'RLS Active • Real-time multi-tenant isolation across all coaching centers.'
              : 'Private Storage fallback active. Run SQL migration to enable Postgres.',
          ctaLabel: 'Onboard New Center',
          onCtaClick: openCreateDrawer,
        }}
      >
        <div className="w-full space-y-5 pb-10">
          {/* Header Row matching Teacher Dashboard */}
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h1
                className="text-2xl sm:text-3xl font-extrabold tracking-tight"
                style={{ color: 'var(--fernly-text)' }}
              >
                Multi-Center Control Panel
              </h1>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
                Onboard white-label coaching centers, toggle the 200+ Games library, and pause expired subscriptions.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={openCreateDrawer}
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                <Plus className="w-4 h-4" />
                <span>Create Coaching Center</span>
              </button>
              <button
                type="button"
                onClick={fetchAcademies}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-bold hover:opacity-85 transition-opacity cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </header>

          {toastMsg && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200 px-4 py-2.5 text-xs font-bold flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{toastMsg}</span>
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200 px-4 py-3 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* One-time Owner Admin Credentials Card */}
          {provisionedOwner && (
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50/90 dark:border-emerald-800/60 dark:bg-emerald-950/35 p-4 sm:p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  >
                    <KeyRound className="w-4 h-4" />
                  </span>
                  <div>
                    <h2
                      className="text-sm font-extrabold"
                      style={{ color: 'var(--fernly-text)' }}
                    >
                      Owner Admin Account Ready — {provisionedOwner.academyName}
                    </h2>
                    <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                      {provisionedOwner.alreadyExists
                        ? 'An admin account with this email already exists — existing password was preserved.'
                        : 'Share these one-time credentials securely with the center owner. The temporary password is not stored in plaintext.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setProvisionedOwner(null)}
                  aria-label="Dismiss owner credentials card"
                  className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div
                  className="rounded-xl border p-3 flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div className="min-w-0">
                    <p
                      className="text-[10px] font-bold uppercase tracking-wide"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      Owner Email
                    </p>
                    <p
                      className="font-mono font-bold truncate"
                      style={{ color: 'var(--fernly-text)' }}
                    >
                      {provisionedOwner.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(provisionedOwner.email, 'email')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    {copiedField === 'email' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedField === 'email' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {provisionedOwner.temporaryPassword && (
                  <div
                    className="rounded-xl border p-3 flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="min-w-0">
                      <p
                        className="text-[10px] font-bold uppercase tracking-wide"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        Temporary Password (Shown Once)
                      </p>
                      <p
                        className="font-mono font-bold truncate"
                        style={{ color: 'var(--fernly-text)' }}
                      >
                        {showTempPassword
                          ? provisionedOwner.temporaryPassword
                          : '••••-••••-••••-••••'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowTempPassword((v) => !v)}
                        aria-label={showTempPassword ? 'Hide password' : 'Show password'}
                        className="p-1.5 rounded-lg border cursor-pointer"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                      >
                        {showTempPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(provisionedOwner.temporaryPassword || '', 'password')
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                      >
                        {copiedField === 'password' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedField === 'password' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const origin =
                      typeof window !== 'undefined' ? window.location.origin : '';
                    const lines = [
                      `Welcome to ${provisionedOwner.academyName}!`,
                      `Portal URL: ${origin}/c/${provisionedOwner.slug}`,
                      origin.includes('shineyourskill.com')
                        ? `Subdomain URL: https://${provisionedOwner.slug.replace(/-academy$/, '')}.shineyourskill.com`
                        : '',
                      `Owner Admin Login: ${origin}${provisionedOwner.loginUrl}`,
                      `Email: ${provisionedOwner.email}`,
                    ];
                    if (provisionedOwner.temporaryPassword) {
                      lines.push(`Temporary Password: ${provisionedOwner.temporaryPassword}`);
                      lines.push('Please change your password after first login.');
                    }
                    handleCopyText(lines.filter(Boolean).join('\n'), 'onboarding');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-white text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  {copiedField === 'onboarding' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedField === 'onboarding'
                      ? 'Copied Onboarding Details!'
                      : 'Copy Onboarding Details'}
                  </span>
                </button>
                <Link
                  href={provisionedOwner.loginUrl}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-accent-text)',
                  }}
                >
                  <span>Open Owner Login</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href={`/c/${provisionedOwner.slug}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <span>Open /c/{provisionedOwner.slug}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </section>
          )}

          {activeSection === 'leads' ? (
            <SuperAdminLeadsTab
              key={leadsRefreshKey}
              onConvertToCenter={handleConvertLeadToCenter}
              onSummaryChange={handleLeadsSummaryChange}
            />
          ) : activeSection === 'plans' ? (
            <PlansBillingPanel
              academies={academies}
              plans={plans}
              onRefreshAll={fetchAcademies}
              onToast={showToast}
            />
          ) : activeSection === 'audit' ? (
            <AuditLogsPanel />
          ) : (
          <>
          {/* 4 Bento KPI Cards matching Teacher Dashboard reference */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
            {/* Hero KPI Card (Dark Botanical Gradient) */}
            <button
              type="button"
              onClick={() => setActiveSection('active')}
              className="rounded-3xl p-5 sm:p-6 text-left text-white flex flex-col justify-between gap-4 relative overflow-hidden shadow-sm transition-transform hover:-translate-y-0.5 cursor-pointer"
              style={{
                background:
                  'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #082F1E) 100%)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                  Active Centers
                </span>
                <span className="w-8 h-8 rounded-full bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-4 h-4 text-white" />
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-3xl sm:text-4xl font-extrabold tabular-nums">
                    {summary.activeCenters}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold text-white/95">
                    of {summary.totalCenters} total
                  </span>
                </div>
                <p className="text-xs text-white/80">
                  Live white-label portals serving students
                </p>
              </div>
            </button>

            {/* KPI Card 2: Total Student Capacity */}
            <button
              type="button"
              onClick={() => setActiveSection('all')}
              className="liquid-glass-surface rounded-3xl border p-5 sm:p-6 text-left flex flex-col justify-between gap-4 shadow-2xs transition-transform hover:-translate-y-0.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  Total Student Capacity
                </span>
                <span
                  className="w-8 h-8 rounded-full border flex items-center justify-center shrink-0"
                  style={{
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text-muted)',
                  }}
                >
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span
                    className="text-3xl sm:text-4xl font-extrabold tabular-nums"
                    style={{ color: 'var(--fernly-text)' }}
                  >
                    {summary.totalStudentCapacity.toLocaleString('en-IN')}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    <Users className="w-3 h-3" />
                    Seats
                  </span>
                </div>
                <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                  Combined capacity across onboarded centers
                </p>
              </div>
            </button>

            {/* KPI Card 3: Monthly Revenue (MRR) */}
            {(() => {
              const computedPaid = academies.filter(
                (a) => a.status === 'active' && (PLAN_MONTHLY_INR[a.plan] ?? 0) > 0
              );
              const payingCenters =
                typeof summary.payingCenters === 'number'
                  ? summary.payingCenters
                  : computedPaid.length;
              const monthlyRevenueInr =
                typeof summary.monthlyRevenueInr === 'number'
                  ? summary.monthlyRevenueInr
                  : computedPaid.reduce(
                      (sum, a) => sum + (PLAN_MONTHLY_INR[a.plan] ?? 0),
                      0
                    );

              return (
                <button
                  type="button"
                  onClick={() => setActiveSection('active')}
                  className="liquid-glass-surface rounded-3xl border p-5 sm:p-6 text-left flex flex-col justify-between gap-4 shadow-2xs transition-transform hover:-translate-y-0.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      Monthly Revenue
                    </span>
                    <span
                      className="w-8 h-8 rounded-full border flex items-center justify-center shrink-0"
                      style={{
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text-muted)',
                      }}
                    >
                      <ArrowUpRight className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span
                        className="text-3xl sm:text-4xl font-extrabold tabular-nums"
                        style={{ color: 'var(--fernly-text)' }}
                      >
                        ₹{monthlyRevenueInr.toLocaleString('en-IN')}
                      </span>
                      <span
                        className="inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft)',
                          color: 'var(--fernly-accent-text)',
                        }}
                      >
                        <IndianRupee className="w-3 h-3" />
                        {payingCenters > 0 ? `${payingCenters} paid` : 'MRR'}
                      </span>
                    </div>
                    <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                      Est. MRR from active paid plans
                    </p>
                  </div>
                </button>
              );
            })()}

            {/* KPI Card 4: Paused Centers */}
            <button
              type="button"
              onClick={() => setActiveSection('paused')}
              className="liquid-glass-surface rounded-3xl border p-5 sm:p-6 text-left flex flex-col justify-between gap-4 shadow-2xs transition-transform hover:-translate-y-0.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  Paused Centers
                </span>
                <span
                  className="w-8 h-8 rounded-full border flex items-center justify-center shrink-0"
                  style={{
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text-muted)',
                  }}
                >
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span
                    className="text-3xl sm:text-4xl font-extrabold tabular-nums"
                    style={{
                      color: summary.pausedCenters > 0 ? '#D97706' : 'var(--fernly-text)',
                    }}
                  >
                    {summary.pausedCenters}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      summary.pausedCenters > 0
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                        : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                    }`}
                  >
                    {summary.pausedCenters === 0 ? 'All Healthy' : 'Paused'}
                  </span>
                </div>
                <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                  Centers temporarily paused for billing or review
                </p>
              </div>
            </button>
          </section>

          {/* Filterable Coaching Centers Table Card */}
          <section
            className="liquid-glass-surface rounded-3xl border overflow-hidden shadow-2xs"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div
              className="px-5 py-4 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <h2
                  className="text-sm sm:text-base font-extrabold"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  Onboarded Coaching Centers
                </h2>
                <span
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft)',
                    color: 'var(--fernly-accent-text)',
                  }}
                >
                  {filteredAcademies.length}
                </span>
                <span
                  className="hidden sm:inline-flex items-center gap-1 text-[11px]"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  <Database className="w-3 h-3" />
                  {storageMode === 'postgres'
                    ? 'Supabase Postgres (RLS Active)'
                    : 'Private Storage Fallback'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'active', label: 'Active' },
                    { id: 'games', label: 'Games ON' },
                    { id: 'paused', label: 'Paused' },
                  ] as Array<{ id: SuperAdminFilter; label: string }>
                ).map((pill) => {
                  const isActive = activeSection === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setActiveSection(pill.id)}
                      className="px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer"
                      style={{
                        backgroundColor: isActive
                          ? 'var(--fernly-accent)'
                          : 'var(--fernly-canvas)',
                        borderColor: isActive
                          ? 'var(--fernly-accent)'
                          : 'var(--fernly-border)',
                        color: isActive ? '#FFFFFF' : 'var(--fernly-text-muted)',
                      }}
                    >
                      {pill.label}
                    </button>
                  );
                })}
                <span
                  className="hidden xl:inline text-[11px] ml-1"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  Portal URL: <code className="font-mono font-bold">/c/[slug]</code>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr
                    className="border-b text-[10px] font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text-muted)',
                    }}
                  >
                    <th className="py-3 px-4">Coaching Center</th>
                    <th className="py-3 px-4">Portal URL</th>
                    <th className="py-3 px-4">Plan &amp; Currency</th>
                    <th className="py-3 px-4">Limit</th>
                    <th className="py-3 px-4">200+ Games</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody
                  className="divide-y"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  {loading ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 text-center"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        <Loader2
                          className="w-5 h-5 animate-spin mx-auto mb-2"
                          style={{ color: 'var(--fernly-accent-text)' }}
                        />
                        Loading coaching centers...
                      </td>
                    </tr>
                  ) : filteredAcademies.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 text-center"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {academies.length === 0
                          ? 'No coaching centers yet. Click “Create Coaching Center” to launch your first tenant.'
                          : 'No coaching centers match the current filter or search query.'}
                      </td>
                    </tr>
                  ) : (
                    filteredAcademies.map((academy) => {
                      const busy = savingId === academy.id;
                      const isPaused = academy.status === 'paused';
                      return (
                        <tr
                          key={academy.id}
                          className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                          style={{ borderColor: 'var(--fernly-border)' }}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3 min-w-[200px]">
                              <span
                                className="w-9 h-9 rounded-full text-white text-xs font-extrabold flex items-center justify-center shrink-0"
                                style={{ backgroundColor: academy.primaryHex }}
                              >
                                {academy.name.slice(0, 2).toUpperCase()}
                              </span>
                              <div className="min-w-0">
                                <p
                                  className="font-bold truncate"
                                  style={{ color: 'var(--fernly-text)' }}
                                >
                                  {academy.name}
                                </p>
                                <p
                                  className="text-[11px] truncate"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  {academy.ownerEmail}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <Link
                              href={`/c/${academy.slug}`}
                              target="_blank"
                              className="inline-flex items-center gap-1 font-mono font-bold hover:underline"
                              style={{ color: 'var(--fernly-accent-text)' }}
                            >
                              <span>/c/{academy.slug}</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                            {academy.customDomain && (
                              <p
                                className="text-[10px]"
                                style={{ color: 'var(--fernly-text-muted)' }}
                              >
                                {academy.customDomain}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full font-bold text-[10px]"
                              style={{
                                backgroundColor: 'var(--fernly-canvas)',
                                color: 'var(--fernly-text)',
                              }}
                            >
                              {PLAN_LABELS[academy.plan]}
                            </span>
                            <span
                              className="ml-1.5 text-[10px] font-semibold"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              {academy.currency}
                            </span>
                          </td>
                          <td
                            className="py-3.5 px-4 whitespace-nowrap tabular-nums text-[11px]"
                            style={{ color: 'var(--fernly-text)' }}
                          >
                            {(() => {
                              const usage = usageByAcademy[academy.id] || { students: 0, teachers: 0 };
                              const tLimit = academy.teacherLimit ?? 10;
                              const sPct = (usage.students / Math.max(1, academy.studentLimit)) * 100;
                              const tPct = (usage.teachers / Math.max(1, tLimit)) * 100;
                              const sColor =
                                sPct >= 100
                                  ? 'text-rose-600 font-bold'
                                  : sPct >= 80
                                  ? 'text-amber-600 font-bold'
                                  : 'font-semibold';
                              const tColor =
                                tPct >= 100
                                  ? 'text-rose-600 font-bold'
                                  : tPct >= 80
                                  ? 'text-amber-600 font-bold'
                                  : '';
                              return (
                                <div className="space-y-0.5">
                                  <div className={`inline-flex items-center gap-1 ${sColor}`}>
                                    <Users
                                      className="w-3 h-3"
                                      style={{ color: 'var(--fernly-text-muted)' }}
                                    />
                                    <span>
                                      {usage.students}/{academy.studentLimit} stu
                                    </span>
                                  </div>
                                  <div
                                    className={`text-[10px] ${tColor}`}
                                    style={!tColor ? { color: 'var(--fernly-text-muted)' } : undefined}
                                  >
                                    {usage.teachers}/{tLimit} teachers
                                  </div>
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleToggle(academy, {
                                  gamesLibraryEnabled: !academy.gamesLibraryEnabled,
                                })
                              }
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                                academy.gamesLibraryEnabled
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                                  : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/5 dark:text-slate-300 dark:border-white/10'
                              }`}
                            >
                              <Gamepad2 className="w-3.5 h-3.5" />
                              <span>{academy.gamesLibraryEnabled ? 'ON' : 'OFF'}</span>
                            </button>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                                academy.status === 'active'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : academy.status === 'trial'
                                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                              }`}
                            >
                              {academy.status.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectAcademyId(academy.id)}
                                title="Inspect center (read-only)"
                                aria-label={`Inspect ${academy.name}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border hover:opacity-85 cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--fernly-surface)',
                                  borderColor: 'var(--fernly-border)',
                                  color: 'var(--fernly-accent-text)',
                                }}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span className="hidden xl:inline">Inspect</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleToggle(academy, {
                                    status: isPaused ? 'active' : 'paused',
                                  })
                                }
                                title={isPaused ? 'Activate center' : 'Pause center'}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                                  isPaused
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                                    : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300'
                                }`}
                              >
                                {isPaused ? (
                                  <>
                                    <PlayCircle className="w-3.5 h-3.5" />
                                    <span>Activate</span>
                                  </>
                                ) : (
                                  <>
                                    <PauseCircle className="w-3.5 h-3.5" />
                                    <span>Pause</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleResetOwnerPassword(academy)}
                                title="Reset Owner Admin password"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border hover:opacity-85 cursor-pointer disabled:opacity-50"
                                style={{
                                  backgroundColor: 'var(--fernly-surface)',
                                  borderColor: 'var(--fernly-border)',
                                  color: 'var(--fernly-text)',
                                }}
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span className="hidden xl:inline">Reset Key</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditDrawer(academy)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border hover:opacity-85 cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--fernly-surface)',
                                  borderColor: 'var(--fernly-border)',
                                  color: 'var(--fernly-text)',
                                }}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              {academy.slug !== 'fuzion-academy' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteTarget(academy);
                                    setDeleteConfirmSlug('');
                                  }}
                                  title="Archive or delete center"
                                  aria-label={`Delete ${academy.name}`}
                                  className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:hover:bg-rose-950/40 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
          </>
          )}
        </div>
      </FernlyShell>

      {/* Slide-over Onboarding / Edit Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setDrawerOpen(false);
                setConvertingLeadId(null);
              }
            }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end"
          >
            <motion.form
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              onSubmit={handleSubmitForm}
              className="liquid-glass-surface w-full max-w-lg h-full shadow-2xl flex flex-col"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                color: 'var(--fernly-text)',
              }}
            >
              <div
                className="px-6 py-4 border-b flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div>
                  <h2 className="text-base font-extrabold">
                    {form.id ? 'Edit Coaching Center' : 'Create New Coaching Center'}
                  </h2>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Instant white-label portal at{' '}
                    <code className="font-mono">
                      /c/{slugifyInput(form.slug || form.name) || 'your-center'}
                    </code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setConvertingLeadId(null);
                  }}
                  aria-label="Close drawer"
                  className="p-2 rounded-full border hover:opacity-80 cursor-pointer"
                  style={{
                    borderColor: 'var(--fernly-border)',
                    backgroundColor: 'var(--fernly-canvas)',
                  }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
                {formError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200 px-3.5 py-2.5 font-semibold">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold">Academy Name *</span>
                    <input
                      type="text"
                      required
                      placeholder="e.g., Sunrise Spoken English"
                      value={form.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          name: val,
                          slug: slugTouched || prev.id ? prev.slug : slugifyInput(val),
                        }));
                      }}
                      className="w-full rounded-xl border px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold">Portal Slug *</span>
                    <input
                      type="text"
                      required
                      disabled={Boolean(form.id)}
                      placeholder="sunrise-english"
                      value={form.slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setForm((prev) => ({ ...prev, slug: slugifyInput(e.target.value) }));
                      }}
                      className="w-full rounded-xl border px-3 py-2.5 font-mono text-xs disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold">Owner Admin Email *</span>
                    <input
                      type="email"
                      required
                      placeholder="owner@sunriseenglish.in"
                      value={form.ownerEmail}
                      onChange={(e) => setForm((prev) => ({ ...prev, ownerEmail: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="font-bold">Tagline</span>
                  <input
                    type="text"
                    value={form.tagline}
                    onChange={(e) => setForm((prev) => ({ ...prev, tagline: e.target.value }))}
                    className="w-full rounded-xl border px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </label>

                {/* Logo Upload */}
                <div className="space-y-1.5">
                  <span className="font-bold block">Center Logo</span>
                  <div
                    className="flex items-center justify-between gap-3 rounded-xl border p-3"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-xl border flex items-center justify-center overflow-hidden shrink-0"
                        style={{
                          backgroundColor: form.logoUrl ? '#FFFFFF' : form.primaryHex,
                          borderColor: 'var(--fernly-border)',
                          color: '#FFFFFF',
                        }}
                      >
                        {form.logoUrl ? (
                          <img
                            src={form.logoUrl}
                            alt="Center logo preview"
                            className="w-9 h-9 object-contain"
                          />
                        ) : (
                          <span className="text-[11px] font-extrabold">
                            {(form.name || 'AC').slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold truncate">
                          {form.logoUrl ? 'Custom logo attached' : 'No logo uploaded'}
                        </p>
                        <p className="text-[10px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          PNG, JPG, or WEBP up to 2 MB.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-bold cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--fernly-surface)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        {uploadingLogo ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{uploadingLogo ? 'Uploading...' : 'Upload'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleUploadCenterLogo}
                          disabled={uploadingLogo}
                          className="hidden"
                        />
                      </label>
                      {form.logoUrl && (
                        <button
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, logoUrl: '' }))}
                          aria-label="Clear logo"
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Theme Presets & Exact Hex Colors */}
                <div className="space-y-2.5">
                  <span className="font-bold block">Brand Theme Color &amp; Exact Hex Codes</span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ACCENT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            accentColor: opt.value,
                            primaryHex: opt.hex,
                          }))
                        }
                        className="flex items-center gap-2 px-3 py-2 rounded-xl border text-[11px] font-bold cursor-pointer"
                        style={{
                          backgroundColor:
                            form.accentColor === opt.value
                              ? 'var(--fernly-accent-soft)'
                              : 'var(--fernly-canvas)',
                          borderColor:
                            form.accentColor === opt.value
                              ? opt.hex
                              : 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0"
                          style={{ backgroundColor: opt.hex }}
                        />
                        <span className="truncate">{opt.label.split(' ')[0]}</span>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        { label: 'Primary', key: 'primaryHex' as const },
                        { label: 'Secondary', key: 'secondaryHex' as const },
                        { label: 'Text', key: 'textHex' as const },
                      ] as const
                    ).map((item) => (
                      <label key={item.key} className="space-y-1">
                        <span
                          className="text-[10px] font-bold uppercase tracking-wide"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          {item.label} Hex
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={HEX_COLOR_RE.test(form[item.key]) ? form[item.key] : '#0F5132'}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                [item.key]: e.target.value.toUpperCase(),
                              }))
                            }
                            className="w-8 h-8 rounded-lg border cursor-pointer bg-transparent shrink-0"
                            style={{ borderColor: 'var(--fernly-border)' }}
                          />
                          <input
                            type="text"
                            maxLength={7}
                            value={form[item.key]}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, [item.key]: e.target.value }))
                            }
                            className="w-full rounded-lg border px-2 py-1.5 font-mono text-[11px] uppercase"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-text)',
                            }}
                          />
                        </div>
                      </label>
                    ))}
                  </div>
                  <label
                    className="flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div>
                      <p className="font-bold">Allow Center Admin to Edit Branding</p>
                      <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                        Enables Logo Upload &amp; Hex Color Studio inside this center&apos;s Admin Console.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={form.canEditBranding}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, canEditBranding: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#0F5132] shrink-0"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <span className="font-bold">Academy Category (Student Dashboard Content)</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          academyCategory: 'english',
                          ...(!prev.id
                            ? {
                                gamesLibraryEnabled: true,
                                features: {
                                  ...prev.features,
                                  shared_pdf_library_enabled: true,
                                  games_library_enabled: true,
                                },
                              }
                            : {}),
                        }))
                      }
                      className="rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer"
                      style={{
                        backgroundColor:
                          form.academyCategory === 'english'
                            ? 'var(--fernly-accent-soft)'
                            : 'var(--fernly-canvas)',
                        borderColor:
                          form.academyCategory === 'english'
                            ? 'var(--fernly-accent)'
                            : 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      <p className="font-bold text-xs">English / Spoken English</p>
                      <p className="text-[10px]" style={{ color: 'var(--fernly-text-muted)' }}>
                        Shows speaking goal banner, CEFR tags &amp; fluency quotes.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          academyCategory: 'general',
                          ...(!prev.id
                            ? {
                                gamesLibraryEnabled: false,
                                features: {
                                  ...prev.features,
                                  shared_pdf_library_enabled: false,
                                  games_library_enabled: false,
                                },
                              }
                            : {}),
                        }))
                      }
                      className="rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer"
                      style={{
                        backgroundColor:
                          form.academyCategory === 'general'
                            ? 'var(--fernly-accent-soft)'
                            : 'var(--fernly-canvas)',
                        borderColor:
                          form.academyCategory === 'general'
                            ? 'var(--fernly-accent)'
                            : 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      <p className="font-bold text-xs">Non-English / Academic</p>
                      <p className="text-[10px]" style={{ color: 'var(--fernly-text-muted)' }}>
                        Maths, Science, K-12 &amp; Exams — focused study banner &amp; quotes.
                      </p>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold">Plan</span>
                    <select
                      value={form.plan}
                      onChange={(e) => {
                        const nextPlan = e.target.value as AcademyPlan;
                        const matched = plans.find((p) => p.code === nextPlan);
                        setForm((prev) => ({
                          ...prev,
                          plan: nextPlan,
                          ...(matched && !prev.id
                            ? {
                                studentLimit: matched.maxStudents,
                                teacherLimit: matched.maxTeachers,
                                features: { ...DEFAULT_FEATURE_FLAGS, ...matched.defaultFeatures },
                                gamesLibraryEnabled: matched.defaultFeatures.games_library_enabled !== false,
                                whatsappAlertsEnabled: matched.defaultFeatures.whatsapp_alerts_enabled !== false,
                              }
                            : {}),
                        }));
                      }}
                      className="w-full rounded-xl border px-3 py-2.5 text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      {plans.length > 0 ? (
                        plans.map((p) => (
                          <option key={p.id} value={p.code}>
                            {p.name} (₹{p.monthlyPriceInr.toLocaleString('en-IN')}/mo)
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="starter">Starter (₹1,499/mo)</option>
                          <option value="pro">Pro Plan (₹2,999/mo)</option>
                          <option value="whitelabel">White-Label (₹5,999/mo)</option>
                          <option value="flagship">Flagship (Owner — ₹0/mo)</option>
                        </>
                      )}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold">Currency</span>
                    <select
                      value={form.currency}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          currency: e.target.value as AcademyCurrency,
                        }))
                      }
                      className="w-full rounded-xl border px-3 py-2.5 text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="AED">AED</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold">Max Students</span>
                    <input
                      type="number"
                      min={10}
                      max={10000}
                      value={form.studentLimit}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          studentLimit: Number(e.target.value) || 200,
                        }))
                      }
                      className="w-full rounded-xl border px-3 py-2.5 text-xs tabular-nums"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold">Max Teachers</span>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={form.teacherLimit}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          teacherLimit: Number(e.target.value) || 10,
                        }))
                      }
                      className="w-full rounded-xl border px-3 py-2.5 text-xs tabular-nums"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold">Founder / Director</span>
                    <input
                      type="text"
                      placeholder="e.g., Anita Sharma"
                      value={form.founderName}
                      onChange={(e) => setForm((prev) => ({ ...prev, founderName: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold">Helpline Phone</span>
                    <input
                      type="text"
                      placeholder="e.g., 9876543210"
                      value={form.helpline}
                      onChange={(e) => setForm((prev) => ({ ...prev, helpline: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>

                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold">Campus Address / City</span>
                    <input
                      type="text"
                      placeholder="e.g., Sector-18, Noida"
                      value={form.location}
                      onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold">Center UPI ID (optional)</span>
                    <input
                      type="text"
                      placeholder="center@ybl"
                      value={form.upiId}
                      onChange={(e) => setForm((prev) => ({ ...prev, upiId: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 font-mono text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold">UPI Payee Name</span>
                    <input
                      type="text"
                      placeholder="Account holder name"
                      value={form.upiPayee}
                      onChange={(e) => setForm((prev) => ({ ...prev, upiPayee: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>

                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold">Custom Domain (White-Label optional)</span>
                    <input
                      type="text"
                      placeholder="portal.sunriseenglish.in"
                      value={form.customDomain}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, customDomain: e.target.value }))
                      }
                      className="w-full rounded-xl border px-3 py-2.5 font-mono text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>

                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold">Google Business / Maps Profile URL (optional)</span>
                    <input
                      type="url"
                      placeholder="https://maps.google.com/?cid=... or https://g.page/..."
                      value={form.googleBusinessUrl}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, googleBusinessUrl: e.target.value }))
                      }
                      className="w-full rounded-xl border px-3 py-2.5 font-mono text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </label>

                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold">Google Review Link (optional)</span>
                    <input
                      type="url"
                      placeholder="https://g.page/r/.../review"
                      value={form.googleReviewUrl}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, googleReviewUrl: e.target.value }))
                      }
                      className="w-full rounded-xl border px-3 py-2.5 font-mono text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                    <span
                      className="block text-[10px]"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      Must start with https://. Leave both blank to hide the Google Business Profile card on this center&apos;s dashboard.
                    </span>
                  </label>
                </div>

                <div className="pt-2 space-y-2.5">
                  {(() => {
                    const visibleFeatureItems = MASTER_FEATURE_ITEMS.filter(
                      (item) =>
                        !(
                          form.academyCategory === 'general' &&
                          item.key === 'shared_pdf_library_enabled'
                        ) &&
                        !(
                          form.academyCategory === 'general' &&
                          item.key === 'games_library_enabled'
                        )
                    );
                    return (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="font-bold">
                            Master Feature Toggles ({visibleFeatureItems.length})
                          </span>
                          {loadingFeatures && (
                            <span
                              className="inline-flex items-center gap-1 text-[10px]"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Loading...
                            </span>
                          )}
                        </div>
                        {visibleFeatureItems.map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                            }}
                          >
                            <div>
                              <p className="font-bold">{item.title}</p>
                              <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                                {item.desc}
                              </p>
                            </div>
                            <input
                              type="checkbox"
                              checked={form.features[item.key]}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setForm((prev) => ({
                                  ...prev,
                                  features: { ...prev.features, [item.key]: checked },
                                  ...(item.key === 'games_library_enabled'
                                    ? { gamesLibraryEnabled: checked }
                                    : {}),
                                  ...(item.key === 'whatsapp_alerts_enabled'
                                    ? { whatsappAlertsEnabled: checked }
                                    : {}),
                                }));
                              }}
                              className="w-4 h-4 accent-[#0F5132] shrink-0"
                            />
                          </label>
                        ))}
                      </>
                    );
                  })()}
                </div>
              </div>

              <div
                className="px-6 py-4 border-t flex items-center justify-end gap-2.5"
                style={{
                  borderColor: 'var(--fernly-border)',
                  backgroundColor: 'var(--fernly-canvas)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setConvertingLeadId(null);
                  }}
                  className="px-4 py-2.5 rounded-full text-xs font-bold hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-white text-xs font-bold hover:opacity-95 cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{form.id ? 'Save Changes' : 'Launch Center Now'}</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Safe Delete / Archive Confirmation Modal */}
      {deleteTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingAcademy) setDeleteTarget(null);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className="liquid-glass-surface max-w-md w-full rounded-3xl border p-6 shadow-2xl space-y-4 text-xs"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-rose-600">
                  Archive or Delete {deleteTarget.name}
                </h3>
                <p className="mt-1" style={{ color: 'var(--fernly-text-muted)' }}>
                  Archive safely hides and pauses the center while keeping its data intact. Permanent delete removes the center and its login accounts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={deletingAcademy}
              onClick={() => handleDeleteAcademy(false)}
              className="w-full py-2.5 px-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800/60 dark:text-amber-300 font-bold cursor-pointer disabled:opacity-50"
            >
              Archive Center (Soft Delete — Recommended)
            </button>

            <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--fernly-border)' }}>
              <label className="block space-y-1">
                <span className="font-bold">
                  Type <code className="font-mono text-rose-600">{deleteTarget.slug}</code> for Permanent Delete
                </span>
                <input
                  type="text"
                  value={deleteConfirmSlug}
                  onChange={(e) => setDeleteConfirmSlug(e.target.value)}
                  placeholder={deleteTarget.slug}
                  className="w-full rounded-xl border px-3 py-2 font-mono"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </label>
              <button
                type="button"
                disabled={
                  deletingAcademy ||
                  deleteConfirmSlug.trim().toLowerCase() !== deleteTarget.slug.toLowerCase()
                }
                onClick={() => handleDeleteAcademy(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-40"
              >
                {deletingAcademy ? 'Deleting...' : 'Permanently Delete Center'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Read-Only Global Center Inspector Drawer */}
      <CenterInspectorDrawer
        academyId={inspectAcademyId}
        onClose={() => setInspectAcademyId(null)}
        onImpersonate={handleImpersonate}
      />
    </>
  );
}
