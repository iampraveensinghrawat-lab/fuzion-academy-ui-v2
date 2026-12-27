'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  Flame,
  MessageCircle,
  Phone,
  Plus,
  UserPlus,
  X,
} from 'lucide-react';
import type { ShellNotificationPrefItem } from '@/components/FernlyShell';
import type { TenantBrand } from '@/lib/useTenantBranding';

export const CRM_NOTIF_PREFS_STORAGE_KEY = 'sys_crm_notif_prefs';
export const CRM_NOTIF_PREFS_EVENT = 'sys-crm-notif-prefs-updated';

export const CRM_NOTIFICATION_PREFS: ShellNotificationPrefItem[] = [
  {
    key: 'hotLeadAlerts',
    title: 'Hot Lead & High-Intent Alerts',
    desc: 'Highlight AI-scored Hot leads awaiting enrollment so counselors call first.',
  },
  {
    key: 'followUpReminders',
    title: 'Follow-Up & Demo Call Reminders',
    desc: "Alert when a lead's scheduled follow-up date is overdue or due today.",
  },
  {
    key: 'newEnquiryAlerts',
    title: 'New Admissions Enquiry Alerts',
    desc: 'Notify whenever fresh uncontacted enquiries arrive in your CRM.',
  },
  {
    key: 'whatsappQueueAlerts',
    title: 'Pipeline & WhatsApp Stage Alerts',
    desc: 'Surface Interested and Counselling leads ready for WhatsApp follow-up.',
  },
];

export interface CrmAlertEnquiry {
  id: string;
  name: string;
  phone: string;
  course: string;
  source: string;
  status: string;
  staff: string;
  followUp?: string;
  aiScore: number;
  aiLabel: 'Hot' | 'Warm' | 'Cold';
  createdAt: string;
}

interface CrmAlertBellProps {
  enquiries: CrmAlertEnquiry[];
  brand: Pick<TenantBrand, 'slug' | 'name' | 'helpline' | 'helplineTel'>;
  onNavigate: (
    section: 'overview' | 'kanban' | 'database' | 'insights' | 'counselors',
    searchTerm?: string
  ) => void;
  onNewEnquiry: () => void;
}

type CrmAlertFilter = 'all' | 'hot' | 'followups' | 'new';

interface CrmAlertItem {
  id: string;
  category: 'hot' | 'followups' | 'new' | 'pipeline';
  tone: 'warning' | 'hot' | 'info' | 'success';
  title: string;
  description: string;
  meta: string;
  actionLabel: string;
  onAction: () => void;
}

interface CrmNotifPrefs {
  hotLeadAlerts: boolean;
  followUpReminders: boolean;
  newEnquiryAlerts: boolean;
  whatsappQueueAlerts: boolean;
}

const DEFAULT_CRM_PREFS: CrmNotifPrefs = {
  hotLeadAlerts: true,
  followUpReminders: true,
  newEnquiryAlerts: true,
  whatsappQueueAlerts: true,
};

function readCrmPrefs(): CrmNotifPrefs {
  if (typeof window === 'undefined') return DEFAULT_CRM_PREFS;
  try {
    const raw = window.localStorage.getItem(CRM_NOTIF_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_CRM_PREFS;
    return { ...DEFAULT_CRM_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CRM_PREFS;
  }
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function CrmAlertBell({
  enquiries,
  brand,
  onNavigate,
  onNewEnquiry,
}: CrmAlertBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [filter, setFilter] = useState<CrmAlertFilter>('all');
  const [prefs, setPrefs] = useState<CrmNotifPrefs>(DEFAULT_CRM_PREFS);
  const [readIds, setReadIds] = useState<string[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const readStorageKey = `sys_crm_read_alert_ids:${brand.slug || 'default'}`;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    setPrefs(readCrmPrefs());
    const onPrefsUpdate = () => setPrefs(readCrmPrefs());
    window.addEventListener(CRM_NOTIF_PREFS_EVENT, onPrefsUpdate);
    return () => window.removeEventListener(CRM_NOTIF_PREFS_EVENT, onPrefsUpdate);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(readStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        setReadIds(Array.isArray(parsed) ? parsed.map(String) : []);
      } else {
        setReadIds([]);
      }
    } catch {
      setReadIds([]);
    }
  }, [readStorageKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!panelRef.current || !panelRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const persistReadIds = (ids: string[]) => {
    setReadIds(ids);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(readStorageKey, JSON.stringify(ids));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const alerts = useMemo<CrmAlertItem[]>(() => {
    const list: CrmAlertItem[] = [];
    const todayIso = getTodayIsoDate();

    if (prefs.followUpReminders) {
      const dueLeads = enquiries
        .filter((e) => {
          if (e.status === 'Enrolled') return false;
          const dateStr = (e.followUp || '').trim().slice(0, 10);
          return /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && dateStr <= todayIso;
        })
        .sort((a, b) => (a.followUp || '').localeCompare(b.followUp || ''))
        .slice(0, 8);

      for (const lead of dueLeads) {
        const dateStr = (lead.followUp || '').trim().slice(0, 10);
        const isOverdue = dateStr < todayIso;
        list.push({
          id: `followup:${lead.id}:${dateStr}`,
          category: 'followups',
          tone: 'warning',
          title: `Follow-up: ${lead.name}`,
          description: `${lead.course} • ${lead.phone}${lead.staff ? ` • Assigned: ${lead.staff}` : ''}`,
          meta: isOverdue ? 'Overdue' : 'Due Today',
          actionLabel: 'Open Pipeline',
          onAction: () => {
            setIsOpen(false);
            onNavigate('kanban', lead.name);
          },
        });
      }
    }

    if (prefs.hotLeadAlerts) {
      const hotLeads = enquiries
        .filter((e) => e.status !== 'Enrolled' && (e.aiLabel === 'Hot' || e.aiScore >= 75))
        .sort((a, b) => b.aiScore - a.aiScore)
        .slice(0, 8);

      for (const lead of hotLeads) {
        list.push({
          id: `hot:${lead.id}:${lead.aiScore}`,
          category: 'hot',
          tone: 'hot',
          title: `Hot Lead: ${lead.name}`,
          description: `${lead.course} • ${lead.phone}${lead.staff ? ` • ${lead.staff}` : ''}`,
          meta: `AI Score ${lead.aiScore}`,
          actionLabel: 'View Lead',
          onAction: () => {
            setIsOpen(false);
            onNavigate('database', lead.name);
          },
        });
      }
    }

    if (prefs.newEnquiryAlerts) {
      const freshLeads = enquiries
        .filter((e) => e.status === 'New Enquiry')
        .slice(0, 8);

      for (const lead of freshLeads) {
        list.push({
          id: `new:${lead.id}`,
          category: 'new',
          tone: 'info',
          title: `New Enquiry: ${lead.name}`,
          description: `${lead.course} • ${lead.source} • ${lead.phone}`,
          meta: lead.createdAt ? lead.createdAt.slice(0, 10) : 'Uncontacted',
          actionLabel: 'Review Lead',
          onAction: () => {
            setIsOpen(false);
            onNavigate('database', lead.name);
          },
        });
      }
    }

    if (prefs.whatsappQueueAlerts) {
      const warmPipeline = enquiries.filter(
        (e) => e.status === 'Interested' || e.status === 'Counselling'
      );
      if (warmPipeline.length > 0) {
        list.push({
          id: `wa-queue:${warmPipeline.map((l) => l.id).sort().join(',')}`,
          category: 'pipeline',
          tone: 'success',
          title: `${warmPipeline.length} lead${warmPipeline.length === 1 ? '' : 's'} ready for WhatsApp`,
          description:
            'Leads in Interested or Counselling stages can receive 1-tap demo & closing templates.',
          meta: 'WhatsApp Hub',
          actionLabel: 'WhatsApp Hub',
          onAction: () => {
            setIsOpen(false);
            onNavigate('insights');
          },
        });
      }
    }

    return list;
  }, [enquiries, onNavigate, prefs]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const unreadCount = useMemo(
    () => alerts.filter((a) => !readSet.has(a.id)).length,
    [alerts, readSet]
  );

  const visibleAlerts = useMemo(() => {
    if (filter === 'all') return alerts;
    if (filter === 'followups') {
      return alerts.filter((a) => a.category === 'followups' || a.category === 'pipeline');
    }
    return alerts.filter((a) => a.category === filter);
  }, [alerts, filter]);

  const handleMarkOneRead = (id: string) => {
    if (!readSet.has(id)) {
      persistReadIds([...readIds, id]);
    }
  };

  const handleMarkAllRead = () => {
    const next = Array.from(new Set([...readIds, ...alerts.map((a) => a.id)]));
    persistReadIds(next);
  };

  const getToneBadge = (item: CrmAlertItem) => {
    if (item.category === 'hot') {
      return {
        icon: Flame,
        badgeClass:
          'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
        label: item.meta,
      };
    }
    if (item.category === 'followups') {
      return {
        icon: CalendarClock,
        badgeClass:
          item.meta === 'Overdue'
            ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
            : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
        label: item.meta,
      };
    }
    if (item.category === 'pipeline') {
      return {
        icon: MessageCircle,
        badgeClass:
          'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
        label: item.meta,
      };
    }
    return {
      icon: UserPlus,
      badgeClass:
        'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
      label: item.meta,
    };
  };

  const panelStyle: React.CSSProperties = {
    backgroundColor: 'var(--fernly-surface, #FDFDFC)',
    borderColor: 'var(--fernly-border, #E3E7E4)',
    color: 'var(--fernly-text, #131A15)',
  };

  const panelContent = (
    <>
      {/* Header */}
      <div
        className="relative overflow-hidden text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-2 sm:gap-3 shrink-0"
        style={{
          background:
            'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #072819) 100%)',
        }}
      >
        <div className="relative z-10 min-w-0">
          <h3 className="text-[15px] font-bold tracking-tight truncate">
            CRM Lead &amp; Follow-Up Alerts
          </h3>
          <p className="text-xs text-white/80 mt-0.5">
            {unreadCount > 0
              ? `${unreadCount} unread CRM alert${unreadCount === 1 ? '' : 's'}`
              : 'All leads caught up!'}
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-1.5 shrink-0">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="text-[11px] bg-white/15 hover:bg-white/25 border border-white/20 px-2.5 py-1.5 rounded-full font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
              title="Mark all as read"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all read</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-1.5 hover:bg-white/15 rounded-full text-white/80 hover:text-white transition-colors cursor-pointer"
            aria-label="Close CRM alerts"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div
        className="px-3 py-2.5 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
        style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
      >
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'hot', label: 'Hot Leads' },
            { id: 'followups', label: 'Follow-Ups' },
            { id: 'new', label: 'New Enquiries' },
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
                      backgroundColor: 'var(--accent, #0F5132)',
                      borderColor: 'var(--accent, #0F5132)',
                      color: '#FFFFFF',
                    }
                  : {
                      backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                      borderColor: 'var(--fernly-border, #E3E7E4)',
                      color: 'var(--fernly-text-muted, #646D67)',
                    }
              }
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Alerts List */}
      <div
        className="flex-1 min-h-0 max-h-[340px] sm:max-h-[380px] overflow-y-auto divide-y"
        style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
      >
        {visibleAlerts.length === 0 ? (
          <div className="px-4 py-10 text-center space-y-2.5">
            <Check
              className="w-7 h-7 mx-auto"
              style={{ color: 'var(--fernly-accent-text, #0F5132)' }}
            />
            <p className="text-xs font-bold">No pending CRM alerts</p>
            <p
              className="text-[11px] max-w-[240px] mx-auto"
              style={{ color: 'var(--fernly-text-muted, #646D67)' }}
            >
              Adjust lead alert toggles anytime in Settings → Notifications.
            </p>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onNewEnquiry();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11px] font-bold text-white transition-opacity hover:opacity-95 cursor-pointer"
              style={{ backgroundColor: 'var(--accent, #0F5132)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log New Enquiry</span>
            </button>
          </div>
        ) : (
          visibleAlerts.map((item) => {
            const isRead = readSet.has(item.id);
            const { icon: Icon, badgeClass, label } = getToneBadge(item);
            return (
              <div
                key={item.id}
                onClick={() => handleMarkOneRead(item.id)}
                className="px-4 py-3.5 transition-colors cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                style={
                  !isRead
                    ? { backgroundColor: 'var(--fernly-accent-soft, rgba(15, 81, 50, 0.05))' }
                    : undefined
                }
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    {!isRead && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                        title="Unread"
                      />
                    )}
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${badgeClass}`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{label}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMarkOneRead(item.id);
                      item.onAction();
                    }}
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold hover:opacity-80 shrink-0 cursor-pointer"
                    style={{ color: 'var(--fernly-accent-text, #0F5132)' }}
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>

                <h4 className="text-[13px] font-bold leading-snug">{item.title}</h4>
                <p
                  className="text-xs leading-relaxed mt-0.5"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  {item.description}
                </p>
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div
        className="px-4 py-3 border-t flex items-center justify-between gap-3 text-xs shrink-0"
        style={{
          backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
          borderColor: 'var(--fernly-border, #E3E7E4)',
        }}
      >
        <span
          className="font-semibold truncate"
          style={{ color: 'var(--fernly-text-muted, #646D67)' }}
        >
          {brand.name}
        </span>
        {brand.helpline ? (
          <a
            href={brand.helplineTel || `tel:${brand.helpline}`}
            className="inline-flex items-center gap-1.5 font-bold hover:opacity-80 transition-opacity shrink-0"
            style={{ color: 'var(--fernly-accent-text, #0F5132)' }}
          >
            <Phone className="w-3.5 h-3.5" />
            <span>{brand.helpline}</span>
          </a>
        ) : (
          <span
            className="text-[11px] font-semibold shrink-0"
            style={{ color: 'var(--fernly-text-muted, #646D67)' }}
          >
            Admissions CRM
          </span>
        )}
      </div>
    </>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="CRM Lead and Follow-Up Alerts"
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
            className="absolute right-0 mt-2.5 w-[390px] max-h-[min(80vh,600px)] flex flex-col rounded-3xl shadow-2xl border overflow-hidden z-50"
            style={panelStyle}
          >
            {panelContent}
          </div>
        ))}
    </div>
  );
}
