'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import FernlyShell, { FernlyCustomNavItem } from '@/components/FernlyShell';
import CrmAlertBell, {
  CRM_NOTIFICATION_PREFS,
  CRM_NOTIF_PREFS_EVENT,
  CRM_NOTIF_PREFS_STORAGE_KEY,
} from '@/components/crm/CrmAlertBell';
import { useTenantBranding, withAcademyParam, type TenantBrand } from '@/lib/useTenantBranding';
import { useModalEscape } from '@/lib/useModalEscape';
import {
  LayoutDashboard,
  Kanban,
  Database,
  Sparkles,
  UserCog,
  Plus,
  Search,
  Phone,
  MessageCircle,
  Download,
  RefreshCw,
  Pencil,
  Trash2,
  X,
  Check,
  Copy,
  ExternalLink,
  Bot,
  Send,
  GraduationCap,
  TrendingUp,
  Clock,
  Users,
  UserCheck,
  Flame,
  Sun,
  Snowflake,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  UserPlus,
  LogOut,
  Calendar,
  ArrowRight,
  SlidersHorizontal,
} from 'lucide-react';

type CrmSection = 'overview' | 'kanban' | 'database' | 'insights' | 'counselors';

type CourseOption =
  | 'Spoken English'
  | 'Public Speaking'
  | 'Job Readiness'
  | 'IELTS Prep'
  | 'Soft Skills & Interview Prep';

type PipelineStatus =
  | 'New Enquiry'
  | 'Contacted'
  | 'Interested'
  | 'Counselling'
  | 'Enrolled';

type AiLabel = 'Hot' | 'Warm' | 'Cold';

interface CounselorInfo {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'counselor' | 'admin' | 'teacher';
}

interface CounselorRecord {
  id: string;
  name: string;
  email: string;
  phone?: string;
  createdAt: string;
}

interface EnquiryRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  course: CourseOption;
  background: string;
  source: string;
  status: PipelineStatus;
  staff: string;
  followUp?: string;
  notes?: string;
  aiScore: number;
  aiLabel: AiLabel;
  createdAt: string;
}

interface WhatsAppTemplate {
  id: string;
  title: string;
  tag: string;
  body: string;
}

interface BotChatMessage {
  id: string;
  sender: 'prospect' | 'bot';
  text: string;
  timestamp: string;
  autoLoggedLead?: {
    name: string;
    phone: string;
    course: CourseOption;
    aiLabel: AiLabel;
    aiScore: number;
  };
}

const COURSES: CourseOption[] = [
  'Spoken English',
  'Public Speaking',
  'Job Readiness',
  'IELTS Prep',
  'Soft Skills & Interview Prep',
];

const PIPELINE_STATUSES: PipelineStatus[] = [
  'New Enquiry',
  'Contacted',
  'Interested',
  'Counselling',
  'Enrolled',
];

const LEAD_SOURCES = [
  'Walk-in',
  'Phone Call',
  'WhatsApp',
  'Website Form',
  'Instagram / Meta',
  'Google Maps',
  'Student Referral',
  'AI Bot Simulator',
];

const BACKGROUND_OPTIONS = [
  'College Student',
  'Working Professional',
  'Job Seeker / Graduate',
  'Homemaker',
  'IELTS Aspirant',
  'Business Owner',
];

const BATCH_OPTIONS = [
  'B1-Evening',
  'A2-Morning',
  'B2-Advanced',
  'IELTS-Batch',
];

const CEFR_OPTIONS = [
  'A1 Beginner',
  'A2 Elementary',
  'B1 Intermediate',
  'B2 Upper-Intermediate',
  'C1 Advanced',
];

function buildInitialTemplates(brand: TenantBrand): WhatsAppTemplate[] {
  const loc = brand.location ? `, ${brand.location}` : '';
  const callNote = brand.helpline ? ` Call ${brand.helpline} anytime.` : '';
  const replyCall = brand.helpline ? ` or call ${brand.helpline}` : '';
  const locationOption = brand.location ? ` (Online or at ${brand.location})` : ' (Online or Hybrid)';
  return [
    {
      id: 'welcome',
      title: 'Welcome & Brochure',
      tag: 'First Touch',
      body: `Hello {name}! Greetings from ${brand.name}${loc}. Thank you for your enquiry about our {course} program. Our hybrid & offline batches feature small groups, daily speaking labs, and personal mentoring by {counselor}. Would you like our latest batch schedule & fee brochure?${callNote}`,
    },
    {
      id: 'demo',
      title: 'Free Demo Session',
      tag: 'Booking',
      body: `Hi {name}, this is {counselor} from ${brand.name}! We are hosting a complimentary CEFR level assessment & live {course} demo session this week${locationOption}. Can I reserve a 30-minute slot for you tomorrow at 5:00 PM or 6:30 PM?`,
    },
    {
      id: 'scholarship',
      title: 'Early-Bird Scholarship',
      tag: 'Closing',
      body: `Hello {name}! Quick update from ${brand.name}: admissions for our upcoming {course} batch are closing soon. Enroll this week to unlock our Early-Bird Scholarship & complimentary AI Speaking Lab access. Reply YES${replyCall} to lock your seat with {counselor}.`,
    },
  ];
}

function normalizePhoneDigits(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length > 10) return `91${digits.slice(-10)}`;
  return '';
}

function buildWhatsAppUrl(rawPhone: string, message?: string, fallbackWaUrl?: string): string {
  const waDigits = normalizePhoneDigits(rawPhone);
  const base = waDigits ? `https://wa.me/${waDigits}` : fallbackWaUrl || 'https://wa.me/';
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

function csvSafeCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function exportEnquiriesCsv(rows: EnquiryRecord[], brandSlug = 'academy') {
  const headers = [
    'ID',
    'Name',
    'Phone',
    'Email',
    'Course',
    'Background',
    'Source',
    'Status',
    'Counselor / Staff',
    'Follow-Up Date',
    'AI Score',
    'AI Label',
    'Notes',
    'Created At',
  ];
  const lines = [
    headers.map(csvSafeCell).join(','),
    ...rows.map((r) =>
      [
        r.id,
        r.name,
        r.phone,
        r.email || '',
        r.course,
        r.background,
        r.source,
        r.status,
        r.staff,
        r.followUp || '',
        r.aiScore,
        r.aiLabel,
        r.notes || '',
        r.createdAt,
      ]
        .map(csvSafeCell)
        .join(',')
    ),
  ];
  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  const safeSlug = brandSlug.replace(/[^a-z0-9-]+/gi, '-').toLowerCase() || 'academy';
  a.download = `${safeSlug}-crm-enquiries-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function isTodayDate(iso?: string): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function formatDisplayDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function defaultCefrForCourse(course: CourseOption): string {
  if (course === 'IELTS Prep' || course === 'Public Speaking') {
    return 'B2 Upper-Intermediate';
  }
  if (course === 'Job Readiness' || course === 'Soft Skills & Interview Prep') {
    return 'B1 Intermediate';
  }
  return 'A2 Elementary';
}

function renderTemplateText(
  template: string,
  lead: { name?: string; course?: string },
  counselorName: string
): string {
  return template
    .replace(/\{name\}/gi, lead.name?.trim() || 'Student')
    .replace(/\{course\}/gi, lead.course?.trim() || 'Spoken English')
    .replace(/\{counselor\}/gi, counselorName || 'Admissions Team');
}

function detectCourseFromText(text: string): CourseOption {
  const lower = text.toLowerCase();
  if (lower.includes('ielts')) return 'IELTS Prep';
  if (lower.includes('public speaking') || lower.includes('stage')) return 'Public Speaking';
  if (lower.includes('job') || lower.includes('placement') || lower.includes('career')) {
    return 'Job Readiness';
  }
  if (lower.includes('interview') || lower.includes('soft skill')) {
    return 'Soft Skills & Interview Prep';
  }
  return 'Spoken English';
}

function detectBackgroundFromText(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('college') || lower.includes('btech') || lower.includes('student')) {
    return 'College Student';
  }
  if (lower.includes('working') || lower.includes('office') || lower.includes('corporate') || lower.includes('manager')) {
    return 'Working Professional';
  }
  if (lower.includes('interview') || lower.includes('job') || lower.includes('fresher')) {
    return 'Job Seeker / Graduate';
  }
  if (lower.includes('ielts') || lower.includes('abroad') || lower.includes('visa')) {
    return 'IELTS Aspirant';
  }
  if (lower.includes('business')) return 'Business Owner';
  return 'College Student';
}

function extractNameFromText(text: string): string {
  const match =
    text.match(/(?:my name is|i am|i'm|this is)\s+([a-zA-Z]{2,20}(?:\s+[a-zA-Z]{2,20})?)/i);
  if (match && match[1]) {
    const candidate = match[1].trim();
    if (!/looking|interested|calling|from|for|a\s/i.test(candidate)) {
      return candidate
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    }
  }
  return 'WhatsApp Prospect';
}

function AiBadge({ label, score }: { label: AiLabel; score?: number }) {
  const styles =
    label === 'Hot'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
      : label === 'Warm'
        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
        : 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/25';

  const Icon = label === 'Hot' ? Flame : label === 'Warm' ? Sun : Snowflake;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold tabular-nums ${styles}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{label}</span>
      {typeof score === 'number' && <span className="opacity-80">&bull; {score}</span>}
    </span>
  );
}

function StatusBadge({ status }: { status: PipelineStatus }) {
  const styleMap: Record<PipelineStatus, string> = {
    'New Enquiry': 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
    Contacted: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
    Interested: 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25',
    Counselling: 'bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25',
    Enrolled: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${styleMap[status]}`}
    >
      {status}
    </span>
  );
}

export default function CrmDashboardPage() {
  const router = useRouter();

  // Auth & Bootstrapping State
  const [authChecking, setAuthChecking] = useState(true);
  const [counselor, setCounselor] = useState<CounselorInfo | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Navigation & Global Search State
  const [activeNav, setActiveNav] = useState<CrmSection>('overview');
  const [searchQuery, setSearchQuery] = useState('');

  // CRM Data State
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [counselors, setCounselors] = useState<CounselorRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Database Filters
  const [courseFilter, setCourseFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [aiFilter, setAiFilter] = useState<string>('All');

  // Drag & Drop State
  const [draggedEnquiryId, setDraggedEnquiryId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<PipelineStatus | null>(null);

  // Add / Edit Enquiry Modal
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false);
  const [editingEnquiry, setEditingEnquiry] = useState<EnquiryRecord | null>(null);
  const [enquirySaving, setEnquirySaving] = useState(false);
  const [enquiryForm, setEnquiryForm] = useState({
    name: '',
    phone: '',
    email: '',
    course: 'Spoken English' as CourseOption,
    background: 'College Student',
    source: 'Walk-in',
    status: 'New Enquiry' as PipelineStatus,
    staff: '',
    followUp: '',
    notes: '',
  });

  // Delete Enquiry Confirmation
  const [deletingEnquiryId, setDeletingEnquiryId] = useState<string | null>(null);

  // Admin Enroll as Student Modal
  const [enrollLead, setEnrollLead] = useState<EnquiryRecord | null>(null);
  const [enrollForm, setEnrollForm] = useState({
    name: '',
    email: '',
    mobile: '',
    batch: 'B1-Evening',
    cefrLevel: 'B1 Intermediate',
  });
  const [enrollingStudent, setEnrollingStudent] = useState(false);
  const [enrolledStudentIds, setEnrolledStudentIds] = useState<Record<string, boolean>>({});

  // WhatsApp Templates & Stage Dispatch Modal
  const brand = useTenantBranding();
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>(() =>
    buildInitialTemplates(brand)
  );
  const [previewLeadId, setPreviewLeadId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [dispatchStage, setDispatchStage] = useState<PipelineStatus>('New Enquiry');
  const [dispatchTemplateId, setDispatchTemplateId] = useState<string>('welcome');

  // AI Admission Bot Simulator Modal
  const [botModalOpen, setBotModalOpen] = useState(false);
  const [botInput, setBotInput] = useState('');
  const [botSending, setBotSending] = useState(false);
  const [botMessages, setBotMessages] = useState<BotChatMessage[]>([
    {
      id: 'bot-welcome',
      sender: 'bot',
      text: `Welcome to ${brand.name} AI Admissions Assistant! Type any prospect message below — if a 10-digit phone number is included, I will automatically score and log it into CRM Enquiries.`,
      timestamp: 'Ready',
    },
  ]);

  useEffect(() => {
    setTemplates(buildInitialTemplates(brand));
    setBotMessages((prev) =>
      prev.length === 1 && prev[0].id === 'bot-welcome'
        ? [
            {
              ...prev[0],
              text: `Welcome to ${brand.name} AI Admissions Assistant! Type any prospect message below — if a 10-digit phone number is included, I will automatically score and log it into CRM Enquiries.`,
            },
          ]
        : prev
    );
  }, [brand]);

  useModalEscape(
    Boolean(enquiryModalOpen || dispatchModalOpen || botModalOpen || enrollLead),
    () => {
      if (enrollLead) setEnrollLead(null);
      else if (botModalOpen) setBotModalOpen(false);
      else if (dispatchModalOpen) setDispatchModalOpen(false);
      else if (enquiryModalOpen) setEnquiryModalOpen(false);
    }
  );

  // Counselor Team Management State (Admin)
  const [newCounselorForm, setNewCounselorForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
  });
  const [creatingCounselor, setCreatingCounselor] = useState(false);
  const [deletingCounselorId, setDeletingCounselorId] = useState<string | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4200);
  }, []);

  const loadCrmData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [enqRes, counselRes] = await Promise.all([
        fetch('/api/enquiries', { credentials: 'include', cache: 'no-store' }),
        fetch('/api/crm/counselors', { credentials: 'include', cache: 'no-store' }),
      ]);

      if (enqRes.ok) {
        const enqData = await enqRes.json();
        if (Array.isArray(enqData.enquiries)) {
          setEnquiries(enqData.enquiries);
        }
      }
      if (counselRes.ok) {
        const counselData = await counselRes.json();
        if (Array.isArray(counselData.counselors)) {
          setCounselors(counselData.counselors);
        }
      }
    } catch {
      showToast('error', 'Failed to refresh CRM data.');
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  // Mount Auth Check
  useEffect(() => {
    let cancelled = false;
    async function verifySession() {
      try {
        const res = await fetch('/api/crm/auth', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        });
        if (!res.ok) {
          if (!cancelled) router.replace('/auth/crm/login');
          return;
        }
        const data = await res.json();
        if (!data?.authenticated || !data?.counselor) {
          if (!cancelled) router.replace('/auth/crm/login');
          return;
        }
        if (!cancelled) {
          setCounselor(data.counselor);
          setIsAdmin(Boolean(data.isAdmin));
          setAuthChecking(false);
          loadCrmData();
        }
      } catch {
        if (!cancelled) router.replace('/auth/crm/login');
      }
    }
    verifySession();
    return () => {
      cancelled = true;
    };
  }, [router, loadCrmData]);

  const handleSignOut = async () => {
    let fallbackSlug = '';
    try {
      fallbackSlug = window.sessionStorage.getItem('fa_active_academy_slug') || '';
    } catch {}
    const slug = brand.slug && !brand.isDefault ? brand.slug : fallbackSlug;
    try {
      await fetch('/api/crm/auth', {
        method: 'DELETE',
        credentials: 'include',
      });
    } finally {
      router.replace(withAcademyParam('/auth/crm/login', slug));
    }
  };

  // Filtered Enquiries (global search + database filters)
  const searchFilteredEnquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return enquiries;
    return enquiries.filter((e) =>
      [e.name, e.phone, e.email, e.course, e.background, e.source, e.status, e.staff]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }, [enquiries, searchQuery]);

  const databaseEnquiries = useMemo(() => {
    return searchFilteredEnquiries.filter((e) => {
      if (courseFilter !== 'All' && e.course !== courseFilter) return false;
      if (statusFilter !== 'All' && e.status !== statusFilter) return false;
      if (aiFilter !== 'All' && e.aiLabel !== aiFilter) return false;
      return true;
    });
  }, [searchFilteredEnquiries, courseFilter, statusFilter, aiFilter]);

  // KPI & Insight Calculations
  const metrics = useMemo(() => {
    const total = enquiries.length;
    const newToday = enquiries.filter((e) => isTodayDate(e.createdAt)).length;
    const pendingFollowUps = enquiries.filter(
      (e) => e.status !== 'Enrolled' && Boolean(e.followUp && e.followUp.trim())
    ).length;
    const enrolled = enquiries.filter((e) => e.status === 'Enrolled').length;
    const conversionRate = total > 0 ? Math.round((enrolled / total) * 100) : 0;

    const hotActive = enquiries.filter(
      (e) => e.aiLabel === 'Hot' && e.status !== 'Enrolled'
    );
    const hotCount = enquiries.filter((e) => e.aiLabel === 'Hot').length;
    const warmCount = enquiries.filter((e) => e.aiLabel === 'Warm').length;
    const coldCount = enquiries.filter((e) => e.aiLabel === 'Cold').length;

    const courseCounts = COURSES.map((course) => {
      const count = enquiries.filter((e) => e.course === course).length;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return { course, count, pct };
    }).sort((a, b) => b.count - a.count);

    return {
      total,
      newToday,
      pendingFollowUps,
      enrolled,
      conversionRate,
      hotActiveCount: hotActive.length,
      hotCount,
      warmCount,
      coldCount,
      topCourse: courseCounts[0]?.course || 'Spoken English',
      courseCounts,
    };
  }, [enquiries]);

  // Custom Navigation Items for FernlyShell
  const customNavItems: FernlyCustomNavItem[] = useMemo(
    () => [
      { id: 'overview', label: 'CRM Dashboard', icon: LayoutDashboard },
      {
        id: 'kanban',
        label: 'Kanban Pipeline',
        icon: Kanban,
        pill: enquiries.length > 0 ? enquiries.length : undefined,
      },
      {
        id: 'database',
        label: 'Enquiries Database',
        icon: Database,
        pill: databaseEnquiries.length > 0 ? databaseEnquiries.length : undefined,
      },
      {
        id: 'insights',
        label: 'AI Scoring & WhatsApp',
        icon: Sparkles,
        pill: metrics.hotActiveCount > 0 ? `${metrics.hotActiveCount} Hot` : undefined,
      },
      {
        id: 'counselors',
        label: 'Counselor Team',
        icon: UserCog,
        pill: counselors.length > 0 ? counselors.length : undefined,
      },
    ],
    [enquiries.length, databaseEnquiries.length, metrics.hotActiveCount, counselors.length]
  );

  // Modal Open Helpers
  const openCreateEnquiryModal = () => {
    setEditingEnquiry(null);
    setEnquiryForm({
      name: '',
      phone: '',
      email: '',
      course: 'Spoken English',
      background: 'College Student',
      source: 'Walk-in',
      status: 'New Enquiry',
      staff: counselor?.name || '',
      followUp: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    setEnquiryModalOpen(true);
  };

  const openEditEnquiryModal = (enq: EnquiryRecord) => {
    setEditingEnquiry(enq);
    setEnquiryForm({
      name: enq.name,
      phone: enq.phone,
      email: enq.email || '',
      course: enq.course,
      background: enq.background || 'College Student',
      source: enq.source || 'Walk-in',
      status: enq.status,
      staff: enq.staff || counselor?.name || '',
      followUp: enq.followUp || '',
      notes: enq.notes || '',
    });
    setEnquiryModalOpen(true);
  };

  const handleSaveEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnquirySaving(true);
    try {
      const payload = {
        ...(editingEnquiry ? { id: editingEnquiry.id } : {}),
        name: enquiryForm.name.trim(),
        phone: enquiryForm.phone.trim(),
        email: enquiryForm.email.trim() || undefined,
        course: enquiryForm.course,
        background: enquiryForm.background.trim() || 'College Student',
        source: enquiryForm.source.trim() || 'Walk-in',
        status: enquiryForm.status,
        staff: enquiryForm.staff.trim() || counselor?.name || 'Admissions Team',
        followUp: enquiryForm.followUp || undefined,
        notes: enquiryForm.notes.trim() || undefined,
      };

      const res = await fetch('/api/enquiries', {
        method: editingEnquiry ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        showToast('error', data?.error || 'Could not save enquiry.');
        return;
      }
      if (Array.isArray(data.enquiries)) {
        setEnquiries(data.enquiries);
      }
      setEnquiryModalOpen(false);
      showToast(
        'success',
        editingEnquiry ? 'Enquiry updated.' : 'New enquiry logged & AI-scored.'
      );
    } catch {
      showToast('error', 'Network error saving enquiry.');
    } finally {
      setEnquirySaving(false);
    }
  };

  const handleStatusChange = async (id: string, nextStatus: PipelineStatus) => {
    const previous = enquiries;
    setEnquiries((curr) =>
      curr.map((item) => (item.id === id ? { ...item, status: nextStatus } : item))
    );
    try {
      const res = await fetch('/api/enquiries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id, status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setEnquiries(previous);
        showToast('error', data?.error || 'Failed to move lead stage.');
        return;
      }
      if (Array.isArray(data.enquiries)) {
        setEnquiries(data.enquiries);
      }
      showToast('success', `Moved lead to ${nextStatus}.`);
    } catch {
      setEnquiries(previous);
      showToast('error', 'Network error updating pipeline stage.');
    }
  };

  const handleDeleteEnquiry = async (id: string) => {
    setDeletingEnquiryId(id);
    try {
      const res = await fetch(`/api/enquiries?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        showToast('error', data?.error || 'Failed to delete enquiry.');
        return;
      }
      if (Array.isArray(data.enquiries)) {
        setEnquiries(data.enquiries);
      } else {
        setEnquiries((curr) => curr.filter((e) => e.id !== id));
      }
      showToast('success', 'Enquiry deleted.');
    } catch {
      showToast('error', 'Network error deleting enquiry.');
    } finally {
      setDeletingEnquiryId(null);
    }
  };

  // Admin: Enroll Lead as Student -> POST /api/students
  const openEnrollStudentModal = (lead: EnquiryRecord) => {
    const digits = lead.phone.replace(/\D/g, '').slice(-10) || 'student';
    const fallbackEmail =
      lead.email && lead.email.includes('@')
        ? lead.email
        : `${lead.name.toLowerCase().replace(/[^a-z0-9]+/g, '.')}.${digits.slice(-4)}@${brand.slug}.com`;
    setEnrollLead(lead);
    setEnrollForm({
      name: lead.name,
      email: fallbackEmail,
      mobile: digits,
      batch: lead.course === 'IELTS Prep' ? 'IELTS-Batch' : 'B1-Evening',
      cefrLevel: defaultCefrForCourse(lead.course),
    });
  };

  const handleConfirmEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollLead) return;
    setEnrollingStudent(true);
    try {
      const res = await fetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: enrollForm.name.trim(),
          email: enrollForm.email.trim().toLowerCase(),
          mobile: enrollForm.mobile.trim(),
          phone: enrollForm.mobile.trim(),
          batch: enrollForm.batch,
          cefrLevel: enrollForm.cefrLevel,
          status: 'Active',
          remarks: `Enrolled via CRM (${enrollLead.course})`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        showToast('error', data?.error || 'Could not enroll student in LMS.');
        return;
      }
      setEnrolledStudentIds((prev) => ({ ...prev, [enrollLead.id]: true }));
      setEnrollLead(null);
      showToast('success', `${enrollForm.name} enrolled in ${brand.name} LMS!`);
    } catch {
      showToast('error', 'Network error enrolling student.');
    } finally {
      setEnrollingStudent(false);
    }
  };

  // Copy Helper
  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      showToast('error', 'Clipboard permission unavailable.');
    }
  };

  // AI Admission Bot Simulator handler
  const handleSendBotMessage = async (e?: React.FormEvent, presetText?: string) => {
    if (e) e.preventDefault();
    const messageText = (presetText ?? botInput).trim();
    if (!messageText || botSending) return;

    setBotSending(true);
    if (!presetText) setBotInput('');

    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: BotChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'prospect',
      text: messageText,
      timestamp: nowTime,
    };
    setBotMessages((prev) => [...prev, userMsg]);

    // Extract 10-digit Indian mobile number
    const phoneMatch = messageText.match(/(?:\+?91[\s-]?)?([6-9]\d{9})\b/);
    const detectedCourse = detectCourseFromText(messageText);
    const detectedBg = detectBackgroundFromText(messageText);
    const detectedName = extractNameFromText(messageText);

    let autoLoggedLead: BotChatMessage['autoLoggedLead'];
    let replyText = '';

    if (phoneMatch && phoneMatch[1]) {
      const mobile10 = phoneMatch[1];
      try {
        const res = await fetch('/api/enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            name: detectedName,
            phone: mobile10,
            course: detectedCourse,
            background: detectedBg,
            source: 'AI Bot Simulator',
            status: 'New Enquiry',
            staff: counselor?.name || 'AI Bot',
            followUp: new Date().toISOString().slice(0, 10),
            notes: `Auto-captured from AI Bot message: "${messageText.slice(0, 180)}"`,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success && Array.isArray(data.enquiries)) {
          setEnquiries(data.enquiries);
          const created =
            data.enquiries.find((item: EnquiryRecord) =>
              item.phone.includes(mobile10)
            ) || data.enquiries[0];
          if (created) {
            autoLoggedLead = {
              name: created.name,
              phone: created.phone,
              course: created.course,
              aiLabel: created.aiLabel,
              aiScore: created.aiScore,
            };
          }
        }
      } catch {
        // Fallback bot response even if network call fails
      }

      replyText = `Thank you, ${detectedName}! I have noted your interest in ${detectedCourse} and logged your contact (${mobile10}) with our admissions desk${brand.location ? ` at ${brand.location}` : ''}. ${counselor?.name || 'Our counselor'} will reach out shortly with batch timings & a free demo invite.${brand.helpline ? ` Helpline: ${brand.helpline}.` : ''}`;
    } else {
      replyText = `Thanks for reaching out about ${detectedCourse} at ${brand.name}! We run small-group Online${brand.location ? ` & ${brand.location}` : ''} hybrid batches with AI Speaking Lab access. Please share your 10-digit WhatsApp number so our counselor can send the fee structure and book your free demo class.`;
    }

    const botMsg: BotChatMessage = {
      id: `bot-${Date.now() + 1}`,
      sender: 'bot',
      text: replyText,
      timestamp: nowTime,
      autoLoggedLead,
    };

    setBotMessages((prev) => [...prev, botMsg]);
    setBotSending(false);
  };

  // Admin: Create / Delete Counselors
  const handleCreateCounselor = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCounselor(true);
    try {
      const res = await fetch('/api/crm/counselors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: newCounselorForm.name.trim(),
          email: newCounselorForm.email.trim(),
          password: newCounselorForm.password,
          phone: newCounselorForm.phone.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        showToast('error', data?.error || 'Could not create counselor account.');
        return;
      }
      if (Array.isArray(data.counselors)) {
        setCounselors(data.counselors);
      }
      setNewCounselorForm({ name: '', email: '', password: '', phone: '' });
      showToast('success', 'Counselor login created.');
    } catch {
      showToast('error', 'Network error creating counselor.');
    } finally {
      setCreatingCounselor(false);
    }
  };

  const handleDeleteCounselor = async (id: string) => {
    setDeletingCounselorId(id);
    try {
      const res = await fetch(`/api/crm/counselors?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        showToast('error', data?.error || 'Could not remove counselor.');
        return;
      }
      if (Array.isArray(data.counselors)) {
        setCounselors(data.counselors);
      } else {
        setCounselors((curr) => curr.filter((c) => c.id !== id));
      }
      showToast('success', 'Counselor account removed.');
    } catch {
      showToast('error', 'Network error removing counselor.');
    } finally {
      setDeletingCounselorId(null);
    }
  };

  // Preview Lead for Insights WhatsApp Templates
  const previewLead = useMemo(() => {
    return (
      enquiries.find((e) => e.id === previewLeadId) ||
      enquiries[0] || {
        id: 'sample',
        name: 'Aarav Sharma',
        phone: '9876543210',
        course: 'Spoken English' as CourseOption,
      }
    );
  }, [enquiries, previewLeadId]);

  const dispatchLeads = useMemo(() => {
    return enquiries.filter((e) => e.status === dispatchStage);
  }, [enquiries, dispatchStage]);

  const activeDispatchTemplate = useMemo(() => {
    return templates.find((t) => t.id === dispatchTemplateId) || templates[0];
  }, [templates, dispatchTemplateId]);

  if (authChecking) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-3 font-sans"
        style={{
          backgroundColor: 'var(--fernly-canvas)',
          color: 'var(--fernly-text)',
        }}
      >
        <Loader2
          className="w-7 h-7 animate-spin"
          style={{ color: 'var(--fernly-accent-text)' }}
        />
        <p className="text-sm font-medium" style={{ color: 'var(--fernly-text-muted)' }}>
          Verifying CRM Counselor Session...
        </p>
      </div>
    );
  }

  return (
    <FernlyShell
      brandSubtitle="AI CRM & Admissions"
      menuLabel="CRM Command"
      hideQuizzesItem
      searchPlaceholder="Search leads, phone, courses..."
      onSearchChange={setSearchQuery}
      customNavItems={customNavItems}
      activeCustomNavId={activeNav}
      onCustomNavSelect={(id) => setActiveNav(id as CrmSection)}
      customNotificationBell={
        <CrmAlertBell
          enquiries={enquiries}
          brand={brand}
          onNavigate={(section, searchTerm) => {
            setActiveNav(section);
            if (searchTerm !== undefined) setSearchQuery(searchTerm);
          }}
          onNewEnquiry={openCreateEnquiryModal}
        />
      }
      customNotificationPrefs={CRM_NOTIFICATION_PREFS}
      notificationStorageKey={CRM_NOTIF_PREFS_STORAGE_KEY}
      notificationUpdateEvent={CRM_NOTIF_PREFS_EVENT}
      customProfilePanel={
        <div
          className="rounded-2xl border p-6 space-y-5"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center font-extrabold text-lg shrink-0"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft)',
                  color: 'var(--fernly-accent-text)',
                }}
              >
                {(counselor?.name || 'AC')
                  .split(/\s+/)
                  .map((w) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-extrabold tracking-tight truncate">
                    {counselor?.name || 'Admissions Counselor'}
                  </h2>
                  <span
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    {isAdmin ? 'CRM Administrator' : 'Admissions Counselor'}
                  </span>
                </div>
                <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                  {counselor?.email || 'Verified CRM Session'}
                </p>
                <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                  {brand.name}
                  {brand.helpline ? ` • Helpline ${brand.helpline}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveNav('kanban')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <Kanban className="w-3.5 h-3.5" />
                <span>Kanban Pipeline</span>
              </button>
              <button
                type="button"
                onClick={openCreateEnquiryModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Enquiry</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {[
              { label: 'Total Leads', value: String(metrics.total) },
              { label: 'Hot Active', value: String(metrics.hotActiveCount) },
              { label: 'Enrolled', value: String(metrics.enrolled) },
              { label: 'Conversion Rate', value: `${metrics.conversionRate}%` },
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
                <p className="text-sm font-extrabold mt-0.5">{stat.value}</p>
              </div>
            ))}
          </div>
        </div>
      }
      customUserBadge={
        counselor
          ? {
              name: counselor.name,
              roleLabel: counselor.role,
              onLogout: handleSignOut,
            }
          : undefined
      }
      promoCard={{
        badge: counselor?.name || 'CRM Counselor',
        description: `${isAdmin ? 'Administrator' : 'Counselor'}${brand.helpline ? ` • Helpline ${brand.helpline}` : ''}`,
        ctaLabel: 'New Enquiry',
        onCtaClick: openCreateEnquiryModal,
      }}
    >
      <div className="space-y-5">
        {/* Toast Banner */}
        {toast && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
              toast.type === 'success'
                ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 rounded-lg hover:opacity-75"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Mobile Section Switcher (ensures all 5 sections are 1-tap reachable on <768px) */}
        <div className="md:hidden flex items-center gap-1.5 overflow-x-auto pb-1">
          {customNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id as CrmSection)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--fernly-accent)',
                        borderColor: 'var(--fernly-accent)',
                        color: 'var(--fernly-accent-contrast)',
                      }
                    : {
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text-muted)',
                      }
                }
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Top CRM Header & Quick Actions */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                {activeNav === 'overview' && 'CRM Admissions Overview'}
                {activeNav === 'kanban' && 'Kanban Admissions Pipeline'}
                {activeNav === 'database' && 'Enquiries Database'}
                {activeNav === 'insights' && 'AI Lead Scoring & WhatsApp Hub'}
                {activeNav === 'counselors' && 'Counselor Team & Access'}
              </h1>
              <span
                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft)',
                  borderColor: 'var(--fernly-accent-border)',
                  color: 'var(--fernly-accent-text)',
                }}
              >
                <ShieldCheck className="w-3 h-3" />
                {isAdmin ? 'Admin Access' : 'Counselor'} &bull; {counselor?.name}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <Link
                href="/admin/dashboard"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              >
                <span>← Admin Control Room</span>
              </Link>
            )}
            <button
              type="button"
              onClick={loadCrmData}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setDispatchModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <MessageCircle className="w-3.5 h-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
              <span>Stage WhatsApp Queue</span>
            </button>

            <button
              type="button"
              onClick={() => setBotModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85"
              style={{
                backgroundColor: 'var(--fernly-accent-soft)',
                borderColor: 'var(--fernly-accent-border)',
                color: 'var(--fernly-accent-text)',
              }}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>AI Bot Simulator</span>
            </button>

            <button
              type="button"
              onClick={openCreateEnquiryModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shadow-2xs transition-opacity hover:opacity-95"
              style={{
                backgroundColor: 'var(--fernly-accent)',
                color: 'var(--fernly-accent-contrast)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ New Enquiry</span>
            </button>
          </div>
        </header>

        {/* ================================================================ */}
        {/* 1. OVERVIEW TAB                                                  */}
        {/* ================================================================ */}
        {activeNav === 'overview' && (
          <div className="space-y-5">
            {/* 5 KPI Bento Cards */}
            <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
              {[
                {
                  label: 'Total Enquiries',
                  value: metrics.total,
                  sub: 'All pipeline stages',
                  icon: Users,
                  highlight: true,
                },
                {
                  label: 'New Today',
                  value: metrics.newToday,
                  sub: 'Captured today',
                  icon: Sparkles,
                },
                {
                  label: 'Pending Follow-ups',
                  value: metrics.pendingFollowUps,
                  sub: 'Active scheduled leads',
                  icon: Clock,
                },
                {
                  label: 'Enrolled',
                  value: metrics.enrolled,
                  sub: 'Confirmed admissions',
                  icon: UserCheck,
                },
                {
                  label: 'Conversion Rate',
                  value: `${metrics.conversionRate}%`,
                  sub: 'Enrolled / Total leads',
                  icon: TrendingUp,
                },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={kpi.label}
                    className="rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors"
                    style={
                      kpi.highlight
                        ? {
                            background:
                              'linear-gradient(145deg, var(--accent, #0F5132) 0%, var(--accent-dark, #082F1E) 100%)',
                            borderColor: 'var(--fernly-accent)',
                            color: '#FFFFFF',
                          }
                        : {
                            backgroundColor: 'var(--fernly-surface)',
                            borderColor: 'var(--fernly-border)',
                          }
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-semibold"
                        style={{
                          color: kpi.highlight
                            ? 'rgba(255,255,255,0.85)'
                            : 'var(--fernly-text-muted)',
                        }}
                      >
                        {kpi.label}
                      </span>
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                        style={
                          kpi.highlight
                            ? { backgroundColor: 'rgba(255,255,255,0.16)', color: '#FFFFFF' }
                            : {
                                backgroundColor: 'var(--fernly-accent-soft)',
                                color: 'var(--fernly-accent-text)',
                              }
                        }
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <p className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
                        {kpi.value}
                      </p>
                      <p
                        className="text-[11px] mt-0.5"
                        style={{
                          color: kpi.highlight
                            ? 'rgba(255,255,255,0.75)'
                            : 'var(--fernly-text-muted)',
                        }}
                      >
                        {kpi.sub}
                      </p>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Dynamic AI Lead Advisor Card */}
            <section
              className="rounded-3xl border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-accent-border)',
              }}
            >
              <div className="flex items-start gap-4">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft)',
                    color: 'var(--fernly-accent-text)',
                  }}
                >
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--fernly-accent-soft)',
                        color: 'var(--fernly-accent-text)',
                      }}
                    >
                      AI Lead Advisor
                    </span>
                    <span
                      className="text-xs font-semibold tabular-nums"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      {metrics.hotActiveCount} Hot active leads &bull; Top demand: {metrics.topCourse}
                    </span>
                  </div>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight">
                    {metrics.hotActiveCount > 0
                      ? `Prioritize ${metrics.hotActiveCount} Hot prospect${metrics.hotActiveCount === 1 ? '' : 's'} for today's demo calls`
                      : 'All Hot leads are converted or scheduled — keep nurturing Warm enquiries'}
                  </h2>
                  <p className="text-xs sm:text-sm max-w-2xl" style={{ color: 'var(--fernly-text-muted)' }}>
                    {metrics.hotActiveCount > 0
                      ? `Leads scored 75+ show high intent (Walk-in / WhatsApp / IELTS & Job Readiness). Send a Free Demo invitation via WhatsApp within 2 hours to boost conversion.`
                      : `Log walk-in or phone enquiries, or test the AI Admission Bot Simulator to auto-capture leads with instant scoring.`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAiFilter('Hot');
                    setActiveNav('database');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft)',
                    borderColor: 'var(--fernly-accent-border)',
                    color: 'var(--fernly-accent-text)',
                  }}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span className="tabular-nums">View Hot Leads ({metrics.hotCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNav('kanban')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-opacity hover:opacity-95"
                  style={{
                    backgroundColor: 'var(--fernly-accent)',
                    color: 'var(--fernly-accent-contrast)',
                  }}
                >
                  <span>Open Kanban Pipeline</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>

            {/* Recent Enquiries Table */}
            <section
              className="rounded-3xl border overflow-hidden"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div
                className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div>
                  <h3 className="text-base font-bold tracking-tight">Recent Enquiries</h3>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    Showing latest {Math.min(8, searchFilteredEnquiries.length)} of{' '}
                    <span className="tabular-nums font-semibold">
                      {searchFilteredEnquiries.length}
                    </span>{' '}
                    matching leads
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveNav('database')}
                  className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                  style={{ color: 'var(--fernly-accent-text)' }}
                >
                  <span>Open Full Database</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {searchFilteredEnquiries.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-sm font-semibold">No enquiries found yet</p>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    Add a walk-in/phone enquiry or run the AI Bot Simulator to create one.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateEnquiryModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--fernly-accent)',
                      color: 'var(--fernly-accent-contrast)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add First Enquiry</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr
                        className="border-b text-[11px] uppercase tracking-wider"
                        style={{
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }}
                      >
                        <th className="py-3 px-4 font-semibold">Prospect</th>
                        <th className="py-3 px-4 font-semibold">Course</th>
                        <th className="py-3 px-4 font-semibold">AI Score</th>
                        <th className="py-3 px-4 font-semibold">Stage</th>
                        <th className="py-3 px-4 font-semibold">Follow-Up</th>
                        <th className="py-3 px-4 font-semibold">Staff</th>
                        <th className="py-3 px-4 font-semibold text-right">Quick Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                      {searchFilteredEnquiries.slice(0, 8).map((enq) => (
                        <tr
                          key={enq.id}
                          className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                          style={{ borderColor: 'var(--fernly-border)' }}
                        >
                          <td className="py-3 px-4">
                            <p className="font-semibold text-sm">{enq.name}</p>
                            <p
                              className="text-[11px] tabular-nums"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              {enq.phone} &bull; {enq.source}
                            </p>
                          </td>
                          <td className="py-3 px-4 font-medium">{enq.course}</td>
                          <td className="py-3 px-4">
                            <AiBadge label={enq.aiLabel} score={enq.aiScore} />
                          </td>
                          <td className="py-3 px-4">
                            <StatusBadge status={enq.status} />
                          </td>
                          <td className="py-3 px-4 tabular-nums">
                            {formatDisplayDate(enq.followUp)}
                          </td>
                          <td className="py-3 px-4" style={{ color: 'var(--fernly-text-muted)' }}>
                            {enq.staff || '—'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={buildWhatsAppUrl(
                                  enq.phone,
                                  `Hi ${enq.name}, greetings from ${brand.name} regarding your ${enq.course} enquiry!`
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors hover:opacity-85"
                                style={{
                                  backgroundColor: 'var(--fernly-accent-soft)',
                                  borderColor: 'var(--fernly-accent-border)',
                                  color: 'var(--fernly-accent-text)',
                                }}
                                title="Chat on WhatsApp"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => openEditEnquiryModal(enq)}
                                className="p-1.5 rounded-lg border transition-colors hover:opacity-80"
                                style={{
                                  backgroundColor: 'var(--fernly-canvas)',
                                  borderColor: 'var(--fernly-border)',
                                }}
                                title="Edit Enquiry"
                                aria-label={`Edit ${enq.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================================================================ */}
        {/* 2. KANBAN PIPELINE TAB                                           */}
        {/* ================================================================ */}
        {activeNav === 'kanban' && (
          <div className="space-y-4">
            <div
              className="rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text-muted)',
              }}
            >
              <span>
                Drag and drop lead cards across columns on desktop, or use the stage selector on any card for instant mobile updates.
              </span>
              <span className="font-semibold tabular-nums" style={{ color: 'var(--fernly-text)' }}>
                {searchFilteredEnquiries.length} leads in pipeline
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5 items-start">
              {PIPELINE_STATUSES.map((stage) => {
                const colItems = searchFilteredEnquiries.filter(
                  (item) => item.status === stage
                );
                const isOver = dragOverColumn === stage;

                return (
                  <div
                    key={stage}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverColumn !== stage) setDragOverColumn(stage);
                    }}
                    onDragLeave={() => {
                      if (dragOverColumn === stage) setDragOverColumn(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverColumn(null);
                      const id =
                        e.dataTransfer.getData('text/plain') || draggedEnquiryId;
                      setDraggedEnquiryId(null);
                      if (!id) return;
                      const existing = enquiries.find((item) => item.id === id);
                      if (existing && existing.status !== stage) {
                        handleStatusChange(id, stage);
                      }
                    }}
                    className="rounded-2xl border p-3 min-h-[340px] flex flex-col gap-3 transition-colors"
                    style={{
                      backgroundColor: isOver
                        ? 'var(--fernly-accent-soft)'
                        : 'var(--fernly-surface)',
                      borderColor: isOver
                        ? 'var(--fernly-accent)'
                        : 'var(--fernly-border)',
                    }}
                  >
                    <div
                      className="flex items-center justify-between gap-2 pb-2 border-b"
                      style={{ borderColor: 'var(--fernly-border)' }}
                    >
                      <StatusBadge status={stage} />
                      <span
                        className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: 'var(--fernly-surface-muted)',
                          color: 'var(--fernly-text)',
                        }}
                      >
                        {colItems.length}
                      </span>
                    </div>

                    <div className="space-y-2.5 flex-1">
                      {colItems.length === 0 ? (
                        <div
                          className="rounded-xl border border-dashed p-5 text-center text-[11px]"
                          style={{
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text-muted)',
                          }}
                        >
                          Drop leads into {stage}
                        </div>
                      ) : (
                        colItems.map((lead) => (
                          <div
                            key={lead.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggedEnquiryId(lead.id);
                              e.dataTransfer.setData('text/plain', lead.id);
                            }}
                            onDragEnd={() => {
                              setDraggedEnquiryId(null);
                              setDragOverColumn(null);
                            }}
                            className="rounded-xl border p-3 space-y-2.5 cursor-grab active:cursor-grabbing shadow-2xs transition-transform hover:-translate-y-0.5"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                            }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-bold truncate">{lead.name}</p>
                                <p
                                  className="text-[11px] tabular-nums"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  {lead.phone}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => openEditEnquiryModal(lead)}
                                className="p-1 rounded-lg border shrink-0 hover:opacity-80"
                                style={{
                                  backgroundColor: 'var(--fernly-surface)',
                                  borderColor: 'var(--fernly-border)',
                                }}
                                aria-label={`Edit ${lead.name}`}
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: 'var(--fernly-accent-soft)',
                                  color: 'var(--fernly-accent-text)',
                                }}
                              >
                                {lead.course}
                              </span>
                              <AiBadge label={lead.aiLabel} score={lead.aiScore} />
                            </div>

                            <div
                              className="flex items-center justify-between text-[11px]"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              <span className="truncate">{lead.staff || 'Unassigned'}</span>
                              {lead.followUp && (
                                <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                                  <Calendar className="w-3 h-3" />
                                  {formatDisplayDate(lead.followUp)}
                                </span>
                              )}
                            </div>

                            {/* Mobile-friendly Stage Select + Quick WhatsApp */}
                            <div className="flex items-center gap-1.5 pt-1">
                              <select
                                aria-label={`Move ${lead.name} to stage`}
                                value={lead.status}
                                onChange={(e) =>
                                  handleStatusChange(
                                    lead.id,
                                    e.target.value as PipelineStatus
                                  )
                                }
                                className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border text-[11px] font-semibold focus:outline-none"
                                style={{
                                  backgroundColor: 'var(--fernly-surface)',
                                  borderColor: 'var(--fernly-border)',
                                  color: 'var(--fernly-text)',
                                }}
                              >
                                {PIPELINE_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>

                              <a
                                href={buildWhatsAppUrl(
                                  lead.phone,
                                  `Hi ${lead.name}, following up from ${brand.name} on your ${lead.course} enquiry.`
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg border shrink-0"
                                style={{
                                  backgroundColor: 'var(--fernly-accent-soft)',
                                  borderColor: 'var(--fernly-accent-border)',
                                  color: 'var(--fernly-accent-text)',
                                }}
                                title="WhatsApp Lead"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* 3. ENQUIRIES DATABASE TAB                                        */}
        {/* ================================================================ */}
        {activeNav === 'database' && (
          <div className="space-y-4">
            {/* Filter & Export Toolbar */}
            <div
              className="rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by name, phone, notes..."
                    className="pl-8 pr-3 py-2 rounded-xl border text-xs w-52 sm:w-60 focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>

                <div className="inline-flex items-center gap-1.5 text-xs">
                  <SlidersHorizontal
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  />
                  <select
                    aria-label="Filter by course"
                    value={courseFilter}
                    onChange={(e) => setCourseFilter(e.target.value)}
                    className="px-2.5 py-2 rounded-xl border text-xs font-medium focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    <option value="All">All Courses</option>
                    {COURSES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <option value="All">All Stages</option>
                  {PIPELINE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by AI label"
                  value={aiFilter}
                  onChange={(e) => setAiFilter(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <option value="All">All AI Scores</option>
                  <option value="Hot">Hot Leads</option>
                  <option value="Warm">Warm Leads</option>
                  <option value="Cold">Cold Leads</option>
                </select>

                {(courseFilter !== 'All' ||
                  statusFilter !== 'All' ||
                  aiFilter !== 'All' ||
                  searchQuery.trim() !== '') && (
                  <button
                    type="button"
                    onClick={() => {
                      setCourseFilter('All');
                      setStatusFilter('All');
                      setAiFilter('All');
                      setSearchQuery('');
                    }}
                    className="px-2.5 py-2 rounded-xl text-xs font-semibold hover:underline"
                    style={{ color: 'var(--fernly-accent-text)' }}
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportEnquiriesCsv(databaseEnquiries, brand.slug)}
                  disabled={databaseEnquiries.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85 disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV ({databaseEnquiries.length})</span>
                </button>
                <button
                  type="button"
                  onClick={openCreateEnquiryModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--fernly-accent)',
                    color: 'var(--fernly-accent-contrast)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Enquiry</span>
                </button>
              </div>
            </div>

            {/* Enquiries Table */}
            <div
              className="rounded-3xl border overflow-hidden"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              {databaseEnquiries.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="text-sm font-semibold">No matching enquiries</p>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    Adjust your course/stage filters or log a new enquiry.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr
                        className="border-b text-[11px] uppercase tracking-wider"
                        style={{
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }}
                      >
                        <th className="py-3 px-4 font-semibold">Lead Details</th>
                        <th className="py-3 px-4 font-semibold">Course &amp; Background</th>
                        <th className="py-3 px-4 font-semibold">AI Score</th>
                        <th className="py-3 px-4 font-semibold">Stage</th>
                        <th className="py-3 px-4 font-semibold">Staff &amp; Follow-Up</th>
                        <th className="py-3 px-4 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                      {databaseEnquiries.map((enq) => {
                        const alreadyEnrolledInLms = Boolean(enrolledStudentIds[enq.id]);
                        return (
                          <tr
                            key={enq.id}
                            className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                            style={{ borderColor: 'var(--fernly-border)' }}
                          >
                            <td className="py-3.5 px-4 align-top">
                              <p className="font-bold text-sm">{enq.name}</p>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                <a
                                  href={`tel:${enq.phone}`}
                                  className="inline-flex items-center gap-1 tabular-nums hover:underline"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  <Phone className="w-3 h-3" />
                                  {enq.phone}
                                </a>
                                {enq.email && (
                                  <span
                                    className="text-[11px] truncate max-w-[160px]"
                                    style={{ color: 'var(--fernly-text-muted)' }}
                                  >
                                    {enq.email}
                                  </span>
                                )}
                              </div>
                              {enq.notes && (
                                <p
                                  className="text-[11px] mt-1 max-w-xs line-clamp-2"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  {enq.notes}
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 px-4 align-top space-y-1">
                              <p className="font-semibold">{enq.course}</p>
                              <p
                                className="text-[11px]"
                                style={{ color: 'var(--fernly-text-muted)' }}
                              >
                                {enq.background} &bull; {enq.source}
                              </p>
                            </td>

                            <td className="py-3.5 px-4 align-top">
                              <AiBadge label={enq.aiLabel} score={enq.aiScore} />
                            </td>

                            <td className="py-3.5 px-4 align-top">
                              <select
                                aria-label={`Status for ${enq.name}`}
                                value={enq.status}
                                onChange={(e) =>
                                  handleStatusChange(
                                    enq.id,
                                    e.target.value as PipelineStatus
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold focus:outline-none"
                                style={{
                                  backgroundColor: 'var(--fernly-canvas)',
                                  borderColor: 'var(--fernly-border)',
                                  color: 'var(--fernly-text)',
                                }}
                              >
                                {PIPELINE_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td className="py-3.5 px-4 align-top space-y-1">
                              <p className="font-medium">{enq.staff || '—'}</p>
                              <p
                                className="text-[11px] tabular-nums"
                                style={{ color: 'var(--fernly-text-muted)' }}
                              >
                                Follow-up: {formatDisplayDate(enq.followUp)}
                              </p>
                            </td>

                            <td className="py-3.5 px-4 align-top text-right">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {isAdmin && enq.status === 'Enrolled' && (
                                  <button
                                    type="button"
                                    disabled={alreadyEnrolledInLms}
                                    onClick={() => openEnrollStudentModal(enq)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-opacity hover:opacity-95 disabled:opacity-60"
                                    style={{
                                      backgroundColor: 'var(--fernly-accent)',
                                      color: 'var(--fernly-accent-contrast)',
                                    }}
                                  >
                                    <GraduationCap className="w-3.5 h-3.5" />
                                    <span>
                                      {alreadyEnrolledInLms
                                        ? 'Enrolled in LMS'
                                        : 'Enroll as Student'}
                                    </span>
                                  </button>
                                )}

                                <a
                                  href={buildWhatsAppUrl(
                                    enq.phone,
                                    `Hello ${enq.name}, this is ${counselor?.name || brand.name} following up on your ${enq.course} enquiry.`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold hover:opacity-85"
                                  style={{
                                    backgroundColor: 'var(--fernly-accent-soft)',
                                    borderColor: 'var(--fernly-accent-border)',
                                    color: 'var(--fernly-accent-text)',
                                  }}
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WA</span>
                                </a>

                                <button
                                  type="button"
                                  onClick={() => openEditEnquiryModal(enq)}
                                  className="p-1.5 rounded-lg border hover:opacity-80"
                                  style={{
                                    backgroundColor: 'var(--fernly-canvas)',
                                    borderColor: 'var(--fernly-border)',
                                  }}
                                  title="Edit Enquiry"
                                  aria-label={`Edit ${enq.name}`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  disabled={deletingEnquiryId === enq.id}
                                  onClick={() => handleDeleteEnquiry(enq.id)}
                                  className="p-1.5 rounded-lg border border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
                                  title="Delete Enquiry"
                                  aria-label={`Delete ${enq.name}`}
                                >
                                  {deletingEnquiryId === enq.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* 4. AI SCORING & WHATSAPP INSIGHTS TAB                            */}
        {/* ================================================================ */}
        {activeNav === 'insights' && (
          <div className="space-y-5">
            {/* Top Grid: AI Lead Temperature & Course Demand */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Hot / Warm / Cold Progress Bars */}
              <section
                className="rounded-3xl border p-5 sm:p-6 space-y-4"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold tracking-tight">
                      AI Lead Temperature Breakdown
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                      Automated intent scoring across {metrics.total} enquiries
                    </p>
                  </div>
                  <Sparkles
                    className="w-5 h-5"
                    style={{ color: 'var(--fernly-accent-text)' }}
                  />
                </div>

                <div className="space-y-3.5">
                  {[
                    {
                      label: 'Hot Leads (75–100)',
                      count: metrics.hotCount,
                      barClass: 'bg-emerald-600 dark:bg-emerald-500',
                      badge: 'High Conversion Intent',
                    },
                    {
                      label: 'Warm Leads (45–74)',
                      count: metrics.warmCount,
                      barClass: 'bg-amber-500',
                      badge: 'Demo / Brochure Follow-Up',
                    },
                    {
                      label: 'Cold Leads (0–44)',
                      count: metrics.coldCount,
                      barClass: 'bg-slate-400 dark:bg-slate-600',
                      badge: 'Long-Term Nurture',
                    },
                  ].map((tier) => {
                    const pct =
                      metrics.total > 0
                        ? Math.round((tier.count / metrics.total) * 100)
                        : 0;
                    return (
                      <div key={tier.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">{tier.label}</span>
                          <span
                            className="tabular-nums font-semibold"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            {tier.count} ({pct}%)
                          </span>
                        </div>
                        <div
                          className="h-2.5 w-full rounded-full overflow-hidden"
                          style={{ backgroundColor: 'var(--fernly-surface-muted)' }}
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${tier.barClass}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Course Demand Bars */}
              <section
                className="rounded-3xl border p-5 sm:p-6 space-y-4"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold tracking-tight">
                      Course Demand Analytics
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                      Enquiry distribution across academy programs
                    </p>
                  </div>
                  <TrendingUp
                    className="w-5 h-5"
                    style={{ color: 'var(--fernly-accent-text)' }}
                  />
                </div>

                <div className="space-y-3">
                  {metrics.courseCounts.map((item) => (
                    <div key={item.course} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold truncate">{item.course}</span>
                        <span
                          className="tabular-nums font-semibold shrink-0"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          {item.count} leads ({item.pct}%)
                        </span>
                      </div>
                      <div
                        className="h-2 w-full rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--fernly-surface-muted)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${item.pct}%`,
                            backgroundColor: 'var(--fernly-accent)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Stage WhatsApp Dispatch & AI Bot Simulator Action Banner */}
            <section
              className="rounded-3xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{
                backgroundColor: 'var(--fernly-accent-soft)',
                borderColor: 'var(--fernly-accent-border)',
              }}
            >
              <div className="space-y-1">
                <h3
                  className="text-base font-bold"
                  style={{ color: 'var(--fernly-accent-text)' }}
                >
                  Bulk Stage WhatsApp Dispatch &amp; AI Bot Lead Capture
                </h3>
                <p className="text-xs" style={{ color: 'var(--fernly-text)' }}>
                  Generate personalized 1-click WhatsApp links for every lead in a pipeline stage, or test our AI Bot that auto-logs 10-digit numbers.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setDispatchModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--fernly-accent)',
                    color: 'var(--fernly-accent-contrast)',
                  }}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Open Stage WhatsApp Dispatch</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBotModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <Bot className="w-3.5 h-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
                  <span>Launch AI Bot Simulator</span>
                </button>
              </div>
            </section>

            {/* 3 Customizable WhatsApp Templates */}
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold tracking-tight">
                    Customizable WhatsApp Templates
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    Supports tokens{' '}
                    <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10">
                      {'{name}'}
                    </code>
                    ,{' '}
                    <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10">
                      {'{course}'}
                    </code>
                    , and{' '}
                    <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10">
                      {'{counselor}'}
                    </code>
                  </p>
                </div>

                {enquiries.length > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <span style={{ color: 'var(--fernly-text-muted)' }}>
                      Personalize for:
                    </span>
                    <select
                      aria-label="Personalize WhatsApp templates for lead"
                      value={previewLead.id}
                      onChange={(e) => setPreviewLeadId(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border text-xs font-semibold focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      {enquiries.map((lead) => (
                        <option key={lead.id} value={lead.id}>
                          {lead.name} ({lead.course})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {templates.map((tpl) => {
                  const personalized = renderTemplateText(
                    tpl.body,
                    previewLead,
                    counselor?.name || 'Admissions Team'
                  );
                  const isCopied = copiedId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold">{tpl.title}</h3>
                          <span
                            className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                            style={{
                              backgroundColor: 'var(--fernly-accent-soft)',
                              color: 'var(--fernly-accent-text)',
                            }}
                          >
                            {tpl.tag}
                          </span>
                        </div>

                        <textarea
                          rows={5}
                          aria-label={`${tpl.title} template`}
                          value={tpl.body}
                          onChange={(e) =>
                            setTemplates((curr) =>
                              curr.map((item) =>
                                item.id === tpl.id
                                  ? { ...item, body: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="w-full p-3 rounded-xl border text-xs leading-relaxed focus:outline-none resize-y"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text)',
                          }}
                        />
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopyText(tpl.id, personalized)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text)',
                          }}
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        <a
                          href={buildWhatsAppUrl(previewLead.phone, personalized)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-opacity hover:opacity-95"
                          style={{
                            backgroundColor: 'var(--fernly-accent)',
                            color: 'var(--fernly-accent-contrast)',
                          }}
                        >
                          <span>WhatsApp Web</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ================================================================ */}
        {/* 5. COUNSELOR TEAM TAB                                            */}
        {/* ================================================================ */}
        {activeNav === 'counselors' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Counselor List */}
            <section
              className={`${
                isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'
              } rounded-3xl border overflow-hidden`}
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div
                className="px-5 py-4 border-b flex items-center justify-between gap-2"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div>
                  <h2 className="text-base font-bold tracking-tight">
                    Active Admissions Counselors
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    {counselors.length} registered counselor{' '}
                    {counselors.length === 1 ? 'account' : 'accounts'}
                  </p>
                </div>
                {!isAdmin && (
                  <span
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full border"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text-muted)',
                    }}
                  >
                    Read-Only (Admin required to add/remove)
                  </span>
                )}
              </div>

              {counselors.length === 0 ? (
                <div className="p-8 text-center text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                  No counselor accounts returned yet.
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                  {counselors.map((c) => {
                    const isSelf =
                      counselor?.email.toLowerCase() === c.email.toLowerCase();
                    return (
                      <div
                        key={c.id}
                        className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                        style={{ borderColor: 'var(--fernly-border)' }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs shrink-0"
                            style={{
                              backgroundColor: 'var(--fernly-accent-soft)',
                              color: 'var(--fernly-accent-text)',
                            }}
                          >
                            {c.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold truncate">{c.name}</p>
                              {isSelf && (
                                <span
                                  className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                                  style={{
                                    backgroundColor: 'var(--fernly-accent-soft)',
                                    color: 'var(--fernly-accent-text)',
                                  }}
                                >
                                  You
                                </span>
                              )}
                            </div>
                            <p
                              className="text-xs truncate"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              {c.email}
                              {c.phone ? ` • ${c.phone}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span
                            className="text-[11px] tabular-nums"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            Added {formatDisplayDate(c.createdAt)}
                          </span>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={deletingCounselorId === c.id}
                              onClick={() => handleDeleteCounselor(c.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-500/10 disabled:opacity-50"
                            >
                              {deletingCounselorId === c.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Admin Create Counselor Form */}
            {isAdmin && (
              <section
                className="lg:col-span-5 rounded-3xl border p-5 sm:p-6 space-y-4"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold tracking-tight">
                      Add Counselor Login
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                      Admin-provisioned CRM access
                    </p>
                  </div>
                </div>

                <form onSubmit={handleCreateCounselor} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newCounselorForm.name}
                      onChange={(e) =>
                        setNewCounselorForm((f) => ({ ...f, name: e.target.value }))
                      }
                      placeholder="e.g. Ananya Verma"
                      className="w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Work Email
                    </label>
                    <input
                      type="email"
                      required
                      value={newCounselorForm.email}
                      onChange={(e) =>
                        setNewCounselorForm((f) => ({ ...f, email: e.target.value }))
                      }
                      placeholder={`counselor@${brand.slug}.com`}
                      className="w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Phone Number (Optional)
                    </label>
                    <input
                      type="tel"
                      value={newCounselorForm.phone}
                      onChange={(e) =>
                        setNewCounselorForm((f) => ({ ...f, phone: e.target.value }))
                      }
                      placeholder="9876543210"
                      className="w-full px-3.5 py-2.5 rounded-xl border text-xs tabular-nums focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Initial Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newCounselorForm.password}
                      onChange={(e) =>
                        setNewCounselorForm((f) => ({
                          ...f,
                          password: e.target.value,
                        }))
                      }
                      placeholder="Minimum 6 characters"
                      className="w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={creatingCounselor}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-opacity hover:opacity-95 disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--fernly-accent)',
                      color: 'var(--fernly-accent-contrast)',
                    }}
                  >
                    {creatingCounselor ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Creating Counselor...</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Create Counselor Account</span>
                      </>
                    )}
                  </button>
                </form>

                <div
                  className="pt-3 border-t flex items-center justify-between text-xs"
                  style={{
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text-muted)',
                  }}
                >
                  <span>Current session</span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* ================================================================== */}
      {/* MODAL 1: ADD / EDIT ENQUIRY                                        */}
      {/* ================================================================== */}
      {enquiryModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setEnquiryModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className="w-full max-w-lg rounded-3xl border shadow-xl overflow-hidden"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div
              className="px-6 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              <div>
                <h2 className="text-base font-bold">
                  {editingEnquiry ? 'Edit Enquiry' : 'Log New Enquiry'}
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                  AI Lead Score updates automatically upon save
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEnquiryModalOpen(false)}
                className="p-1.5 rounded-xl border hover:opacity-75"
                style={{ borderColor: 'var(--fernly-border)' }}
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEnquiry} className="p-6 space-y-3.5 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Prospect Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={enquiryForm.name}
                    onChange={(e) =>
                      setEnquiryForm((f) => ({ ...f, name: e.target.value }))
                    }
                    placeholder="e.g. Rohan Mehta"
                    className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={enquiryForm.phone}
                    onChange={(e) =>
                      setEnquiryForm((f) => ({ ...f, phone: e.target.value }))
                    }
                    placeholder="9876543210"
                    className="w-full px-3 py-2 rounded-xl border text-xs tabular-nums focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={enquiryForm.email}
                    onChange={(e) =>
                      setEnquiryForm((f) => ({ ...f, email: e.target.value }))
                    }
                    placeholder="rohan@example.com"
                    className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Course Interest
                  </label>
                  <select
                    value={enquiryForm.course}
                    onChange={(e) =>
                      setEnquiryForm((f) => ({
                        ...f,
                        course: e.target.value as CourseOption,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    {COURSES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Learner Background
                  </label>
                  <input
                    type="text"
                    list="crm-background-options"
                    value={enquiryForm.background}
                    onChange={(e) =>
                      setEnquiryForm((f) => ({ ...f, background: e.target.value }))
                    }
                    placeholder="e.g. College Student / Working Professional"
                    className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                  <datalist id="crm-background-options">
                    {BACKGROUND_OPTIONS.map((bg) => (
                      <option key={bg} value={bg} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Enquiry Source
                  </label>
                  <input
                    type="text"
                    list="crm-source-options"
                    value={enquiryForm.source}
                    onChange={(e) =>
                      setEnquiryForm((f) => ({ ...f, source: e.target.value }))
                    }
                    placeholder="e.g. Walk-in / WhatsApp / Website"
                    className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                  <datalist id="crm-source-options">
                    {LEAD_SOURCES.map((src) => (
                      <option key={src} value={src} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Pipeline Stage
                  </label>
                  <select
                    value={enquiryForm.status}
                    onChange={(e) =>
                      setEnquiryForm((f) => ({
                        ...f,
                        status: e.target.value as PipelineStatus,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    {PIPELINE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Follow-Up Schedule
                  </label>
                  <input
                    type="text"
                    value={enquiryForm.followUp}
                    onChange={(e) =>
                      setEnquiryForm((f) => ({ ...f, followUp: e.target.value }))
                    }
                    placeholder="Today, 5:30 PM or YYYY-MM-DD"
                    className="w-full px-3 py-2 rounded-xl border text-xs tabular-nums focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Assigned Staff
                  </label>
                  <input
                    type="text"
                    value={enquiryForm.staff}
                    onChange={(e) =>
                      setEnquiryForm((f) => ({ ...f, staff: e.target.value }))
                    }
                    placeholder={counselor?.name || 'Counselor'}
                    className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Counseling Notes
                </label>
                <textarea
                  rows={3}
                  value={enquiryForm.notes}
                  onChange={(e) =>
                    setEnquiryForm((f) => ({ ...f, notes: e.target.value }))
                  }
                  placeholder="Preferred batch timing, demo feedback, or scholarship discussion..."
                  className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEnquiryModalOpen(false)}
                  className="px-4 py-2 rounded-xl border text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={enquirySaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--fernly-accent)',
                    color: 'var(--fernly-accent-contrast)',
                  }}
                >
                  {enquirySaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingEnquiry ? 'Save Changes' : 'Create Enquiry'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 2: STAGE WHATSAPP DISPATCH QUEUE                             */}
      {/* ================================================================== */}
      {dispatchModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setDispatchModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className="w-full max-w-2xl rounded-3xl border shadow-xl overflow-hidden flex flex-col max-h-[88vh]"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div
              className="px-6 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft)',
                    color: 'var(--fernly-accent-text)',
                  }}
                >
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Stage WhatsApp Dispatch</h2>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Direct personalized wa.me links for every lead in the selected stage
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDispatchModalOpen(false)}
                className="p-1.5 rounded-xl border hover:opacity-75"
                style={{ borderColor: 'var(--fernly-border)' }}
                aria-label="Close Stage WhatsApp Dispatch"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className="px-6 py-3.5 border-b grid grid-cols-1 sm:grid-cols-2 gap-3"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Pipeline Stage
                </label>
                <select
                  value={dispatchStage}
                  onChange={(e) =>
                    setDispatchStage(e.target.value as PipelineStatus)
                  }
                  className="w-full px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  {PIPELINE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st} ({enquiries.filter((e) => e.status === st).length})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Message Template
                </label>
                <select
                  value={dispatchTemplateId}
                  onChange={(e) => setDispatchTemplateId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-3 flex-1">
              {dispatchLeads.length === 0 ? (
                <div
                  className="py-10 text-center text-xs"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  No leads currently in <span className="font-semibold">{dispatchStage}</span>.
                </div>
              ) : (
                dispatchLeads.map((lead) => {
                  const personalized = renderTemplateText(
                    activeDispatchTemplate.body,
                    lead,
                    counselor?.name || 'Admissions Team'
                  );
                  const copyKey = `dispatch-${lead.id}`;
                  return (
                    <div
                      key={lead.id}
                      className="rounded-2xl border p-4 space-y-2.5"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold">{lead.name}</p>
                          <p
                            className="text-[11px] tabular-nums"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            {lead.phone} &bull; {lead.course}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <AiBadge label={lead.aiLabel} score={lead.aiScore} />
                          <button
                            type="button"
                            onClick={() => handleCopyText(copyKey, personalized)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold"
                            style={{
                              backgroundColor: 'var(--fernly-surface)',
                              borderColor: 'var(--fernly-border)',
                            }}
                          >
                            {copiedId === copyKey ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <a
                            href={buildWhatsAppUrl(lead.phone, personalized)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-semibold"
                            style={{
                              backgroundColor: 'var(--fernly-accent)',
                              color: 'var(--fernly-accent-contrast)',
                            }}
                          >
                            <span>Send WA</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                      <p
                        className="text-[11px] leading-relaxed p-2.5 rounded-xl border"
                        style={{
                          backgroundColor: 'var(--fernly-surface)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }}
                      >
                        {personalized}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 3: AI ADMISSION BOT SIMULATOR (Fernly Emerald/Accent)        */}
      {/* ================================================================== */}
      {botModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setBotModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className="w-full max-w-xl rounded-3xl border shadow-xl overflow-hidden flex flex-col max-h-[86vh]"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            {/* Fernly Botanical Accent Header */}
            <div
              className="px-6 py-4 text-white flex items-center justify-between"
              style={{
                background:
                  'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #082F1E) 100%)',
              }}
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-base font-bold leading-tight">
                    AI Admission Bot Simulator
                  </h2>
                  <p className="text-[11px] text-white/80">
                    Auto-logs 10-digit phone numbers straight into CRM Enquiries
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBotModalOpen(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white"
                aria-label="Close AI Bot Simulator"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Sample Prompts */}
            <div
              className="px-5 py-2.5 border-b flex items-center gap-2 overflow-x-auto"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <span
                className="text-[11px] font-semibold shrink-0"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                Try sample:
              </span>
              {[
                'Hi my name is Kabir Verma, need IELTS Prep classes, call 9811223344',
                'Looking for Spoken English evening batch, 9876501234',
                'Do you offer Job Readiness & Interview Prep?',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => handleSendBotMessage(undefined, sample)}
                  className="px-2.5 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  {sample.slice(0, 44)}...
                </button>
              ))}
            </div>

            {/* Transcript */}
            <div className="flex-1 p-5 overflow-y-auto space-y-3">
              {botMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === 'prospect' ? 'items-end' : 'items-start'
                  } space-y-1`}
                >
                  <div
                    className="max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed border"
                    style={
                      msg.sender === 'prospect'
                        ? {
                            backgroundColor: 'var(--fernly-accent)',
                            borderColor: 'var(--fernly-accent)',
                            color: 'var(--fernly-accent-contrast)',
                          }
                        : {
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text)',
                          }
                    }
                  >
                    <p>{msg.text}</p>
                    {msg.autoLoggedLead && (
                      <div
                        className="mt-2.5 p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft)',
                          borderColor: 'var(--fernly-accent-border)',
                          color: 'var(--fernly-accent-text)',
                        }}
                      >
                        <span className="inline-flex items-center gap-1 font-bold text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Auto-Logged Lead: {msg.autoLoggedLead.name} (
                          {msg.autoLoggedLead.phone})
                        </span>
                        <AiBadge
                          label={msg.autoLoggedLead.aiLabel}
                          score={msg.autoLoggedLead.aiScore}
                        />
                      </div>
                    )}
                  </div>
                  <span
                    className="text-[10px] px-1 tabular-nums"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    {msg.sender === 'prospect' ? 'Prospect' : `${brand.name} AI Bot`} &bull;{' '}
                    {msg.timestamp}
                  </span>
                </div>
              ))}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => handleSendBotMessage(e)}
              className="p-4 border-t flex items-center gap-2"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <input
                type="text"
                value={botInput}
                onChange={(e) => setBotInput(e.target.value)}
                placeholder="Type prospect message with 10-digit phone..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              />
              <button
                type="submit"
                disabled={botSending || !botInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--fernly-accent)',
                  color: 'var(--fernly-accent-contrast)',
                }}
              >
                {botSending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 4: ADMIN ENROLL LEAD AS STUDENT (-> POST /api/students)      */}
      {/* ================================================================== */}
      {enrollLead && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setEnrollLead(null);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className="w-full max-w-md rounded-3xl border shadow-xl overflow-hidden"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div
              className="px-6 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft)',
                    color: 'var(--fernly-accent-text)',
                  }}
                >
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Enroll as LMS Student</h2>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Provision student profile in {brand.name} LMS
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEnrollLead(null)}
                className="p-1.5 rounded-xl border hover:opacity-75"
                style={{ borderColor: 'var(--fernly-border)' }}
                aria-label="Close Enroll Modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmEnrollStudent} className="p-6 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Student Name *
                </label>
                <input
                  type="text"
                  required
                  value={enrollForm.name}
                  onChange={(e) =>
                    setEnrollForm((f) => ({ ...f, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Student Login Email *
                </label>
                <input
                  type="email"
                  required
                  value={enrollForm.email}
                  onChange={(e) =>
                    setEnrollForm((f) => ({ ...f, email: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Batch
                  </label>
                  <select
                    value={enrollForm.batch}
                    onChange={(e) =>
                      setEnrollForm((f) => ({ ...f, batch: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    {BATCH_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    CEFR Level
                  </label>
                  <select
                    value={enrollForm.cefrLevel}
                    onChange={(e) =>
                      setEnrollForm((f) => ({ ...f, cefrLevel: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    {CEFR_OPTIONS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEnrollLead(null)}
                  className="px-4 py-2 rounded-xl border text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={enrollingStudent}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--fernly-accent)',
                    color: 'var(--fernly-accent-contrast)',
                  }}
                >
                  {enrollingStudent && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Confirm Student Enrollment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </FernlyShell>
  );
}
