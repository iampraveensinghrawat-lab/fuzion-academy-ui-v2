'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  Check,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Gamepad2,
  Globe,
  KeyRound,
  Loader2,
  LogOut,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AcademyAccent,
  AcademyCurrency,
  AcademyPlan,
  AcademyRecord,
  AcademyStatus,
} from '@/lib/academiesStore';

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
}

interface AcademyFormState {
  id?: string;
  name: string;
  slug: string;
  tagline: string;
  founderName: string;
  ownerEmail: string;
  accentColor: AcademyAccent;
  location: string;
  helpline: string;
  whatsappNumber: string;
  upiId: string;
  upiPayee: string;
  customDomain: string;
  currency: AcademyCurrency;
  timezone: string;
  plan: AcademyPlan;
  status: AcademyStatus;
  studentLimit: number;
  gamesLibraryEnabled: boolean;
  whatsappAlertsEnabled: boolean;
}

const DEFAULT_FORM: AcademyFormState = {
  name: '',
  slug: '',
  tagline: 'Learn English. Speak Confidently. Grow Professionally.',
  founderName: '',
  ownerEmail: '',
  accentColor: 'ocean',
  location: '',
  helpline: '',
  whatsappNumber: '',
  upiId: '',
  upiPayee: '',
  customDomain: '',
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  plan: 'pro',
  status: 'active',
  studentLimit: 200,
  gamesLibraryEnabled: true,
  whatsappAlertsEnabled: true,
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

  const [academies, setAcademies] = useState<AcademyRecord[]>([]);
  const [summary, setSummary] = useState<SummaryMetrics>({
    totalCenters: 0,
    activeCenters: 0,
    pausedCenters: 0,
    totalStudentCapacity: 0,
    gamesEnabledCenters: 0,
  });
  const [storageMode, setStorageMode] = useState<'postgres' | 'private-storage'>('postgres');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<AcademyFormState>(DEFAULT_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [provisionedOwner, setProvisionedOwner] = useState<ProvisionedOwnerInfo | null>(null);
  const [showTempPassword, setShowTempPassword] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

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
      const res = await fetch(`/api/super-admin/academies?t=${Date.now()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not load coaching centers.');
        return;
      }
      setAcademies(Array.isArray(data.academies) ? data.academies : []);
      if (data.summary) setSummary(data.summary);
      if (data.storageMode) setStorageMode(data.storageMode);
    } catch {
      setError('Network error while loading coaching centers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authChecked) {
      fetchAcademies();
    }
  }, [authChecked, fetchAcademies]);

  const openCreateDrawer = () => {
    setForm(DEFAULT_FORM);
    setSlugTouched(false);
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (academy: AcademyRecord) => {
    setForm({
      id: academy.id,
      name: academy.name,
      slug: academy.slug,
      tagline: academy.tagline,
      founderName: academy.founderName,
      ownerEmail: academy.ownerEmail,
      accentColor: academy.accentColor,
      location: academy.location,
      helpline: academy.helpline,
      whatsappNumber: academy.whatsappNumber,
      upiId: academy.upiId || '',
      upiPayee: academy.upiPayee || '',
      customDomain: academy.customDomain || '',
      currency: academy.currency,
      timezone: academy.timezone,
      plan: academy.plan,
      status: academy.status,
      studentLimit: academy.studentLimit,
      gamesLibraryEnabled: academy.gamesLibraryEnabled,
      whatsappAlertsEnabled: academy.whatsappAlertsEnabled,
    });
    setSlugTouched(true);
    setFormError(null);
    setDrawerOpen(true);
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

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.name.trim() || !form.ownerEmail.trim()) {
      setFormError('Academy Name and Owner Admin Email are required.');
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
          slug: slugifyInput(form.slug || form.name),
          studentLimit: Number(form.studentLimit) || 200,
          customDomain: form.customDomain.trim() || null,
          upiId: form.upiId.trim() || null,
          upiPayee: form.upiPayee.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error || 'Could not save coaching center.');
        return;
      }
      setDrawerOpen(false);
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

  if (!authChecked) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F7F6F3] text-[#141816] p-6">
        <div className="rounded-3xl border border-[#E6E4DD] bg-white px-7 py-6 text-center shadow-sm space-y-2">
          <p className="text-sm font-bold">Verifying Platform Owner Session...</p>
          <p className="text-xs text-[#5C635F]">Redirecting to private owner login if not signed in.</p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#141816] flex flex-col lg:flex-row">
      {/* Dark Forest Sidebar */}
      <aside className="lg:w-64 bg-[#082F1E] text-white shrink-0 p-5 flex flex-col justify-between gap-6">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#0F5132] border border-white/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#A7F3D0]" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight truncate">Platform Super Admin</p>
              <p className="text-[11px] text-[#A7F3D0] truncate">Multi-Center SaaS Control</p>
            </div>
          </div>

          <nav className="space-y-1 text-xs font-semibold">
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#0F5132] text-white">
              <Building2 className="w-4 h-4 text-[#A7F3D0]" />
              <span>All Coaching Centers</span>
            </div>
            <button
              type="button"
              onClick={openCreateDrawer}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[#D1FAE5] hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Onboard New Center</span>
            </button>
            <Link
              href="/c/fuzion-academy"
              target="_blank"
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[#D1FAE5] hover:bg-white/10 transition-colors"
            >
              <Globe className="w-4 h-4" />
              <span>View Tenant #1 Demo</span>
            </Link>
          </nav>
        </div>

        <div className="pt-4 border-t border-white/15 space-y-3 text-xs">
          <div className="rounded-xl bg-white/10 p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-[#A7F3D0] font-bold">
              <Database className="w-3.5 h-3.5" />
              <span>Storage Engine</span>
            </div>
            <p className="text-[11px] text-white/90">
              {storageMode === 'postgres'
                ? 'Supabase Postgres (RLS Active)'
                : 'Private Storage Fallback (Run SQL migration for Postgres)'}
            </p>
          </div>
          {ownerEmail && (
            <p className="text-[11px] text-[#A7F3D0] truncate">
              Signed in: <span className="font-semibold text-white">{ownerEmail}</span>
            </p>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="flex items-center gap-2 text-[#A7F3D0] hover:text-white font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out Owner Session</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141816]">
              Multi-Center Control Panel
            </h1>
            <p className="text-xs sm:text-sm text-[#5C635F] mt-0.5">
              Onboard white-label coaching centers, toggle the 160+ Games library, and pause expired subscriptions.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={fetchAcademies}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full border border-[#E6E4DD] bg-white text-xs font-bold text-[#141816] hover:border-[#0F5132]/40 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={openCreateDrawer}
              className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-full bg-[#0F5132] hover:bg-[#0A3622] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Coaching Center</span>
            </button>
          </div>
        </header>

        {toastMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 px-4 py-2.5 text-xs font-bold flex items-center gap-2">
            <Check className="w-4 h-4" />
            <span>{toastMsg}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 px-4 py-3 text-xs font-semibold">
            {error}
          </div>
        )}

        {provisionedOwner && (
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 sm:p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#0F5132] text-white flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#141816]">
                    Owner Admin Account Ready — {provisionedOwner.academyName}
                  </h2>
                  <p className="text-[11px] text-[#3E4C44]">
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
                className="p-1.5 rounded-lg text-[#5C635F] hover:bg-white/80 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-white border border-emerald-200/80 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#5C635F]">
                    Owner Email
                  </p>
                  <p className="font-mono font-bold text-[#141816] truncate">
                    {provisionedOwner.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyText(provisionedOwner.email, 'email')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E4DD] bg-[#FBFAF7] text-[11px] font-bold shrink-0 cursor-pointer"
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
                <div className="rounded-xl bg-white border border-emerald-200/80 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#5C635F]">
                      Temporary Password (Shown Once)
                    </p>
                    <p className="font-mono font-bold text-[#141816] truncate">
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
                      className="p-1.5 rounded-lg border border-[#E6E4DD] bg-[#FBFAF7] text-[#141816] cursor-pointer"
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E4DD] bg-[#FBFAF7] text-[11px] font-bold cursor-pointer"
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
                    `Owner Admin Login: ${origin}${provisionedOwner.loginUrl}`,
                    `Email: ${provisionedOwner.email}`,
                  ];
                  if (provisionedOwner.temporaryPassword) {
                    lines.push(`Temporary Password: ${provisionedOwner.temporaryPassword}`);
                    lines.push('Please change your password after first login.');
                  }
                  handleCopyText(lines.join('\n'), 'onboarding');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F5132] text-white text-xs font-bold cursor-pointer"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-emerald-300 bg-white text-xs font-bold text-[#0F5132]"
              >
                <span>Open Owner Login</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <Link
                href={`/c/${provisionedOwner.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E6E4DD] bg-white text-xs font-bold text-[#141816]"
              >
                <span>Open /c/{provisionedOwner.slug}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </section>
        )}

        {/* KPI Tiles */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-[#E6E4DD] bg-white p-4 sm:p-5 space-y-1">
            <p className="text-[11px] font-semibold text-[#5C635F]">Active Centers</p>
            <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[#0F5132]">
              {summary.activeCenters}
              <span className="text-sm font-medium text-[#5C635F]"> / {summary.totalCenters}</span>
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6E4DD] bg-white p-4 sm:p-5 space-y-1">
            <p className="text-[11px] font-semibold text-[#5C635F]">Total Student Capacity</p>
            <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[#141816]">
              {summary.totalStudentCapacity.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6E4DD] bg-white p-4 sm:p-5 space-y-1">
            <p className="text-[11px] font-semibold text-[#5C635F]">160+ Games Enabled</p>
            <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[#141816]">
              {summary.gamesEnabledCenters}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6E4DD] bg-white p-4 sm:p-5 space-y-1">
            <p className="text-[11px] font-semibold text-[#5C635F]">Paused Centers</p>
            <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-amber-600">
              {summary.pausedCenters}
            </p>
          </div>
        </section>

        {/* Coaching Centers Table */}
        <section className="rounded-3xl border border-[#E6E4DD] bg-white overflow-hidden shadow-2xs">
          <div className="px-5 py-4 border-b border-[#EFECE6] flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-extrabold text-[#141816]">
              Onboarded Coaching Centers
            </h2>
            <span className="text-[11px] text-[#5C635F]">
              Clean white-label portal URL: <code className="font-mono font-bold">/c/[slug]</code>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#FBFAF7] border-b border-[#EFECE6] text-[10px] font-bold uppercase tracking-wider text-[#5C635F]">
                  <th className="py-3 px-4">Coaching Center</th>
                  <th className="py-3 px-4">Portal URL</th>
                  <th className="py-3 px-4">Plan &amp; Currency</th>
                  <th className="py-3 px-4">Limit</th>
                  <th className="py-3 px-4">160+ Games</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EFEA]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#5C635F]">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#0F5132]" />
                      Loading coaching centers...
                    </td>
                  </tr>
                ) : academies.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#5C635F]">
                      No coaching centers yet. Click &ldquo;Create Coaching Center&rdquo; to launch your first tenant.
                    </td>
                  </tr>
                ) : (
                  academies.map((academy) => {
                    const busy = savingId === academy.id;
                    const isPaused = academy.status === 'paused';
                    return (
                      <tr key={academy.id} className="hover:bg-[#FBFAF7]/80 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <span
                              className="w-9 h-9 rounded-xl text-white text-xs font-extrabold flex items-center justify-center shrink-0"
                              style={{ backgroundColor: academy.primaryHex }}
                            >
                              {academy.name.slice(0, 2).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-[#141816] truncate">{academy.name}</p>
                              <p className="text-[11px] text-[#5C635F] truncate">
                                {academy.ownerEmail}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <Link
                            href={`/c/${academy.slug}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 font-mono font-bold text-[#0F5132] hover:underline"
                          >
                            <span>/c/{academy.slug}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                          {academy.customDomain && (
                            <p className="text-[10px] text-[#5C635F]">{academy.customDomain}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F0EFEA] text-[#141816] font-bold text-[10px]">
                            {PLAN_LABELS[academy.plan]}
                          </span>
                          <span className="ml-1.5 text-[10px] font-semibold text-[#5C635F]">
                            {academy.currency}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums font-semibold">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-[#5C635F]" />
                            {academy.studentLimit}
                          </span>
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
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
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
                                ? 'bg-emerald-100 text-emerald-800'
                                : academy.status === 'trial'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {academy.status.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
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
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-amber-200 bg-amber-50 text-amber-700'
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
                              onClick={() => openEditDrawer(academy)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-[#E6E4DD] bg-white hover:bg-[#F7F6F3] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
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
      </main>

      {/* Slide-over Onboarding / Edit Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setDrawerOpen(false);
            }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end"
          >
            <motion.form
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              onSubmit={handleSubmitForm}
              className="w-full max-w-lg h-full bg-white shadow-2xl flex flex-col"
            >
              <div className="px-6 py-4 border-b border-[#EFECE6] flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-[#141816]">
                    {form.id ? 'Edit Coaching Center' : 'Create New Coaching Center'}
                  </h2>
                  <p className="text-[11px] text-[#5C635F]">
                    Instant white-label portal at <code className="font-mono">/c/{slugifyInput(form.slug || form.name) || 'your-center'}</code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="p-2 rounded-full border border-[#E6E4DD] hover:bg-[#F7F6F3] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
                {formError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 px-3.5 py-2.5 font-semibold">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-[#141816]">Academy Name *</span>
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
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-[#141816]">Portal Slug *</span>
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
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 font-mono text-xs disabled:bg-[#F7F6F3] focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-[#141816]">Owner Admin Email *</span>
                    <input
                      type="email"
                      required
                      placeholder="owner@sunriseenglish.in"
                      value={form.ownerEmail}
                      onChange={(e) => setForm((prev) => ({ ...prev, ownerEmail: e.target.value }))}
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="font-bold text-[#141816]">Tagline</span>
                  <input
                    type="text"
                    value={form.tagline}
                    onChange={(e) => setForm((prev) => ({ ...prev, tagline: e.target.value }))}
                    className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="font-bold text-[#141816] block">Brand Theme Color</span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ACCENT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, accentColor: opt.value }))}
                        className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          form.accentColor === opt.value
                            ? 'border-[#141816] bg-[#FBFAF7]'
                            : 'border-[#E6E4DD] bg-white'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0"
                          style={{ backgroundColor: opt.hex }}
                        />
                        <span className="truncate">{opt.label.split(' ')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-[#141816]">Plan</span>
                    <select
                      value={form.plan}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, plan: e.target.value as AcademyPlan }))
                      }
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 text-xs bg-white"
                    >
                      <option value="starter">Starter</option>
                      <option value="pro">Pro Plan</option>
                      <option value="whitelabel">White-Label</option>
                      <option value="flagship">Flagship</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-[#141816]">Currency</span>
                    <select
                      value={form.currency}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          currency: e.target.value as AcademyCurrency,
                        }))
                      }
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 text-xs bg-white"
                    >
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="AED">AED</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-[#141816]">Student Limit</span>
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
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 text-xs tabular-nums"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-[#141816]">Founder / Director</span>
                    <input
                      type="text"
                      placeholder="e.g., Anita Sharma"
                      value={form.founderName}
                      onChange={(e) => setForm((prev) => ({ ...prev, founderName: e.target.value }))}
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 text-xs"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-[#141816]">Helpline Phone</span>
                    <input
                      type="text"
                      placeholder="e.g., 9876543210"
                      value={form.helpline}
                      onChange={(e) => setForm((prev) => ({ ...prev, helpline: e.target.value }))}
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 text-xs"
                    />
                  </label>

                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-[#141816]">Campus Address / City</span>
                    <input
                      type="text"
                      placeholder="e.g., Sector-18, Noida"
                      value={form.location}
                      onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 text-xs"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-[#141816]">Center UPI ID (optional)</span>
                    <input
                      type="text"
                      placeholder="center@ybl"
                      value={form.upiId}
                      onChange={(e) => setForm((prev) => ({ ...prev, upiId: e.target.value }))}
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 font-mono text-xs"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-[#141816]">UPI Payee Name</span>
                    <input
                      type="text"
                      placeholder="Account holder name"
                      value={form.upiPayee}
                      onChange={(e) => setForm((prev) => ({ ...prev, upiPayee: e.target.value }))}
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 text-xs"
                    />
                  </label>

                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-[#141816]">Custom Domain (White-Label optional)</span>
                    <input
                      type="text"
                      placeholder="portal.sunriseenglish.in"
                      value={form.customDomain}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, customDomain: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#E6E4DD] px-3 py-2.5 font-mono text-xs"
                    />
                  </label>
                </div>

                <div className="pt-2 space-y-2.5">
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E6E4DD] bg-[#FBFAF7] p-3 cursor-pointer">
                    <div>
                      <p className="font-bold text-[#141816]">Unlock 160+ Shared ESL Games</p>
                      <p className="text-[11px] text-[#5C635F]">
                        Give this coaching center access to the global interactive games library.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={form.gamesLibraryEnabled}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, gamesLibraryEnabled: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#0F5132]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E6E4DD] bg-[#FBFAF7] p-3 cursor-pointer">
                    <div>
                      <p className="font-bold text-[#141816]">Enable 1-Tap WhatsApp Alerts</p>
                      <p className="text-[11px] text-[#5C635F]">
                        Allow faculty to send branded absent, progress &amp; fee reminders.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={form.whatsappAlertsEnabled}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, whatsappAlertsEnabled: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#0F5132]"
                    />
                  </label>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#EFECE6] bg-[#FBFAF7] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-4 py-2.5 rounded-full text-xs font-bold text-[#5C635F] hover:text-[#141816] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0F5132] hover:bg-[#0A3622] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{form.id ? 'Save Changes' : 'Launch Center Now'}</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
