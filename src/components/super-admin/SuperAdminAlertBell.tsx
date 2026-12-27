'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Building2,
  Check,
  CheckCheck,
  CreditCard,
  Database,
  Globe,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AcademyRecord } from '@/lib/academiesStore';

type AlertCategory = 'all' | 'renewals' | 'quotas' | 'system';

interface SuperAdminAlertItem {
  id: string;
  category: Exclude<AlertCategory, 'all'>;
  tone: 'warning' | 'info' | 'success';
  title: string;
  description: string;
  meta: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface SuperAdminNotifPrefs {
  renewalAlerts: boolean;
  quotaWarnings: boolean;
  onboardingPayments: boolean;
  securityAudit: boolean;
}

const DEFAULT_SA_PREFS: SuperAdminNotifPrefs = {
  renewalAlerts: true,
  quotaWarnings: true,
  onboardingPayments: true,
  securityAudit: true,
};

const READ_STORAGE_KEY = 'sys_sa_read_alert_ids';
export const SA_NOTIF_PREFS_STORAGE_KEY = 'sys_super_admin_notif_prefs';
export const SA_NOTIF_PREFS_EVENT = 'sys-sa-notif-prefs-updated';

interface SuperAdminAlertBellProps {
  academies: AcademyRecord[];
  storageMode: 'postgres' | 'private-storage';
  onOpenPlansBilling: () => void;
  onInspectAcademy: (academyId: string) => void;
  onOpenAuditLogs: () => void;
}

function readPrefs(): SuperAdminNotifPrefs {
  if (typeof window === 'undefined') return DEFAULT_SA_PREFS;
  try {
    const raw = window.localStorage.getItem(SA_NOTIF_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_SA_PREFS;
    return { ...DEFAULT_SA_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SA_PREFS;
  }
}

export default function SuperAdminAlertBell({
  academies,
  storageMode,
  onOpenPlansBilling,
  onInspectAcademy,
  onOpenAuditLogs,
}: SuperAdminAlertBellProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<AlertCategory>('all');
  const [readIds, setReadIds] = useState<string[]>([]);
  const [prefs, setPrefs] = useState<SuperAdminNotifPrefs>(DEFAULT_SA_PREFS);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPrefs(readPrefs());
    try {
      const savedRead = window.localStorage.getItem(READ_STORAGE_KEY);
      if (savedRead) {
        const parsed = JSON.parse(savedRead);
        if (Array.isArray(parsed)) setReadIds(parsed.map(String));
      }
    } catch {
      // ignore malformed storage
    }

    const onPrefsUpdate = () => setPrefs(readPrefs());
    window.addEventListener(SA_NOTIF_PREFS_EVENT, onPrefsUpdate);
    return () => window.removeEventListener(SA_NOTIF_PREFS_EVENT, onPrefsUpdate);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const alerts = useMemo<SuperAdminAlertItem[]>(() => {
    const list: SuperAdminAlertItem[] = [];
    const now = Date.now();
    const dayMs = 86_400_000;

    if (prefs.renewalAlerts) {
      for (const a of academies) {
        if (a.status === 'paused') {
          list.push({
            id: `paused:${a.id}`,
            category: 'renewals',
            tone: 'warning',
            title: `${a.name} is paused`,
            description: 'Portal access is suspended until subscription renewal is recorded.',
            meta: `Plan: ${a.plan.toUpperCase()}`,
            actionLabel: 'Renew / Extend',
            onAction: () => {
              setOpen(false);
              onOpenPlansBilling();
            },
          });
        } else if (a.status === 'trial') {
          list.push({
            id: `trial:${a.id}`,
            category: 'renewals',
            tone: 'info',
            title: `${a.name} is on trial`,
            description: 'Follow up with the academy owner to convert to a paid plan.',
            meta: `Owner: ${a.ownerEmail}`,
            actionLabel: 'Open Billing',
            onAction: () => {
              setOpen(false);
              onOpenPlansBilling();
            },
          });
        }

        if (a.subscriptionEndsAt) {
          const endsAt = Date.parse(a.subscriptionEndsAt);
          if (Number.isFinite(endsAt)) {
            const daysLeft = Math.ceil((endsAt - now) / dayMs);
            if (daysLeft <= 0) {
              list.push({
                id: `expired:${a.id}:${a.subscriptionEndsAt}`,
                category: 'renewals',
                tone: 'warning',
                title: `${a.name} subscription expired`,
                description: `Ended ${Math.abs(daysLeft)} day(s) ago. Record UPI payment to extend access.`,
                meta: 'Renewal overdue',
                actionLabel: 'Mark Paid',
                onAction: () => {
                  setOpen(false);
                  onOpenPlansBilling();
                },
              });
            } else if (daysLeft <= 7) {
              list.push({
                id: `expiring:${a.id}:${a.subscriptionEndsAt}`,
                category: 'renewals',
                tone: 'warning',
                title: `${a.name} renews in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`,
                description: 'Share your platform UPI QR reminder before the grace period starts.',
                meta: 'Renewal due soon',
                actionLabel: 'Open Billing',
                onAction: () => {
                  setOpen(false);
                  onOpenPlansBilling();
                },
              });
            }
          }
        }
      }
    }

    if (prefs.quotaWarnings) {
      for (const a of academies) {
        if (!a.ownerEmail?.trim()) {
          list.push({
            id: `no-owner:${a.id}`,
            category: 'quotas',
            tone: 'warning',
            title: `${a.name} missing owner email`,
            description: 'Add an owner email so the academy admin can sign in and receive alerts.',
            meta: `/${a.slug}`,
            actionLabel: 'Inspect Center',
            onAction: () => {
              setOpen(false);
              onInspectAcademy(a.id);
            },
          });
        }
        if (!a.upiId?.trim() && a.slug !== 'fuzion-academy') {
          list.push({
            id: `no-upi:${a.id}`,
            category: 'quotas',
            tone: 'info',
            title: `${a.name} has no fee UPI configured`,
            description: 'Adding the center UPI ID enables direct 0%-commission fee collection.',
            meta: `Limit: ${a.studentLimit} stu • ${a.teacherLimit ?? 10} tch`,
            actionLabel: 'Inspect Center',
            onAction: () => {
              setOpen(false);
              onInspectAcademy(a.id);
            },
          });
        }
      }
    }

    if (prefs.onboardingPayments) {
      const recent = academies
        .filter((a) => {
          const created = Date.parse(a.createdAt || '');
          return Number.isFinite(created) && now - created <= 7 * dayMs;
        })
        .slice(0, 3);
      for (const a of recent) {
        list.push({
          id: `new:${a.id}`,
          category: 'system',
          tone: 'success',
          title: `New center onboarded: ${a.name}`,
          description: `Live at /c/${a.slug} and ${a.slug.replace(/-academy$/, '')}.shineyourskill.com`,
          meta: `Plan: ${a.plan.toUpperCase()}`,
          actionLabel: 'Inspect',
          onAction: () => {
            setOpen(false);
            onInspectAcademy(a.id);
          },
        });
      }
    }

    if (prefs.securityAudit) {
      list.push({
        id: `storage:${storageMode}`,
        category: 'system',
        tone: storageMode === 'postgres' ? 'success' : 'warning',
        title:
          storageMode === 'postgres'
            ? 'Supabase Postgres & RLS Active'
            : 'Private Storage Fallback Active',
        description:
          storageMode === 'postgres'
            ? 'Row-level isolation is enforcing strict data separation across all coaching centers.'
            : 'Run the multi-tenant SQL migration in Supabase to switch fully to Postgres tables.',
        meta: 'Platform Security',
        actionLabel: 'Audit Logs',
        onAction: () => {
          setOpen(false);
          onOpenAuditLogs();
        },
      });
    }

    return list;
  }, [academies, onInspectAcademy, onOpenAuditLogs, onOpenPlansBilling, prefs, storageMode]);

  const unreadCount = useMemo(
    () => alerts.filter((a) => !readIds.includes(a.id)).length,
    [alerts, readIds]
  );

  const visibleAlerts = useMemo(
    () => (filter === 'all' ? alerts : alerts.filter((a) => a.category === filter)),
    [alerts, filter]
  );

  const handleMarkAllRead = () => {
    const next = Array.from(new Set([...readIds, ...alerts.map((a) => a.id)]));
    setReadIds(next);
    try {
      window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Platform Alerts & Renewals"
        aria-expanded={open}
        className="relative p-2 rounded-full border transition-colors hover:opacity-90 cursor-pointer"
        style={{
          backgroundColor: 'var(--fernly-canvas)',
          borderColor: 'var(--fernly-border)',
          color: 'var(--fernly-text)',
        }}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-extrabold text-white flex items-center justify-center shadow-sm"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2.5 w-[330px] sm:w-[375px] rounded-2xl border shadow-2xl overflow-hidden z-50"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
            color: 'var(--fernly-text)',
          }}
        >
          {/* Header */}
          <div
            className="px-4 py-3.5 text-white flex items-center justify-between gap-3"
            style={{
              background:
                'linear-gradient(135deg, var(--fernly-accent, #18224D) 0%, #111524 100%)',
            }}
          >
            <div className="min-w-0">
              <p className="text-sm font-extrabold truncate">Platform Alerts &amp; Renewals</p>
              <p className="text-[11px] text-white/75">
                {unreadCount > 0
                  ? `${unreadCount} unread SaaS owner alert${unreadCount === 1 ? '' : 's'}`
                  : 'All platform alerts reviewed'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-bold transition-colors cursor-pointer"
                >
                  <CheckCheck className="w-3 h-3" />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close alerts"
                className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filter Pills */}
          <div
            className="px-3 py-2.5 border-b flex items-center gap-1.5 overflow-x-auto"
            style={{ borderColor: 'var(--fernly-border)' }}
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'renewals', label: 'Renewals' },
                { id: 'quotas', label: 'Setup & Quotas' },
                { id: 'system', label: 'System' },
              ] as const
            ).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors shrink-0 cursor-pointer border"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--fernly-accent)',
                          borderColor: 'var(--fernly-accent)',
                          color: '#FFFFFF',
                        }
                      : {
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }
                  }
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Alerts List */}
          <div className="max-h-[340px] overflow-y-auto divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
            {visibleAlerts.length === 0 ? (
              <div className="px-4 py-10 text-center space-y-2">
                <Check className="w-6 h-6 mx-auto" style={{ color: 'var(--fernly-accent)' }} />
                <p className="text-xs font-bold">No alerts in this category</p>
                <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                  Adjust operational alert toggles anytime in Settings → Notifications.
                </p>
              </div>
            ) : (
              visibleAlerts.map((item) => {
                const isRead = readIds.includes(item.id);
                const Icon =
                  item.category === 'renewals'
                    ? CreditCard
                    : item.category === 'quotas'
                      ? item.tone === 'warning'
                        ? AlertTriangle
                        : Building2
                      : item.id.startsWith('storage:')
                        ? Database
                        : ShieldCheck;

                const dotColor =
                  item.tone === 'warning'
                    ? '#D97706'
                    : item.tone === 'success'
                      ? '#10B981'
                      : '#1D4ED8';

                return (
                  <div
                    key={item.id}
                    className="px-4 py-3 space-y-1.5 transition-colors"
                    style={{
                      backgroundColor: isRead ? 'transparent' : 'var(--fernly-accent-soft)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 text-white"
                          style={{ backgroundColor: dotColor }}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold leading-snug">{item.title}</p>
                          <p
                            className="text-[11px] leading-relaxed mt-0.5"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            {item.description}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pl-9 pt-0.5">
                      <span
                        className="text-[10px] font-semibold truncate"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {item.meta}
                      </span>
                      {item.actionLabel && item.onAction && (
                        <button
                          type="button"
                          onClick={item.onAction}
                          className="inline-flex items-center gap-0.5 text-[11px] font-bold hover:underline shrink-0 cursor-pointer"
                          style={{ color: 'var(--fernly-accent-text)' }}
                        >
                          <span>{item.actionLabel}</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div
            className="px-4 py-2.5 border-t flex items-center justify-between text-[11px]"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text-muted)',
            }}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Globe className="w-3.5 h-3.5" />
              shineyourskill.com
            </span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAuditLogs();
              }}
              className="font-bold hover:underline cursor-pointer"
              style={{ color: 'var(--fernly-accent-text)' }}
            >
              View Audit Logs
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
