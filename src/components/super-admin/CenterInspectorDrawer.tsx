'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  GraduationCap,
  Layers,
  Loader2,
  MessageSquare,
  ShieldCheck,
  UserCog,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { AcademyRecord } from '@/lib/academiesStore';
import type {
  PlanFeatureDefaults,
  SubscriptionPaymentRecord,
} from '@/lib/saasPlatformStore';
import type { AcademyQuotaUsage } from '@/lib/quotaGuard';

type InspectorTab = 'overview' | 'students' | 'teachers' | 'batches' | 'leads' | 'payments';

interface InspectUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  studentCode?: string;
  teacherCode?: string;
  batch?: string;
  mobile?: string;
  createdDate?: string;
}

interface InspectPayload {
  academy: AcademyRecord;
  features: PlanFeatureDefaults;
  usage: AcademyQuotaUsage;
  payments: SubscriptionPaymentRecord[];
  students: InspectUser[];
  teachers: InspectUser[];
  parents: InspectUser[];
  admins: InspectUser[];
  batches: Array<Record<string, unknown>>;
  enquiries: Array<Record<string, unknown>>;
}

interface CenterInspectorDrawerProps {
  academyId: string | null;
  onClose: () => void;
  onImpersonate: (academyId: string) => Promise<void>;
}

const FEATURE_LABELS: Array<{ key: keyof PlanFeatureDefaults; label: string }> = [
  { key: 'portal_access_enabled', label: 'Portal Access' },
  { key: 'games_library_enabled', label: '200+ Games' },
  { key: 'html_game_uploader_enabled', label: 'HTML Game Uploader' },
  { key: 'ai_speaking_coach_enabled', label: 'AI Speaking' },
  { key: 'parent_portal_enabled', label: 'Parent Portal' },
  { key: 'online_classes_enabled', label: 'Online Classes' },
  { key: 'admissions_test_enabled', label: 'Admissions Test' },
  { key: 'whatsapp_alerts_enabled', label: 'WhatsApp Alerts' },
  { key: 'ai_crm_enabled', label: 'AI CRM' },
  { key: 'fee_collection_enabled', label: 'Fee Collection' },
  { key: 'recorded_lectures_enabled', label: 'Recorded Lectures' },
  { key: 'shared_pdf_library_enabled', label: 'Shared 120+ PDFs' },
  { key: 'pdf_uploader_enabled', label: 'PDF Uploader' },
  { key: 'activity_planner_enabled', label: 'Activity Planner & Gallery' },
];

export default function CenterInspectorDrawer({
  academyId,
  onClose,
  onImpersonate,
}: CenterInspectorDrawerProps) {
  const [data, setData] = useState<InspectPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<InspectorTab>('overview');
  const [impersonating, setImpersonating] = useState(false);

  useEffect(() => {
    if (!academyId) {
      setData(null);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setTab('overview');

    fetch(`/api/super-admin/academies/${encodeURIComponent(academyId)}/inspect?t=${Date.now()}`, {
      credentials: 'include',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!active) return;
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(json?.error || 'Could not load center details.');
          return;
        }
        setData(json as InspectPayload);
      })
      .catch(() => {
        if (active) setError('Network error while inspecting center.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [academyId]);

  const handleImpersonateClick = async () => {
    if (!academyId) return;
    setImpersonating(true);
    try {
      await onImpersonate(academyId);
    } finally {
      setImpersonating(false);
    }
  };

  const tabs: Array<{ id: InspectorTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'students', label: 'Students', count: data?.students.length },
    { id: 'teachers', label: 'Teachers', count: data?.teachers.length },
    { id: 'batches', label: 'Batches', count: data?.batches.length },
    { id: 'leads', label: 'Leads', count: data?.enquiries.length },
    { id: 'payments', label: 'Payments', count: data?.payments.length },
  ];

  return (
    <AnimatePresence>
      {academyId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex justify-end"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="liquid-glass-surface w-full max-w-2xl h-full shadow-2xl border-l flex flex-col"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            {/* Header */}
            <div
              className="px-4 sm:px-6 py-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              <div className="min-w-0">
                <p
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--fernly-accent-text)' }}
                >
                  Read-Only Global Center Inspector
                </p>
                <h2 className="text-base sm:text-lg font-extrabold truncate">
                  {data?.academy.name || 'Loading Center...'}
                </h2>
                {data && (
                  <p className="text-[11px] font-mono truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                    /c/{data.academy.slug} &bull; {data.academy.ownerEmail}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!data || impersonating}
                  onClick={handleImpersonateClick}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  {impersonating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserCog className="w-3.5 h-3.5" />
                  )}
                  <span>View as Center Admin (15m)</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close inspector"
                  className="p-2 rounded-full border cursor-pointer hover:opacity-80"
                  style={{
                    borderColor: 'var(--fernly-border)',
                    backgroundColor: 'var(--fernly-canvas)',
                  }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div
              className="px-4 sm:px-6 py-2 border-b flex items-center gap-1.5 overflow-x-auto"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              {tabs.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--fernly-accent)',
                            color: '#FFFFFF',
                          }
                        : {
                            backgroundColor: 'var(--fernly-canvas)',
                            color: 'var(--fernly-text-muted)',
                          }
                    }
                  >
                    <span>{t.label}</span>
                    {typeof t.count === 'number' && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                          active ? 'bg-white/20 text-white' : 'bg-black/5 dark:bg-white/10'
                        }`}
                      >
                        {t.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs">
              {loading && (
                <div className="py-12 text-center space-y-2">
                  <Loader2
                    className="w-5 h-5 animate-spin mx-auto"
                    style={{ color: 'var(--fernly-accent-text)' }}
                  />
                  <p style={{ color: 'var(--fernly-text-muted)' }}>
                    Loading tenant snapshot &amp; writing audit entry...
                  </p>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200 px-4 py-3 font-semibold">
                  {error}
                </div>
              )}

              {!loading && !error && data && tab === 'overview' && (
                <div className="space-y-4">
                  {/* Usage KPIs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      {
                        label: 'Students',
                        value: `${data.usage.studentsCurrent}/${data.usage.studentsLimit}`,
                        pct: `${data.usage.studentsPct}%`,
                      },
                      {
                        label: 'Teachers',
                        value: `${data.usage.teachersCurrent}/${data.usage.teachersLimit}`,
                        pct: `${data.usage.teachersPct}%`,
                      },
                      {
                        label: 'Parents',
                        value: String(data.parents.length),
                        pct: 'Linked',
                      },
                      {
                        label: 'Batches',
                        value: String(data.batches.length),
                        pct: `${data.enquiries.length} leads`,
                      },
                    ].map((card) => (
                      <div
                        key={card.label}
                        className="rounded-2xl border p-3 space-y-0.5"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <p
                          className="text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          {card.label}
                        </p>
                        <p className="text-lg font-extrabold tabular-nums">{card.value}</p>
                        <p className="text-[10px]" style={{ color: 'var(--fernly-accent-text)' }}>
                          {card.pct}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Metadata */}
                  <div
                    className="rounded-2xl border p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div>
                      <span className="text-[10px] uppercase font-bold" style={{ color: 'var(--fernly-text-muted)' }}>
                        Plan &amp; Status
                      </span>
                      <p className="font-bold capitalize">
                        {data.academy.plan} &bull; {data.academy.status} ({data.academy.currency})
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold" style={{ color: 'var(--fernly-text-muted)' }}>
                        Brand Colors
                      </span>
                      <div className="flex items-center gap-2 mt-0.5">
                        {[data.academy.primaryHex, data.academy.secondaryHex || '#082F1E', data.academy.textHex || '#141816'].map((hex, i) => (
                          <span key={`${hex}-${i}`} className="inline-flex items-center gap-1 font-mono text-[10px]">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/20"
                              style={{ backgroundColor: hex }}
                            />
                            {hex}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold" style={{ color: 'var(--fernly-text-muted)' }}>
                        Subscription Expiry
                      </span>
                      <p className="font-semibold">
                        {data.academy.subscriptionEndsAt
                          ? new Date(data.academy.subscriptionEndsAt).toLocaleDateString('en-IN')
                          : 'No expiry set'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold" style={{ color: 'var(--fernly-text-muted)' }}>
                        Public Portal
                      </span>
                      <div>
                        <a
                          href={`/c/${data.academy.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold hover:underline"
                          style={{ color: 'var(--fernly-accent-text)' }}
                        >
                          <span>/c/{data.academy.slug}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Feature Flags Snapshot */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 font-bold">
                      <ShieldCheck className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
                      <span>Active Feature Flags</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {FEATURE_LABELS.filter(
                        (f) =>
                          !(
                            data.academy.academyCategory === 'general' &&
                            (f.key === 'shared_pdf_library_enabled' ||
                              f.key === 'games_library_enabled')
                          )
                      ).map((f) => {
                        const on = Boolean(data.features[f.key]);
                        return (
                          <div
                            key={f.key}
                            className={`rounded-xl border px-2.5 py-2 flex items-center gap-1.5 text-[11px] font-bold ${
                              on
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/35 dark:border-emerald-500/30 dark:text-emerald-300'
                                : 'bg-slate-100 border-slate-200 text-slate-500 dark:bg-white/5 dark:border-white/10 dark:text-slate-400'
                            }`}
                          >
                            {on ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span className="truncate">{f.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {!loading && !error && data && tab === 'students' && (
                <UserListSection
                  emptyLabel="No students enrolled in this center yet."
                  icon={<GraduationCap className="w-4 h-4" />}
                  users={data.students}
                />
              )}

              {!loading && !error && data && tab === 'teachers' && (
                <UserListSection
                  emptyLabel="No teachers registered in this center yet."
                  icon={<Users className="w-4 h-4" />}
                  users={data.teachers}
                />
              )}

              {!loading && !error && data && tab === 'batches' && (
                <div className="space-y-2">
                  {data.batches.length === 0 ? (
                    <EmptyState icon={<Layers className="w-5 h-5" />} label="No batches found for this center." />
                  ) : (
                    data.batches.map((b, idx) => (
                      <div
                        key={String(b.id ?? idx)}
                        className="rounded-xl border p-3 flex items-center justify-between gap-2"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <div className="min-w-0">
                          <p className="font-bold truncate">{String(b.name || b.code || 'Batch')}</p>
                          <p className="text-[11px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                            {String(b.mode || 'hybrid')} &bull; {String(b.timing || 'Schedule TBD')}
                            {b.level ? ` • ${String(b.level)}` : ''}
                          </p>
                        </div>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase"
                          style={{
                            backgroundColor: 'var(--fernly-accent-soft)',
                            color: 'var(--fernly-accent-text)',
                          }}
                        >
                          Active
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {!loading && !error && data && tab === 'leads' && (
                <div className="space-y-2">
                  {data.enquiries.length === 0 ? (
                    <EmptyState icon={<MessageSquare className="w-5 h-5" />} label="No recent CRM leads found." />
                  ) : (
                    data.enquiries.map((e, idx) => (
                      <div
                        key={String(e.id ?? idx)}
                        className="rounded-xl border p-3 flex items-start justify-between gap-2"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <div className="min-w-0">
                          <p className="font-bold truncate">{String(e.name || e.student_name || 'Lead')}</p>
                          <p className="text-[11px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                            {String(e.phone || e.mobile || e.email || '—')}
                            {e.course ? ` • ${String(e.course)}` : ''}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-black/5 dark:bg-white/10">
                          {String(e.status || 'new')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {!loading && !error && data && tab === 'payments' && (
                <div className="space-y-2">
                  {data.payments.length === 0 ? (
                    <EmptyState icon={<CreditCard className="w-5 h-5" />} label="No SaaS subscription payments recorded yet." />
                  ) : (
                    data.payments.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-xl border p-3 flex items-center justify-between gap-2"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <div className="min-w-0">
                          <p className="font-extrabold tabular-nums">
                            ₹{p.amountInr.toLocaleString('en-IN')}{' '}
                            <span className="text-[10px] uppercase font-semibold opacity-75">
                              ({p.billingCycle})
                            </span>
                          </p>
                          <p className="text-[11px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                            Paid {new Date(p.paidAt).toLocaleDateString('en-IN')} &bull; Until{' '}
                            {new Date(p.periodEnd).toLocaleDateString('en-IN')}
                            {p.upiReference ? ` • Ref: ${p.upiReference}` : ''}
                          </p>
                        </div>
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--fernly-accent-soft)',
                            color: 'var(--fernly-accent-text)',
                          }}
                        >
                          Paid
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function EmptyState({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div
      className="rounded-2xl border border-dashed py-10 px-4 text-center space-y-2"
      style={{
        borderColor: 'var(--fernly-border)',
        color: 'var(--fernly-text-muted)',
      }}
    >
      <div className="flex justify-center opacity-60">{icon}</div>
      <p className="text-xs font-semibold">{label}</p>
    </div>
  );
}

function UserListSection({
  users,
  icon,
  emptyLabel,
}: {
  users: InspectUser[];
  icon: React.ReactNode;
  emptyLabel: string;
}) {
  if (users.length === 0) {
    return <EmptyState icon={icon} label={emptyLabel} />;
  }
  return (
    <div className="space-y-2">
      {users.map((u) => (
        <div
          key={u.id}
          className="rounded-xl border p-3 flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--fernly-canvas)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="min-w-0">
            <p className="font-bold truncate">{u.name || u.email}</p>
            <p className="text-[11px] font-mono truncate" style={{ color: 'var(--fernly-text-muted)' }}>
              {u.email}
              {u.studentCode ? ` • ${u.studentCode}` : ''}
              {u.teacherCode ? ` • ${u.teacherCode}` : ''}
              {u.batch ? ` • ${u.batch}` : ''}
            </p>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
              (u.status || '').toLowerCase() === 'active'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
            }`}
          >
            {u.status || 'active'}
          </span>
        </div>
      ))}
    </div>
  );
}
