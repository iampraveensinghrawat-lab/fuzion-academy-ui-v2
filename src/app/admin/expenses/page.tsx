'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Bell,
  Briefcase,
  IndianRupee,
  LayoutDashboard,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import FernlyShell, {
  FernlyCustomNavItem,
  ShellNotificationPrefItem,
} from '@/components/FernlyShell';
import AdminBrandingCard from '@/components/admin/AdminBrandingCard';
import AdminExpensesTab from '@/components/admin/AdminExpensesTab';
import ImpersonationBanner from '@/components/admin/ImpersonationBanner';
import QuotaAndBroadcastBanner from '@/components/admin/QuotaAndBroadcastBanner';
import { useAuthStore } from '@/lib/authStore';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { useTenantBranding, withAcademyParam } from '@/lib/useTenantBranding';

export default function AdminExpensesPage() {
  const router = useRouter();
  const { currentUser, accountsHydrated } = useAuthStore();
  const brand = useTenantBranding();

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
      } catch {
        // ignore storage errors
      }
      router.replace(
        withAcademyParam('/auth/admin/login', lastAcademySlugRef.current || fallbackSlug)
      );
    }
  }, [currentUser, accountsHydrated, router]);

  const navItems: FernlyCustomNavItem[] = [
    { id: 'overview', label: 'Command Center', icon: LayoutDashboard },
    { id: 'teachers', label: 'Faculty Approvals', icon: UserCheck },
    { id: 'users', label: 'Users & Roles', icon: Users },
    { id: 'lms', label: 'LMS & Content', icon: SlidersHorizontal },
    ...(brand.features.feeCollection
      ? [{ id: 'fees', label: 'Fees & Receipts', icon: IndianRupee }]
      : []),
    { id: 'expenses', label: 'Expense & Profit', icon: TrendingUp },
    ...(FEATURE_FLAGS.ONLINE_CLASSES_ENABLED
      ? [{ id: 'online-classes', label: 'Online Classes', icon: Video, pill: 'Live' }]
      : []),
    { id: 'crm', label: 'AI CRM & Leads', icon: Briefcase, pill: 'CRM' },
    { id: 'notifications', label: 'Notifications', icon: Bell },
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

  return (
    <FernlyShell
      customNavItems={navItems}
      activeCustomNavId="expenses"
      onCustomNavSelect={(id) => {
        if (id === 'expenses') return;
        if (id === 'crm') {
          router.push('/crm/dashboard');
          return;
        }
        if (id === 'overview') {
          router.push('/admin/dashboard');
          return;
        }
        router.push(`/admin/dashboard?tab=${encodeURIComponent(id)}`);
      }}
      brandSubtitle="Admin Control Room"
      menuLabel="Control Room"
      searchPlaceholder="Search sections..."
      hideQuizzesItem
      customAppearanceExtras={<AdminBrandingCard />}
      customNotificationPrefs={adminNotificationPrefs}
      notificationStorageKey={`admin_notif_prefs:${brand.slug || 'default'}`}
      notificationUpdateEvent="sys-role-notif-prefs-updated"
    >
      <div className="w-full space-y-6">
        <ImpersonationBanner />
        <QuotaAndBroadcastBanner />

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
                Admin-Only Finance
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Expense &amp; Profit Tracker
            </h1>
            <p className="text-xs sm:text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
              Monthly revenue vs. operating expenses, recurring costs, and net margin for {brand.name}.
            </p>
          </div>

          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-semibold transition-colors hover:opacity-90 shrink-0 self-start sm:self-auto"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Command Center</span>
          </Link>
        </div>

        <AdminExpensesTab academyName={brand.name} />
      </div>
    </FernlyShell>
  );
}
