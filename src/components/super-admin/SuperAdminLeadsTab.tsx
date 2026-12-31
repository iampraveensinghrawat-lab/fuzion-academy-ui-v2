'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import toast, { Toaster } from 'react-hot-toast';
import {
  ArrowRightCircle,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Flame,
  IndianRupee,
  LayoutGrid,
  List,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Send,
  Snowflake,
  Sparkles,
  StickyNote,
  ThermometerSun,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useModalEscape } from '@/lib/useModalEscape';
import SuperAdminLeadImportModal from './SuperAdminLeadImportModal';
import {
  LEAD_WHATSAPP_TEMPLATES,
  SAAS_LEAD_LOST_REASONS,
  SAAS_LEAD_NICHES,
  SAAS_LEAD_SOURCES,
  SAAS_LEAD_STAGES,
  SAAS_LEAD_TEMPERATURES,
  SAAS_PLAN_MRR_MAP,
  buildLeadWhatsAppUrl,
  formatFollowUpRelative,
  formatMrrInr,
  getFollowUpBucket,
  getPlanDisplayName,
  getStageLabel,
  isValidLeadPhone,
  normalizeLeadPhoneDigits,
  type FollowUpBucket,
  type LeadWhatsAppTemplateKey,
  type SaasLeadActivityRecord,
  type SaasLeadActivityType,
  type SaasLeadRecord,
  type SaasLeadStage,
  type SaasLeadTemperature,
  type SaasLeadsSummary,
} from '@/lib/saasLeadsUtils';

export interface SuperAdminLeadsTabProps {
  onConvertToCenter: (lead: SaasLeadRecord) => void;
  onSummaryChange?: (summary: SaasLeadsSummary) => void;
}

type ViewMode = 'kanban' | 'list';
type FollowUpFilter = 'all' | 'overdue' | 'today' | 'upcoming';

interface LeadFormState {
  id?: string;
  ownerName: string;
  coachingName: string;
  phone: string;
  email: string;
  city: string;
  niche: string;
  estimatedStudents: string;
  estimatedTeachers: string;
  studentSizeLabel: string;
  source: string;
  stage: SaasLeadStage;
  temperature: SaasLeadTemperature;
  targetPlan: string;
  expectedMrrInr: string;
  nextFollowupAt: string;
  demoScheduledAt: string;
  lostReason: string;
  notes: string;
}

const EMPTY_SUMMARY: SaasLeadsSummary = {
  totalActive: 0,
  overdueCount: 0,
  dueTodayCount: 0,
  demosScheduledCount: 0,
  pipelineMrrInr: 0,
  wonThisMonthCount: 0,
  conversionRatePct: 0,
};

const STUDENT_SIZE_OPTIONS = [
  'Under 100 students',
  '100–300 students',
  '300–500 students',
  '500+ / Multi-Branch',
];

const PLAN_OPTIONS = [
  { code: 'starter', label: 'Starter', mrr: SAAS_PLAN_MRR_MAP.starter ?? 1499 },
  { code: 'pro', label: 'Pro Plan', mrr: SAAS_PLAN_MRR_MAP.pro ?? 2999 },
  { code: 'whitelabel', label: 'White-Label', mrr: SAAS_PLAN_MRR_MAP.whitelabel ?? 5999 },
  { code: 'flagship', label: 'Flagship', mrr: SAAS_PLAN_MRR_MAP.flagship ?? 0 },
];

const LOG_ACTIVITY_TYPES: Array<{
  value: 'call' | 'whatsapp' | 'demo' | 'note';
  label: string;
}> = [
  { value: 'call', label: 'Call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'demo', label: 'Demo' },
  { value: 'note', label: 'Note' },
];

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function fromDatetimeLocalValue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function addDaysIso(days: number): string {
  const target = new Date();
  target.setDate(target.getDate() + days);
  target.setHours(11, 0, 0, 0);
  return target.toISOString();
}

function formatActivityTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function getStageMeta(stage: SaasLeadStage) {
  return SAAS_LEAD_STAGES.find((s) => s.value === stage) ?? SAAS_LEAD_STAGES[0];
}

function getTempMeta(temp: SaasLeadTemperature) {
  return SAAS_LEAD_TEMPERATURES.find((t) => t.value === temp) ?? SAAS_LEAD_TEMPERATURES[1];
}

function followUpBadgeClasses(bucket: FollowUpBucket): string {
  if (bucket === 'overdue') {
    return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60';
  }
  if (bucket === 'today') {
    return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60';
  }
  if (bucket === 'upcoming') {
    return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700';
}

function activityIcon(type: SaasLeadActivityType) {
  switch (type) {
    case 'call':
      return <PhoneCall className="w-3.5 h-3.5" />;
    case 'whatsapp':
      return <MessageCircle className="w-3.5 h-3.5" />;
    case 'demo':
      return <Calendar className="w-3.5 h-3.5" />;
    case 'stage_change':
      return <TrendingUp className="w-3.5 h-3.5" />;
    case 'system':
      return <Sparkles className="w-3.5 h-3.5" />;
    case 'note':
    default:
      return <StickyNote className="w-3.5 h-3.5" />;
  }
}

function tempIcon(temp: SaasLeadTemperature) {
  if (temp === 'hot') return <Flame className="w-3 h-3" />;
  if (temp === 'warm') return <ThermometerSun className="w-3 h-3" />;
  return <Snowflake className="w-3 h-3" />;
}

function createEmptyForm(): LeadFormState {
  const defaultMrr = SAAS_PLAN_MRR_MAP.pro ?? 2999;
  return {
    ownerName: '',
    coachingName: '',
    phone: '',
    email: '',
    city: '',
    niche: SAAS_LEAD_NICHES[0] ?? 'Spoken English & IELTS',
    estimatedStudents: '',
    estimatedTeachers: '',
    studentSizeLabel: '100–300 students',
    source: SAAS_LEAD_SOURCES[0] ?? 'Website Demo',
    stage: 'new',
    temperature: 'warm',
    targetPlan: 'pro',
    expectedMrrInr: String(defaultMrr),
    nextFollowupAt: toDatetimeLocalValue(addDaysIso(1)),
    demoScheduledAt: '',
    lostReason: '',
    notes: '',
  };
}

function leadToForm(lead: SaasLeadRecord): LeadFormState {
  return {
    id: lead.id,
    ownerName: lead.ownerName,
    coachingName: lead.coachingName,
    phone: lead.phone,
    email: lead.email || '',
    city: lead.city || '',
    niche: lead.niche || '',
    estimatedStudents: lead.estimatedStudents != null ? String(lead.estimatedStudents) : '',
    estimatedTeachers: lead.estimatedTeachers != null ? String(lead.estimatedTeachers) : '',
    studentSizeLabel: lead.studentSizeLabel || '',
    source: lead.source || 'Other',
    stage: lead.stage,
    temperature: lead.temperature,
    targetPlan: lead.targetPlan || 'pro',
    expectedMrrInr: String(lead.expectedMrrInr ?? 0),
    nextFollowupAt: toDatetimeLocalValue(lead.nextFollowupAt),
    demoScheduledAt: toDatetimeLocalValue(lead.demoScheduledAt),
    lostReason: lead.lostReason || '',
    notes: lead.notes || '',
  };
}

export default function SuperAdminLeadsTab({
  onConvertToCenter,
  onSummaryChange,
}: SuperAdminLeadsTabProps) {
  const [mounted, setMounted] = useState(false);
  const [leads, setLeads] = useState<SaasLeadRecord[]>([]);
  const [summary, setSummary] = useState<SaasLeadsSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('kanban');
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | SaasLeadStage>('all');
  const [tempFilter, setTempFilter] = useState<'all' | SaasLeadTemperature>('all');
  const [followUpFilter, setFollowUpFilter] = useState<FollowUpFilter>('all');

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [form, setForm] = useState<LeadFormState>(() => createEmptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);

  // Detail & Activity Drawer
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [activities, setActivities] = useState<SaasLeadActivityRecord[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [customFollowUpInput, setCustomFollowUpInput] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingLead, setDeletingLead] = useState(false);

  // Log Activity Form
  const [activityType, setActivityType] = useState<'call' | 'whatsapp' | 'demo' | 'note'>('call');
  const [activitySummary, setActivitySummary] = useState('');
  const [activityNextFollowUp, setActivityNextFollowUp] = useState('');
  const [loggingActivity, setLoggingActivity] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const selectedLead = useMemo(
    () => (selectedLeadId ? leads.find((l) => l.id === selectedLeadId) ?? null : null),
    [leads, selectedLeadId]
  );

  // Close overlays via Escape
  useModalEscape(modalOpen, () => {
    if (!savingForm) setModalOpen(false);
  });
  useModalEscape(Boolean(selectedLeadId) && !modalOpen && !importModalOpen, () => {
    setSelectedLeadId(null);
    setConfirmDeleteId(null);
  });

  // Body scroll lock while modal or drawer is open
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!modalOpen && !selectedLeadId) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [modalOpen, selectedLeadId]);

  const fetchLeads = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/super-admin/leads?t=${Date.now()}`, {
          credentials: 'include',
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data?.error || 'Could not load coaching leads.');
          return;
        }
        const nextLeads = Array.isArray(data.leads) ? (data.leads as SaasLeadRecord[]) : [];
        const nextSummary = (data.summary as SaasLeadsSummary) || EMPTY_SUMMARY;
        setLeads(nextLeads);
        setSummary(nextSummary);
        onSummaryChange?.(nextSummary);
      } catch {
        setError('Network error while loading coaching leads.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onSummaryChange]
  );

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const fetchActivities = useCallback(async (leadId: string) => {
    setLoadingActivities(true);
    try {
      const res = await fetch(
        `/api/super-admin/leads/${encodeURIComponent(leadId)}/activities?t=${Date.now()}`,
        {
          credentials: 'include',
          cache: 'no-store',
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActivities([]);
        return;
      }
      setActivities(
        Array.isArray(data.activities) ? (data.activities as SaasLeadActivityRecord[]) : []
      );
    } catch {
      setActivities([]);
    } finally {
      setLoadingActivities(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedLeadId) {
      setActivities([]);
      setConfirmDeleteId(null);
      return;
    }
    const lead = leads.find((l) => l.id === selectedLeadId);
    setCustomFollowUpInput(toDatetimeLocalValue(lead?.nextFollowupAt));
    setActivitySummary('');
    setActivityNextFollowUp('');
    fetchActivities(selectedLeadId);
  }, [selectedLeadId, fetchActivities]); // eslint-disable-line react-hooks/exhaustive-deps

  const patchLead = useCallback(
    async (
      id: string,
      patch: Record<string, unknown>,
      successMsg?: string
    ): Promise<SaasLeadRecord | null> => {
      setMutatingId(id);
      try {
        const res = await fetch('/api/super-admin/leads', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ id, ...patch }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.lead) {
          toast.error(data?.error || 'Could not update lead.');
          return null;
        }
        await fetchLeads(true);
        if (selectedLeadId === id) {
          fetchActivities(id);
        }
        if (successMsg) toast.success(successMsg);
        return data.lead as SaasLeadRecord;
      } catch {
        toast.error('Network error while updating lead.');
        return null;
      } finally {
        setMutatingId(null);
      }
    },
    [fetchLeads, fetchActivities, selectedLeadId]
  );

  const logActivityQuick = useCallback(
    async (
      leadId: string,
      type: 'call' | 'whatsapp' | 'demo' | 'note',
      summaryText: string,
      nextFollowupAt?: string | null
    ): Promise<boolean> => {
      try {
        const body: Record<string, unknown> = { type, summary: summaryText };
        if (nextFollowupAt !== undefined) {
          body.nextFollowupAt = nextFollowupAt;
        }
        const res = await fetch(
          `/api/super-admin/leads/${encodeURIComponent(leadId)}/activities`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(body),
          }
        );
        if (!res.ok) return false;
        if (selectedLeadId === leadId) {
          fetchActivities(leadId);
        }
        if (nextFollowupAt !== undefined) {
          fetchLeads(true);
        }
        return true;
      } catch {
        return false;
      }
    },
    [selectedLeadId, fetchActivities, fetchLeads]
  );

  const handleOpenWhatsAppTemplate = (lead: SaasLeadRecord, key: LeadWhatsAppTemplateKey) => {
    const url = buildLeadWhatsAppUrl(lead, key);
    const meta = LEAD_WHATSAPP_TEMPLATES.find((t) => t.key === key);
    window.open(url, '_blank', 'noopener,noreferrer');
    logActivityQuick(
      lead.id,
      'whatsapp',
      `Sent WhatsApp template: ${meta?.label ?? key}`
    ).then((ok) => {
      if (ok) toast.success(`WhatsApp opened & logged (${meta?.label ?? key})`);
    });
  };

  const handleOpenAddModal = () => {
    setForm(createEmptyForm());
    setFormError(null);
    setModalOpen(true);
  };

  const handleOpenEditModal = (lead: SaasLeadRecord) => {
    setForm(leadToForm(lead));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.ownerName.trim() || !form.coachingName.trim()) {
      setFormError('Owner Name and Coaching Name are required.');
      return;
    }
    if (!isValidLeadPhone(form.phone)) {
      setFormError('Please enter a valid 10–15 digit phone / WhatsApp number.');
      return;
    }

    const payload: Record<string, unknown> = {
      ownerName: form.ownerName.trim(),
      coachingName: form.coachingName.trim(),
      phone: form.phone.trim(),
      email: form.email.trim() || null,
      city: form.city.trim() || null,
      niche: form.niche.trim() || null,
      estimatedStudents: form.estimatedStudents ? Number(form.estimatedStudents) : null,
      estimatedTeachers: form.estimatedTeachers ? Number(form.estimatedTeachers) : null,
      studentSizeLabel: form.studentSizeLabel.trim() || null,
      source: form.source.trim() || 'Other',
      stage: form.stage,
      temperature: form.temperature,
      targetPlan: form.targetPlan,
      expectedMrrInr: Math.max(0, Number(form.expectedMrrInr) || 0),
      nextFollowupAt: fromDatetimeLocalValue(form.nextFollowupAt),
      demoScheduledAt: fromDatetimeLocalValue(form.demoScheduledAt),
      lostReason: form.stage === 'lost' ? form.lostReason.trim() || null : null,
      notes: form.notes.trim() || null,
    };

    setSavingForm(true);
    try {
      const isEdit = Boolean(form.id);
      const res = await fetch('/api/super-admin/leads', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(isEdit ? { id: form.id, ...payload } : payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data?.error || 'Could not save lead.');
        return;
      }
      setModalOpen(false);
      await fetchLeads(true);
      if (isEdit && selectedLeadId === form.id) {
        fetchActivities(form.id!);
        setCustomFollowUpInput(form.nextFollowupAt);
      }
      toast.success(isEdit ? 'Lead updated' : 'Lead added to pipeline');
    } catch {
      setFormError('Network error while saving lead.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleDeleteLead = async (leadId: string) => {
    setDeletingLead(true);
    try {
      const res = await fetch(`/api/super-admin/leads?id=${encodeURIComponent(leadId)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || 'Could not delete lead.');
        return;
      }
      setSelectedLeadId(null);
      setConfirmDeleteId(null);
      await fetchLeads(true);
      toast.success('Lead deleted');
    } catch {
      toast.error('Network error deleting lead.');
    } finally {
      setDeletingLead(false);
    }
  };

  const handleLogActivitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead) return;
    if (!activitySummary.trim()) {
      toast.error('Please enter an activity summary.');
      return;
    }
    setLoggingActivity(true);
    try {
      const nextIso = activityNextFollowUp
        ? fromDatetimeLocalValue(activityNextFollowUp)
        : undefined;
      const ok = await logActivityQuick(
        selectedLead.id,
        activityType,
        activitySummary.trim(),
        nextIso
      );
      if (!ok) {
        toast.error('Could not log activity.');
        return;
      }
      setActivitySummary('');
      if (activityNextFollowUp) {
        setCustomFollowUpInput(activityNextFollowUp);
        setActivityNextFollowUp('');
      }
      toast.success('Activity logged');
    } finally {
      setLoggingActivity(false);
    }
  };

  const handleSnooze = (lead: SaasLeadRecord, days: number) => {
    const nextIso = addDaysIso(days);
    patchLead(
      lead.id,
      { nextFollowupAt: nextIso },
      `Snoozed ${lead.coachingName} by +${days}d`
    ).then((updated) => {
      if (updated && selectedLeadId === lead.id) {
        setCustomFollowUpInput(toDatetimeLocalValue(updated.nextFollowupAt));
      }
    });
  };

  const priorityLeads = useMemo(() => {
    const items = leads
      .map((lead) => ({
        lead,
        bucket: getFollowUpBucket(lead.nextFollowupAt, lead.stage),
      }))
      .filter((item) => item.bucket === 'overdue' || item.bucket === 'today');

    items.sort((a, b) => {
      if (a.bucket !== b.bucket) return a.bucket === 'overdue' ? -1 : 1;
      const ta = a.lead.nextFollowupAt ? new Date(a.lead.nextFollowupAt).getTime() : 0;
      const tb = b.lead.nextFollowupAt ? new Date(b.lead.nextFollowupAt).getTime() : 0;
      return ta - tb;
    });
    return items;
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (stageFilter !== 'all' && lead.stage !== stageFilter) return false;
      if (tempFilter !== 'all' && lead.temperature !== tempFilter) return false;
      if (followUpFilter !== 'all') {
        const bucket = getFollowUpBucket(lead.nextFollowupAt, lead.stage);
        if (bucket !== followUpFilter) return false;
      }
      if (!q) return true;
      return (
        lead.coachingName.toLowerCase().includes(q) ||
        lead.ownerName.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        (lead.email || '').toLowerCase().includes(q) ||
        (lead.city || '').toLowerCase().includes(q) ||
        (lead.niche || '').toLowerCase().includes(q) ||
        lead.source.toLowerCase().includes(q)
      );
    });
  }, [leads, searchQuery, stageFilter, tempFilter, followUpFilter]);

  const leadsByStage = useMemo(() => {
    const map: Record<SaasLeadStage, SaasLeadRecord[]> = {
      new: [],
      contacted: [],
      demo_scheduled: [],
      proposal_sent: [],
      negotiation: [],
      won: [],
      lost: [],
    };
    for (const lead of filteredLeads) {
      map[lead.stage]?.push(lead);
    }
    return map;
  }, [filteredLeads]);

  const dueTotal = summary.overdueCount + summary.dueTodayCount;

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--fernly-canvas)',
    borderColor: 'var(--fernly-border)',
    color: 'var(--fernly-text)',
  };

  return (
    <div className="space-y-5">
      <Toaster position="bottom-right" containerStyle={{ zIndex: 1100 }} />

      {/* Top 5 KPI Strip */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-3.5">
        <div
          className="liquid-glass-surface rounded-3xl border p-4 sm:p-5 flex flex-col justify-between gap-2.5"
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
              Active Leads
            </span>
            <Users className="w-4 h-4 shrink-0" style={{ color: 'var(--fernly-accent-text)' }} />
          </div>
          <div>
            <p
              className="text-2xl sm:text-3xl font-extrabold tabular-nums"
              style={{ color: 'var(--fernly-text)' }}
            >
              {loading ? '—' : summary.totalActive}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
              Open coaching prospects
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            setFollowUpFilter((prev) =>
              prev === 'overdue' ? 'today' : prev === 'today' ? 'all' : 'overdue'
            )
          }
          className="liquid-glass-surface rounded-3xl border p-4 sm:p-5 text-left flex flex-col justify-between gap-2.5 transition-transform hover:-translate-y-0.5 cursor-pointer"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor:
              summary.overdueCount > 0 ? 'rgba(225, 29, 72, 0.35)' : 'var(--fernly-border)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              Overdue / Today
            </span>
            <Clock
              className={`w-4 h-4 shrink-0 ${
                summary.overdueCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
              }`}
            />
          </div>
          <div>
            <p
              className={`text-2xl sm:text-3xl font-extrabold tabular-nums ${
                summary.overdueCount > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : dueTotal > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : ''
              }`}
              style={dueTotal === 0 ? { color: 'var(--fernly-text)' } : undefined}
            >
              {loading ? '—' : dueTotal}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
              {summary.overdueCount} overdue · {summary.dueTodayCount} today
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStageFilter((prev) => (prev === 'demo_scheduled' ? 'all' : 'demo_scheduled'))}
          className="liquid-glass-surface rounded-3xl border p-4 sm:p-5 text-left flex flex-col justify-between gap-2.5 transition-transform hover:-translate-y-0.5 cursor-pointer"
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
              Demos Scheduled
            </span>
            <CalendarClock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <p
              className="text-2xl sm:text-3xl font-extrabold tabular-nums"
              style={{ color: 'var(--fernly-text)' }}
            >
              {loading ? '—' : summary.demosScheduledCount}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
              Upcoming walkthroughs
            </p>
          </div>
        </button>

        <div
          className="rounded-3xl p-4 sm:p-5 text-white flex flex-col justify-between gap-2.5 shadow-sm"
          style={{
            background:
              'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #082F1E) 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/85">
              Pipeline MRR
            </span>
            <IndianRupee className="w-4 h-4 shrink-0 text-white/90" />
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-extrabold tabular-nums">
              {loading ? '—' : formatMrrInr(summary.pipelineMrrInr)}
            </p>
            <p className="text-[11px] mt-0.5 text-white/80">
              Potential monthly recurring
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setStageFilter((prev) => (prev === 'won' ? 'all' : 'won'))}
          className="col-span-2 md:col-span-1 liquid-glass-surface rounded-3xl border p-4 sm:p-5 text-left flex flex-col justify-between gap-2.5 transition-transform hover:-translate-y-0.5 cursor-pointer"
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
              Won This Month
            </span>
            <UserCheck className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <p
                className="text-2xl sm:text-3xl font-extrabold tabular-nums"
                style={{ color: 'var(--fernly-text)' }}
              >
                {loading ? '—' : summary.wonThisMonthCount}
              </p>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60 tabular-nums">
                {summary.conversionRatePct}% conv
              </span>
            </div>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
              Converted coaching centers
            </p>
          </div>
        </button>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200 px-4 py-3 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Pinned Today's Follow-Ups & Overdue Priority Strip */}
      {!loading && priorityLeads.length > 0 && (
        <section
          className="liquid-glass-surface rounded-3xl border p-4 sm:p-5 space-y-3"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--fernly-text)' }}>
                Today&apos;s Follow-Ups &amp; Overdue
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60 tabular-nums">
                {priorityLeads.length}
              </span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
              Action high-priority callbacks first
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-2.5">
            {priorityLeads.slice(0, 6).map(({ lead, bucket }) => {
              const isOverdue = bucket === 'overdue';
              const busy = mutatingId === lead.id;
              const digits = normalizeLeadPhoneDigits(lead.phone);
              return (
                <div
                  key={lead.id}
                  className={`rounded-2xl border p-3.5 flex flex-col gap-2.5 transition-colors ${
                    isOverdue
                      ? 'border-rose-200 bg-rose-50/60 dark:border-rose-800/60 dark:bg-rose-950/25'
                      : 'border-amber-200 bg-amber-50/60 dark:border-amber-800/60 dark:bg-amber-950/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedLeadId(lead.id)}
                        className="text-xs font-extrabold truncate block hover:underline text-left cursor-pointer"
                        style={{ color: 'var(--fernly-text)' }}
                      >
                        {lead.coachingName}
                      </button>
                      <p
                        className="text-[11px] truncate"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {lead.ownerName}
                        {lead.city ? ` · ${lead.city}` : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${followUpBadgeClasses(
                        bucket
                      )}`}
                    >
                      <Clock className="w-3 h-3" />
                      {formatFollowUpRelative(lead.nextFollowupAt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <a
                      href={`tel:+${digits}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      <Phone className="w-3 h-3" />
                      Call
                    </a>
                    <button
                      type="button"
                      onClick={() => handleOpenWhatsAppTemplate(lead, 'followup_nudge')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 text-[11px] font-bold hover:opacity-85 cursor-pointer"
                    >
                      <MessageCircle className="w-3 h-3" />
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSnooze(lead, 1)}
                      className="px-2 py-1 rounded-full border text-[10px] font-bold hover:opacity-80 cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text-muted)',
                      }}
                    >
                      +1d
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSnooze(lead, 3)}
                      className="px-2 py-1 rounded-full border text-[10px] font-bold hover:opacity-80 cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text-muted)',
                      }}
                    >
                      +3d
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedLeadId(lead.id)}
                      className="ml-auto px-2.5 py-1 rounded-full text-[11px] font-bold hover:underline cursor-pointer"
                      style={{ color: 'var(--fernly-accent-text)' }}
                    >
                      Open
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Toolbar */}
      <section
        className="liquid-glass-surface rounded-3xl border p-3.5 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          {/* View Toggle */}
          <div
            className="inline-flex rounded-full p-0.5 border shrink-0"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer"
              style={{
                backgroundColor: viewMode === 'kanban' ? 'var(--fernly-accent)' : 'transparent',
                color: viewMode === 'kanban' ? '#FFFFFF' : 'var(--fernly-text-muted)',
              }}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer"
              style={{
                backgroundColor: viewMode === 'list' ? 'var(--fernly-accent)' : 'transparent',
                color: viewMode === 'list' ? '#FFFFFF' : 'var(--fernly-text-muted)',
              }}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
          </div>

          {/* Search */}
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--fernly-text-muted)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search institute, owner, phone, city..."
              className="w-full rounded-full border pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
              style={inputStyle}
            />
          </div>

          {/* Stage Filter */}
          <select
            aria-label="Filter by stage"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'all' | SaasLeadStage)}
            className="rounded-full border px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
            style={inputStyle}
          >
            <option value="all">All Stages</option>
            {SAAS_LEAD_STAGES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          {/* Temperature Filter */}
          <select
            aria-label="Filter by temperature"
            value={tempFilter}
            onChange={(e) => setTempFilter(e.target.value as 'all' | SaasLeadTemperature)}
            className="rounded-full border px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
            style={inputStyle}
          >
            <option value="all">All Temps</option>
            {SAAS_LEAD_TEMPERATURES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          {/* Follow-Up Filter */}
          <select
            aria-label="Filter by follow-up"
            value={followUpFilter}
            onChange={(e) => setFollowUpFilter(e.target.value as FollowUpFilter)}
            className="rounded-full border px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
            style={inputStyle}
          >
            <option value="all">All Follow-Ups</option>
            <option value="overdue">Overdue</option>
            <option value="today">Due Today</option>
            <option value="upcoming">Upcoming</option>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fetchLeads()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold hover:opacity-85 cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Import Excel</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Add Lead</span>
          </button>
        </div>
      </section>

      {/* Main Content: Skeleton / Empty / Kanban / List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-3xl border p-4 space-y-3 animate-pulse"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="h-4 w-28 rounded-full bg-slate-200 dark:bg-white/10" />
              <div className="h-24 rounded-2xl bg-slate-100 dark:bg-white/5" />
              <div className="h-24 rounded-2xl bg-slate-100 dark:bg-white/5" />
            </div>
          ))}
        </div>
      ) : leads.length === 0 ? (
        <div
          className="liquid-glass-surface rounded-3xl border p-12 text-center space-y-3"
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
            <Users className="w-6 h-6" />
          </div>
          <h3 className="text-base font-extrabold" style={{ color: 'var(--fernly-text)' }}>
            No coaching leads yet
          </h3>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--fernly-text-muted)' }}>
            Leads from the public /demo page appear here automatically, or add your first coaching-owner prospect manually.
          </p>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Add First Lead</span>
          </button>
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="overflow-x-auto pb-3 -mx-1 px-1">
          <div className="flex gap-3.5 min-w-max items-start">
            {SAAS_LEAD_STAGES.map((stageMeta) => {
              const colLeads = leadsByStage[stageMeta.value] || [];
              const colMrr = colLeads.reduce((sum, l) => sum + (l.expectedMrrInr || 0), 0);
              return (
                <div
                  key={stageMeta.value}
                  className="w-[290px] sm:w-[304px] shrink-0 rounded-3xl border flex flex-col max-h-[calc(100vh-220px)] min-h-[300px]"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div
                    className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
                    style={{ borderColor: 'var(--fernly-border)' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${stageMeta.dotClass}`} />
                      <h3
                        className="text-xs font-extrabold truncate"
                        style={{ color: 'var(--fernly-text)' }}
                      >
                        {stageMeta.label}
                      </h3>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums"
                        style={{
                          backgroundColor: 'var(--fernly-surface)',
                          color: 'var(--fernly-text-muted)',
                        }}
                      >
                        {colLeads.length}
                      </span>
                    </div>
                    <span
                      className="text-[10px] font-bold tabular-nums shrink-0"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      {formatMrrInr(colMrr)}
                    </span>
                  </div>

                  <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                    {colLeads.length === 0 ? (
                      <div
                        className="rounded-2xl border border-dashed py-8 px-3 text-center text-[11px]"
                        style={{
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }}
                      >
                        No leads in {stageMeta.shortLabel}
                      </div>
                    ) : (
                      colLeads.map((lead) => {
                        const tempMeta = getTempMeta(lead.temperature);
                        const bucket = getFollowUpBucket(lead.nextFollowupAt, lead.stage);
                        const busy = mutatingId === lead.id;
                        return (
                          <div
                            key={lead.id}
                            className="liquid-glass-surface rounded-2xl border p-3.5 space-y-2.5 shadow-2xs transition-colors hover:border-[var(--fernly-accent)]"
                            style={{
                              backgroundColor: 'var(--fernly-surface)',
                              borderColor: 'var(--fernly-border)',
                            }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedLeadId(lead.id)}
                                className="min-w-0 text-left cursor-pointer group"
                              >
                                <p
                                  className="text-xs font-extrabold truncate group-hover:underline"
                                  style={{ color: 'var(--fernly-text)' }}
                                >
                                  {lead.coachingName}
                                </p>
                                <p
                                  className="text-[11px] truncate"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  {lead.ownerName}
                                </p>
                              </button>
                              <span
                                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${tempMeta.badgeClass}`}
                              >
                                {tempIcon(lead.temperature)}
                                {tempMeta.label}
                              </span>
                            </div>

                            <div
                              className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px]"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              {lead.city && (
                                <span className="inline-flex items-center gap-0.5 truncate max-w-[130px]">
                                  <MapPin className="w-3 h-3 shrink-0" />
                                  {lead.city}
                                </span>
                              )}
                              {(lead.studentSizeLabel || lead.estimatedStudents) && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Users className="w-3 h-3 shrink-0" />
                                  {lead.studentSizeLabel || `${lead.estimatedStudents} stu`}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-xs font-extrabold tabular-nums"
                                style={{ color: 'var(--fernly-accent-text)' }}
                              >
                                {formatMrrInr(lead.expectedMrrInr)}
                                <span
                                  className="text-[10px] font-semibold"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  /mo
                                </span>
                              </span>
                              {lead.convertedAcademyId ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Converted ✓
                                </span>
                              ) : lead.nextFollowupAt && lead.stage !== 'won' && lead.stage !== 'lost' ? (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${followUpBadgeClasses(
                                    bucket
                                  )}`}
                                >
                                  <Clock className="w-2.5 h-2.5" />
                                  {formatFollowUpRelative(lead.nextFollowupAt)}
                                </span>
                              ) : null}
                            </div>

                            <div
                              className="pt-2 border-t flex items-center gap-1.5"
                              style={{ borderColor: 'var(--fernly-border)' }}
                            >
                              <button
                                type="button"
                                onClick={() => handleOpenWhatsAppTemplate(lead, 'followup_nudge')}
                                title="Send WhatsApp nudge"
                                aria-label={`WhatsApp ${lead.ownerName}`}
                                className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 hover:opacity-85 cursor-pointer shrink-0"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                              <select
                                aria-label={`Move ${lead.coachingName} stage`}
                                disabled={busy}
                                value={lead.stage}
                                onChange={(e) =>
                                  patchLead(
                                    lead.id,
                                    { stage: e.target.value as SaasLeadStage },
                                    `Moved to ${getStageLabel(e.target.value as SaasLeadStage)}`
                                  )
                                }
                                className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-[10px] font-bold focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)] disabled:opacity-50"
                                style={inputStyle}
                              >
                                {SAAS_LEAD_STAGES.map((s) => (
                                  <option key={s.value} value={s.value}>
                                    {s.shortLabel}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* List / Table View */
        <section
          className="liquid-glass-surface rounded-3xl border overflow-hidden shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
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
                  <th className="py-3 px-4">Owner &amp; Coaching</th>
                  <th className="py-3 px-4">City / Niche</th>
                  <th className="py-3 px-4">Stage</th>
                  <th className="py-3 px-4">Temp</th>
                  <th className="py-3 px-4">Next Follow-Up</th>
                  <th className="py-3 px-4">Expected MRR</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-12 text-center"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      No leads match your current filters.
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => {
                    const stageMeta = getStageMeta(lead.stage);
                    const tempMeta = getTempMeta(lead.temperature);
                    const bucket = getFollowUpBucket(lead.nextFollowupAt, lead.stage);
                    return (
                      <tr
                        key={lead.id}
                        className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                        style={{ borderColor: 'var(--fernly-border)' }}
                      >
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => setSelectedLeadId(lead.id)}
                            className="text-left group cursor-pointer"
                          >
                            <p
                              className="font-extrabold group-hover:underline"
                              style={{ color: 'var(--fernly-text)' }}
                            >
                              {lead.coachingName}
                            </p>
                            <p
                              className="text-[11px]"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              {lead.ownerName} · {lead.phone}
                            </p>
                          </button>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold" style={{ color: 'var(--fernly-text)' }}>
                            {lead.city || '—'}
                          </p>
                          <p
                            className="text-[11px] truncate max-w-[180px]"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            {lead.niche || lead.studentSizeLabel || '—'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${stageMeta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${stageMeta.dotClass}`} />
                            {stageMeta.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${tempMeta.badgeClass}`}
                          >
                            {tempIcon(lead.temperature)}
                            {tempMeta.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {lead.stage === 'won' || lead.stage === 'lost' ? (
                            <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                              Closed
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${followUpBadgeClasses(
                                bucket
                              )}`}
                            >
                              <Clock className="w-3 h-3" />
                              {formatFollowUpRelative(lead.nextFollowupAt)}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                          <span
                            className="font-extrabold"
                            style={{ color: 'var(--fernly-accent-text)' }}
                          >
                            {formatMrrInr(lead.expectedMrrInr)}
                          </span>
                          <span
                            className="text-[10px]"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            /mo
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenWhatsAppTemplate(lead, 'followup_nudge')}
                              title="Send WhatsApp"
                              aria-label={`WhatsApp ${lead.ownerName}`}
                              className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 hover:opacity-85 cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedLeadId(lead.id)}
                              className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold hover:opacity-85 cursor-pointer"
                              style={{
                                backgroundColor: 'var(--fernly-canvas)',
                                borderColor: 'var(--fernly-border)',
                                color: 'var(--fernly-text)',
                              }}
                            >
                              Open
                            </button>
                            {lead.convertedAcademyId ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60">
                                <Check className="w-3.5 h-3.5" />
                                Converted ✓
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onConvertToCenter(lead)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white hover:opacity-90 cursor-pointer"
                                style={{ backgroundColor: 'var(--fernly-accent)' }}
                              >
                                <ArrowRightCircle className="w-3.5 h-3.5" />
                                Convert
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
      )}

      {/* Add / Edit Lead Modal (Portal z-[999]) */}
      {mounted &&
        modalOpen &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget && !savingForm) setModalOpen(false);
            }}
            className="fixed inset-0 z-[999] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleSaveForm}
              className="liquid-glass-surface w-full max-w-2xl max-h-[90vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <div
                className="px-6 py-4 border-b flex items-center justify-between gap-3 shrink-0"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div>
                  <h2 className="text-base font-extrabold">
                    {form.id ? 'Edit Coaching Lead' : 'Add New Coaching Lead'}
                  </h2>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Track coaching-owner enquiries, target plans, and follow-up schedules.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close modal"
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
                  <label className="space-y-1">
                    <span className="font-bold">Owner Name *</span>
                    <input
                      type="text"
                      required
                      value={form.ownerName}
                      onChange={(e) => setForm((p) => ({ ...p, ownerName: e.target.value }))}
                      placeholder="e.g. Rajeshwari Kulkarni"
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Coaching Name *</span>
                    <input
                      type="text"
                      required
                      value={form.coachingName}
                      onChange={(e) => setForm((p) => ({ ...p, coachingName: e.target.value }))}
                      placeholder="e.g. Sunrise Spoken English"
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Phone / WhatsApp *</span>
                    <input
                      type="tel"
                      required
                      value={form.phone}
                      onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="+91 98XXX XXXXX"
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Email</span>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="owner@institute.in"
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">City</span>
                    <input
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                      placeholder="e.g. Pune, Noida, Jaipur"
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Niche</span>
                    <select
                      value={form.niche}
                      onChange={(e) => setForm((p) => ({ ...p, niche: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    >
                      <option value="">Select niche</option>
                      {SAAS_LEAD_NICHES.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold">Approx Students</span>
                    <input
                      type="number"
                      min={0}
                      value={form.estimatedStudents}
                      onChange={(e) => setForm((p) => ({ ...p, estimatedStudents: e.target.value }))}
                      placeholder="150"
                      className="w-full rounded-xl border px-3 py-2.5 tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Approx Teachers</span>
                    <input
                      type="number"
                      min={0}
                      value={form.estimatedTeachers}
                      onChange={(e) => setForm((p) => ({ ...p, estimatedTeachers: e.target.value }))}
                      placeholder="8"
                      className="w-full rounded-xl border px-3 py-2.5 tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Size Label</span>
                    <select
                      value={form.studentSizeLabel}
                      onChange={(e) => setForm((p) => ({ ...p, studentSizeLabel: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    >
                      <option value="">Not specified</option>
                      {STUDENT_SIZE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold">Source</span>
                    <select
                      value={form.source}
                      onChange={(e) => setForm((p) => ({ ...p, source: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    >
                      {SAAS_LEAD_SOURCES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Stage</span>
                    <select
                      value={form.stage}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, stage: e.target.value as SaasLeadStage }))
                      }
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    >
                      {SAAS_LEAD_STAGES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Temperature</span>
                    <select
                      value={form.temperature}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          temperature: e.target.value as SaasLeadTemperature,
                        }))
                      }
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    >
                      {SAAS_LEAD_TEMPERATURES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold">Target Plan</span>
                    <select
                      value={form.targetPlan}
                      onChange={(e) => {
                        const planCode = e.target.value;
                        const defaultMrr = SAAS_PLAN_MRR_MAP[planCode] ?? 0;
                        setForm((p) => ({
                          ...p,
                          targetPlan: planCode,
                          expectedMrrInr: String(defaultMrr),
                        }));
                      }}
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    >
                      {PLAN_OPTIONS.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.label} ({formatMrrInr(p.mrr)}/mo)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Expected MRR (₹/mo)</span>
                    <input
                      type="number"
                      min={0}
                      value={form.expectedMrrInr}
                      onChange={(e) => setForm((p) => ({ ...p, expectedMrrInr: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Next Follow-Up</span>
                    <input
                      type="datetime-local"
                      value={form.nextFollowupAt}
                      onChange={(e) => setForm((p) => ({ ...p, nextFollowupAt: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Demo Date</span>
                    <input
                      type="datetime-local"
                      value={form.demoScheduledAt}
                      onChange={(e) => setForm((p) => ({ ...p, demoScheduledAt: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                  </label>
                </div>

                {form.stage === 'lost' && (
                  <label className="block space-y-1">
                    <span className="font-bold text-rose-600 dark:text-rose-400">Lost Reason</span>
                    <select
                      value={form.lostReason}
                      onChange={(e) => setForm((p) => ({ ...p, lostReason: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-rose-500"
                      style={inputStyle}
                    >
                      <option value="">Select reason</option>
                      {SAAS_LEAD_LOST_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="block space-y-1">
                  <span className="font-bold">Notes</span>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Key requirements, current software, decision timeline..."
                    className="w-full rounded-xl border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)] resize-none"
                    style={inputStyle}
                  />
                </label>
              </div>

              <div
                className="px-6 py-4 border-t flex items-center justify-end gap-2.5 shrink-0"
                style={{
                  borderColor: 'var(--fernly-border)',
                  backgroundColor: 'var(--fernly-canvas)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={savingForm}
                  className="px-4 py-2 rounded-full text-xs font-bold hover:opacity-80 cursor-pointer disabled:opacity-50"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  {savingForm && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{form.id ? 'Save Changes' : 'Add Lead'}</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Lead Detail, WhatsApp Templates & Activity Timeline Drawer (Portal z-[999]) */}
      {mounted &&
        selectedLead &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedLeadId(null);
                setConfirmDeleteId(null);
              }
            }}
            className="fixed inset-0 z-[999] bg-black/55 backdrop-blur-xs flex justify-end"
          >
            <aside
              className="liquid-glass-surface w-full max-w-xl h-full border-l shadow-2xl flex flex-col"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              {/* Drawer Header */}
              <div
                className="px-5 py-4 border-b space-y-3 shrink-0"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold truncate">
                      {selectedLead.coachingName}
                    </h2>
                    <p className="text-xs truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                      {selectedLead.ownerName} · {getPlanDisplayName(selectedLead.targetPlan)} (
                      {formatMrrInr(selectedLead.expectedMrrInr)}/mo)
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(selectedLead)}
                      title="Edit lead"
                      aria-label="Edit lead"
                      className="p-2 rounded-full border hover:opacity-80 cursor-pointer"
                      style={{
                        borderColor: 'var(--fernly-border)',
                        backgroundColor: 'var(--fernly-canvas)',
                      }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === selectedLead.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingLead}
                          onClick={() => handleDeleteLead(selectedLead.id)}
                          className="px-2.5 py-1.5 rounded-full bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                        >
                          {deletingLead ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-full border text-[10px] font-bold cursor-pointer"
                          style={{ borderColor: 'var(--fernly-border)' }}
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedLead.id)}
                        title="Delete lead"
                        aria-label="Delete lead"
                        className="p-2 rounded-full border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-800/60 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLeadId(null);
                        setConfirmDeleteId(null);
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
                </div>

                {/* Contact Info Pills */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <a
                    href={`tel:+${normalizeLeadPhoneDigits(selectedLead.phone)}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold hover:opacity-80"
                    style={inputStyle}
                  >
                    <Phone className="w-3 h-3" />
                    {selectedLead.phone}
                  </a>
                  {selectedLead.email && (
                    <a
                      href={`mailto:${selectedLead.email}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold hover:opacity-80 truncate max-w-[230px]"
                      style={inputStyle}
                    >
                      <Mail className="w-3 h-3 shrink-0" />
                      <span className="truncate">{selectedLead.email}</span>
                    </a>
                  )}
                  {selectedLead.city && (
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border"
                      style={inputStyle}
                    >
                      <MapPin className="w-3 h-3" />
                      {selectedLead.city}
                    </span>
                  )}
                </div>

                {/* Stage & Temperature Switcher + Convert CTA */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Lead stage"
                    disabled={mutatingId === selectedLead.id}
                    value={selectedLead.stage}
                    onChange={(e) =>
                      patchLead(
                        selectedLead.id,
                        { stage: e.target.value as SaasLeadStage },
                        `Stage changed to ${getStageLabel(e.target.value as SaasLeadStage)}`
                      )
                    }
                    className="rounded-full border px-3 py-1.5 text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                    style={inputStyle}
                  >
                    {SAAS_LEAD_STAGES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Lead temperature"
                    disabled={mutatingId === selectedLead.id}
                    value={selectedLead.temperature}
                    onChange={(e) =>
                      patchLead(
                        selectedLead.id,
                        { temperature: e.target.value as SaasLeadTemperature },
                        `Temperature updated`
                      )
                    }
                    className="rounded-full border px-3 py-1.5 text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                    style={inputStyle}
                  >
                    {SAAS_LEAD_TEMPERATURES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>

                  {selectedLead.convertedAcademyId ? (
                    <span className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Converted ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLeadId(null);
                        onConvertToCenter(selectedLead);
                      }}
                      className="ml-auto inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-extrabold text-white shadow-sm hover:opacity-95 cursor-pointer"
                      style={{ backgroundColor: 'var(--fernly-accent)' }}
                    >
                      <ArrowRightCircle className="w-3.5 h-3.5" />
                      Convert to Coaching Center
                    </button>
                  )}
                </div>
              </div>

              {/* Drawer Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 text-xs">
                {/* Meta snapshot */}
                {(selectedLead.niche ||
                  selectedLead.studentSizeLabel ||
                  selectedLead.notes ||
                  selectedLead.demoScheduledAt ||
                  selectedLead.lostReason) && (
                  <div
                    className="rounded-2xl border p-3.5 space-y-2"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                      <span>
                        <strong style={{ color: 'var(--fernly-text)' }}>Source:</strong>{' '}
                        <span style={{ color: 'var(--fernly-text-muted)' }}>
                          {selectedLead.source}
                        </span>
                      </span>
                      {selectedLead.niche && (
                        <span>
                          <strong style={{ color: 'var(--fernly-text)' }}>Niche:</strong>{' '}
                          <span style={{ color: 'var(--fernly-text-muted)' }}>
                            {selectedLead.niche}
                          </span>
                        </span>
                      )}
                      {(selectedLead.studentSizeLabel || selectedLead.estimatedStudents) && (
                        <span>
                          <strong style={{ color: 'var(--fernly-text)' }}>Size:</strong>{' '}
                          <span style={{ color: 'var(--fernly-text-muted)' }}>
                            {selectedLead.studentSizeLabel || `${selectedLead.estimatedStudents} students`}
                            {selectedLead.estimatedTeachers ? ` · ${selectedLead.estimatedTeachers} teachers` : ''}
                          </span>
                        </span>
                      )}
                    </div>
                    {selectedLead.demoScheduledAt && (
                      <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        Demo Scheduled: {formatActivityTimestamp(selectedLead.demoScheduledAt)}
                      </p>
                    )}
                    {selectedLead.lostReason && (
                      <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        Lost Reason: {selectedLead.lostReason}
                      </p>
                    )}
                    {selectedLead.notes && (
                      <p
                        className="text-[11px] whitespace-pre-wrap leading-relaxed"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {selectedLead.notes}
                      </p>
                    )}
                  </div>
                )}

                {/* Quick Follow-Up Rescheduler */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                      <CalendarClock
                        className="w-3.5 h-3.5"
                        style={{ color: 'var(--fernly-accent-text)' }}
                      />
                      Quick Follow-Up Rescheduler
                    </h3>
                    {selectedLead.nextFollowupAt && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${followUpBadgeClasses(
                          getFollowUpBucket(selectedLead.nextFollowupAt, selectedLead.stage)
                        )}`}
                      >
                        {formatFollowUpRelative(selectedLead.nextFollowupAt)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: '+1 Day', days: 1 },
                      { label: '+3 Days', days: 3 },
                      { label: '+1 Week', days: 7 },
                    ].map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        disabled={mutatingId === selectedLead.id}
                        onClick={() => handleSnooze(selectedLead, opt.days)}
                        className="px-3 py-1.5 rounded-full border text-[11px] font-bold hover:opacity-80 cursor-pointer disabled:opacity-50"
                        style={inputStyle}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="datetime-local"
                      value={customFollowUpInput}
                      onChange={(e) => setCustomFollowUpInput(e.target.value)}
                      className="flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                      style={inputStyle}
                    />
                    <button
                      type="button"
                      disabled={mutatingId === selectedLead.id}
                      onClick={() => {
                        const iso = fromDatetimeLocalValue(customFollowUpInput);
                        patchLead(
                          selectedLead.id,
                          { nextFollowupAt: iso },
                          iso ? 'Follow-up rescheduled' : 'Follow-up cleared'
                        );
                      }}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50 shrink-0"
                      style={{ backgroundColor: 'var(--fernly-accent)' }}
                    >
                      Save
                    </button>
                  </div>
                </section>

                {/* 5 1-Tap WhatsApp Outreach Templates */}
                <section className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    1-Tap WhatsApp Templates
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {LEAD_WHATSAPP_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.key}
                        type="button"
                        onClick={() => handleOpenWhatsAppTemplate(selectedLead, tpl.key)}
                        className="rounded-2xl border p-3 text-left transition-colors hover:border-emerald-400 dark:hover:border-emerald-600 cursor-pointer flex items-start justify-between gap-2"
                        style={inputStyle}
                      >
                        <div className="min-w-0">
                          <p
                            className="text-xs font-bold truncate"
                            style={{ color: 'var(--fernly-text)' }}
                          >
                            {tpl.label}
                          </p>
                          <p
                            className="text-[10px] mt-0.5 line-clamp-2"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            {tpl.shortDesc}
                          </p>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                      </button>
                    ))}
                  </div>
                </section>

                {/* Log Activity Form */}
                <section className="space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <MessageSquare
                      className="w-3.5 h-3.5"
                      style={{ color: 'var(--fernly-accent-text)' }}
                    />
                    Log Activity
                  </h3>
                  <form
                    onSubmit={handleLogActivitySubmit}
                    className="rounded-2xl border p-3.5 space-y-3"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex flex-wrap gap-1.5">
                      {LOG_ACTIVITY_TYPES.map((t) => {
                        const active = activityType === t.value;
                        return (
                          <button
                            key={t.value}
                            type="button"
                            onClick={() => setActivityType(t.value)}
                            className="px-3 py-1 rounded-full border text-[11px] font-bold cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active
                                ? 'var(--fernly-accent)'
                                : 'var(--fernly-surface)',
                              borderColor: active
                                ? 'var(--fernly-accent)'
                                : 'var(--fernly-border)',
                              color: active ? '#FFFFFF' : 'var(--fernly-text-muted)',
                            }}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                    </div>

                    <textarea
                      rows={2}
                      required
                      value={activitySummary}
                      onChange={(e) => setActivitySummary(e.target.value)}
                      placeholder="What happened on the call, demo, or message?"
                      className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)] resize-none"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <input
                        type="datetime-local"
                        aria-label="Update next follow-up (optional)"
                        value={activityNextFollowUp}
                        onChange={(e) => setActivityNextFollowUp(e.target.value)}
                        className="flex-1 rounded-xl border px-3 py-2 text-[11px] focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                        style={{
                          backgroundColor: 'var(--fernly-surface)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                      />
                      <button
                        type="submit"
                        disabled={loggingActivity}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-60 shrink-0"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        {loggingActivity ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Log Activity
                      </button>
                    </div>
                  </form>
                </section>

                {/* Activity Timeline */}
                <section className="space-y-2.5 pb-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" style={{ color: 'var(--fernly-text-muted)' }} />
                    Activity Timeline
                  </h3>
                  {loadingActivities ? (
                    <div className="flex items-center gap-2 text-xs py-4" style={{ color: 'var(--fernly-text-muted)' }}>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Loading timeline...
                    </div>
                  ) : activities.length === 0 ? (
                    <p
                      className="rounded-2xl border border-dashed py-6 px-4 text-center text-[11px]"
                      style={{
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text-muted)',
                      }}
                    >
                      No activities logged yet. Use a WhatsApp template or log your first call above.
                    </p>
                  ) : (
                    <ol className="space-y-2.5">
                      {activities.map((act) => (
                        <li
                          key={act.id}
                          className="rounded-2xl border p-3 flex items-start gap-2.5"
                          style={inputStyle}
                        >
                          <span
                            className="w-7 h-7 rounded-full border flex items-center justify-center shrink-0 mt-0.5"
                            style={{
                              backgroundColor: 'var(--fernly-surface)',
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-accent-text)',
                            }}
                          >
                            {activityIcon(act.type)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-[10px] font-extrabold uppercase tracking-wider"
                                style={{ color: 'var(--fernly-text-muted)' }}
                              >
                                {act.type.replace('_', ' ')}
                              </span>
                              <span
                                className="text-[10px] tabular-nums shrink-0"
                                style={{ color: 'var(--fernly-text-muted)' }}
                              >
                                {formatActivityTimestamp(act.createdAt)}
                              </span>
                            </div>
                            <p
                              className="text-xs mt-0.5 whitespace-pre-wrap break-words"
                              style={{ color: 'var(--fernly-text)' }}
                            >
                              {act.summary}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            </aside>
          </div>,
          document.body
        )}

      <SuperAdminLeadImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={() => {
          fetchLeads(true);
        }}
      />
    </div>
  );
}
