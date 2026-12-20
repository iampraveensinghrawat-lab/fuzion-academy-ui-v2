'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  List,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  Unlink,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuthStore } from '@/lib/authStore';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { useModalEscape } from '@/lib/useModalEscape';

type MeetingProvider = 'google_meet' | 'zoom';
type MeetingStatus = 'scheduled' | 'live' | 'ended' | 'cancelled';
type CalendarViewMode = 'month' | 'week' | 'day';

interface IntegrationDTO {
  id: string;
  teacherId: string;
  teacherEmail: string;
  teacherName: string;
  provider: MeetingProvider;
  providerEmail: string | null;
  status: 'connected' | 'expired' | 'disconnected';
  lastSyncedAt: string | null;
  updatedAt: string;
}

interface OAuthConfigDTO {
  googleConfigured: boolean;
  zoomConfigured: boolean;
  googleRedirectUri: string;
  zoomRedirectUri: string;
}

interface ParticipantDTO {
  id: string;
  targetType: 'student' | 'batch';
  studentId: string | null;
  studentEmail: string | null;
  studentCode: string | null;
  studentName: string | null;
  batchName: string | null;
}

interface MeetingItem {
  id: string;
  teacherId?: string;
  teacherEmail: string;
  teacherName: string;
  provider: MeetingProvider;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  timezone: string;
  joinUrl: string;
  hostUrl?: string;
  status: MeetingStatus;
  source?: string;
  participants?: ParticipantDTO[];
  sharedBatches?: string[];
  sharedStudentCount?: number;
  sharedViaBatch?: string;
}

interface BatchOption {
  id?: string;
  name: string;
  timing?: string;
  level?: string;
}

interface StudentOption {
  id: string;
  name: string;
  email?: string;
  studentCode?: string;
  batch?: string;
}

interface TeacherOption {
  id: string;
  name: string;
  email: string;
}

export interface OnlineClassesModuleProps {
  mode: 'teacher' | 'admin' | 'student';
  batches?: BatchOption[];
  students?: StudentOption[];
  teachers?: TeacherOption[];
}

function getProviderMeta(provider: MeetingProvider) {
  if (provider === 'google_meet') {
    return {
      label: 'Google Meet',
      short: 'Meet',
      badgeClass:
        'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30',
      chipClass:
        'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border-l-2 border-emerald-600',
      dotClass: 'bg-emerald-600',
      btnClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    };
  }
  return {
    label: 'Zoom',
    short: 'Zoom',
    badgeClass:
      'bg-blue-500/12 text-blue-700 dark:text-blue-300 border border-blue-500/30',
    chipClass:
      'bg-blue-500/15 hover:bg-blue-500/25 text-blue-800 dark:text-blue-200 border-l-2 border-blue-600',
    dotClass: 'bg-blue-600',
    btnClass: 'bg-blue-600 hover:bg-blue-700 text-white',
  };
}

function getStatusBadge(status: MeetingStatus) {
  if (status === 'live') {
    return {
      label: 'LIVE NOW',
      cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30',
    };
  }
  if (status === 'ended') {
    return {
      label: 'Ended',
      cls: 'bg-slate-500/12 text-slate-600 dark:text-slate-300 border border-slate-500/25',
    };
  }
  if (status === 'cancelled') {
    return {
      label: 'Cancelled',
      cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25',
    };
  }
  return {
    label: 'Upcoming',
    cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25',
  };
}

function formatDateTimeRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime())) return 'Date TBD';
  if (Number.isNaN(end.getTime())) return format(start, 'EEE, dd MMM • h:mm a');
  return `${format(start, 'EEE, dd MMM yyyy')} • ${format(start, 'h:mm a')} – ${format(end, 'h:mm a')}`;
}

export default function OnlineClassesModule({
  mode,
  batches: batchesProp,
  students: studentsProp,
  teachers: teachersProp,
}: OnlineClassesModuleProps) {
  const { currentUser } = useAuthStore();
  const isStaff = mode === 'teacher' || mode === 'admin';
  const oauthEnabled = FEATURE_FLAGS.ONLINE_CLASSES_OAUTH_ENABLED;

  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationDTO[]>([]);
  const [oauthConfig, setOauthConfig] = useState<OAuthConfigDTO | null>(null);
  const [storageMode, setStorageMode] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showSetupDocs, setShowSetupDocs] = useState(false);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [adminLayout, setAdminLayout] = useState<'calendar' | 'list'>('calendar');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [providerFilter, setProviderFilter] = useState<'all' | MeetingProvider>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MeetingStatus>('all');
  const [teacherFilter, setTeacherFilter] = useState<string>('all');

  const [selectedMeeting, setSelectedMeeting] = useState<MeetingItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Sharing draft inside Detail Modal
  const [shareBatches, setShareBatches] = useState<string[]>([]);
  const [shareStudentKeys, setShareStudentKeys] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [savingShare, setSavingShare] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Create Class Modal state
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createForm, setCreateForm] = useState({
    title: '',
    provider: 'google_meet' as MeetingProvider,
    date: format(new Date(), 'yyyy-MM-dd'),
    time: '18:00',
    durationMinutes: 60,
    joinUrl: '',
    hostUrl: '',
    description: '',
    teacherEmail: '',
    batches: [] as string[],
    studentKeys: [] as string[],
  });
  const [createStudentSearch, setCreateStudentSearch] = useState('');

  const availableBatches = useMemo(() => {
    if (batchesProp && batchesProp.length > 0) return batchesProp;
    return [
      { id: 'batch-b1-evening', name: 'B1-Evening' },
      { id: 'batch-a2-morning', name: 'A2-Morning' },
      { id: 'batch-b2-advanced', name: 'B2-Advanced' },
      { id: 'batch-ielts', name: 'IELTS-Batch' },
    ];
  }, [batchesProp]);

  const availableStudents = useMemo(() => studentsProp || [], [studentsProp]);
  const availableTeachers = useMemo(() => teachersProp || [], [teachersProp]);

  useModalEscape(Boolean(selectedMeeting || createOpen), () => {
    if (createOpen) setCreateOpen(false);
    else if (selectedMeeting) setSelectedMeeting(null);
  });

  // Read OAuth redirect notices cleanly from URL query params
  useEffect(() => {
    if (!oauthEnabled || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const oauth = params.get('oauth');
    const oauthErr = params.get('oauth_error');
    if (oauth === 'google_connected') {
      setBanner({ type: 'success', text: 'Google Calendar connected! Upcoming Google Meet classes were synced.' });
      setShowSettings(true);
    } else if (oauth === 'zoom_connected') {
      setBanner({ type: 'success', text: 'Zoom account connected! Upcoming Zoom classes were synced.' });
      setShowSettings(true);
    } else if (oauthErr) {
      const msgMap: Record<string, string> = {
        google_not_configured: 'Google OAuth Client ID & Secret are not configured yet. Add them in .env.local / Vercel env vars (see Setup Instructions below).',
        zoom_not_configured: 'Zoom OAuth Client ID & Secret are not configured yet. Add them in .env.local / Vercel env vars (see Setup Instructions below).',
        google_denied: 'Google Calendar authorization was cancelled.',
        zoom_denied: 'Zoom authorization was cancelled.',
        google_invalid_state: 'Security state verification failed for Google OAuth. Please try again.',
        zoom_invalid_state: 'Security state verification failed for Zoom OAuth. Please try again.',
        google_exchange_failed: 'Could not complete Google token exchange. Double-check Redirect URI & Secret.',
        zoom_exchange_failed: 'Could not complete Zoom token exchange. Double-check Redirect URI & Secret.',
      };
      setBanner({ type: 'error', text: msgMap[oauthErr] || 'OAuth connection could not be completed.' });
      setShowSettings(true);
      setShowSetupDocs(oauthErr.includes('not_configured'));
    }
  }, [oauthEnabled]);

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const ts = Date.now();
      const meetingsRes = await fetch(`/api/online-classes/meetings?t=${ts}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      if (meetingsRes.ok) {
        const data = await meetingsRes.json().catch(() => null);
        if (data && Array.isArray(data.meetings)) {
          setMeetings(data.meetings);
        }
        if (data?.storageMode) setStorageMode(String(data.storageMode));
      }

      if (isStaff && oauthEnabled) {
        const intRes = await fetch(`/api/online-classes/integrations?t=${ts}`, {
          cache: 'no-store',
          credentials: 'include',
        });
        if (intRes.ok) {
          const data = await intRes.json().catch(() => null);
          if (data && Array.isArray(data.integrations)) setIntegrations(data.integrations);
          if (data?.config) setOauthConfig(data.config);
          if (data?.storageMode) setStorageMode(String(data.storageMode));
        }
      }
    } catch {
      setBanner({ type: 'error', text: 'Failed to load online classes right now. Please retry.' });
    } finally {
      setLoading(false);
    }
  }, [currentUser, isStaff, oauthEnabled]);

  useEffect(() => {
    if (!currentUser) return;
    loadData();
  }, [currentUser, loadData]);

  // Populate sharing controls when a meeting modal opens
  useEffect(() => {
    if (!selectedMeeting) return;
    const parts = selectedMeeting.participants || [];
    setShareBatches(
      parts.filter((p) => p.targetType === 'batch' && p.batchName).map((p) => p.batchName as string)
    );
    setShareStudentKeys(
      parts
        .filter((p) => p.targetType === 'student')
        .map((p) => (p.studentEmail || p.studentCode || p.studentId || '').toLowerCase())
        .filter(Boolean)
    );
    setStudentSearch('');
  }, [selectedMeeting]);

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleSyncNow = async (provider?: MeetingProvider) => {
    if (!isStaff || syncing) return;
    setSyncing(true);
    setBanner(null);
    try {
      const res = await fetch('/api/online-classes/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(provider ? { provider } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ type: 'error', text: data.error || 'Sync failed.' });
        return;
      }
      if (Array.isArray(data.meetings)) {
        setMeetings(data.meetings);
      }
      const connectedCount = Number(data.connectedCount || 0);
      if (connectedCount === 0) {
        setBanner({
          type: 'info',
          text: 'No connected Google Calendar or Zoom accounts yet. Connect an account in Integrations & OAuth or add a class manually.',
        });
      } else {
        const failed = Array.isArray(data.providerResults)
          ? data.providerResults.filter((r: any) => !r.ok)
          : [];
        if (failed.length > 0) {
          setBanner({
            type: 'info',
            text: `Synced ${data.syncedCount} class(es). ${failed[0].error || 'One integration needs reconnection.'}`,
          });
        } else {
          setBanner({
            type: 'success',
            text: `Synced ${data.syncedCount} upcoming class(es) from ${connectedCount} connected account(s).`,
          });
        }
      }
      await loadData();
    } catch {
      setBanner({ type: 'error', text: 'Network error during sync.' });
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async (provider: MeetingProvider, rec?: IntegrationDTO) => {
    if (!isStaff) return;
    const qs = new URLSearchParams({ provider });
    if (mode === 'admin' && rec?.teacherId) qs.set('teacherId', rec.teacherId);
    if (mode === 'admin' && rec?.teacherEmail) qs.set('teacherEmail', rec.teacherEmail);
    try {
      const res = await fetch(`/api/online-classes/integrations?${qs.toString()}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) {
        setBanner({
          type: 'info',
          text: `Disconnected ${provider === 'google_meet' ? 'Google Calendar' : 'Zoom'}.`,
        });
        await loadData();
      }
    } catch {
      setBanner({ type: 'error', text: 'Failed to disconnect integration.' });
    }
  };

  const getStudentKey = (s: StudentOption) =>
    (s.email || s.studentCode || s.id).trim().toLowerCase();

  const toggleItem = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const handleSaveSharing = async () => {
    if (!selectedMeeting || !isStaff || savingShare) return;
    setSavingShare(true);
    try {
      const selectedStudents = availableStudents
        .filter((s) => shareStudentKeys.includes(getStudentKey(s)))
        .map((s) => ({
          studentId: s.id,
          studentEmail: s.email || null,
          studentCode: s.studentCode || null,
          studentName: s.name,
        }));

      const res = await fetch(`/api/online-classes/meetings/${encodeURIComponent(selectedMeeting.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          sharing: {
            batches: shareBatches,
            students: selectedStudents,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ type: 'error', text: data.error || 'Failed to save class sharing.' });
        return;
      }
      if (data.meeting) {
        setMeetings((prev) => prev.map((m) => (m.id === data.meeting.id ? data.meeting : m)));
        setSelectedMeeting(data.meeting);
      }
      setBanner({ type: 'success', text: 'Class visibility & student sharing saved.' });
    } catch {
      setBanner({ type: 'error', text: 'Network error while saving sharing settings.' });
    } finally {
      setSavingShare(false);
    }
  };

  const handleDeleteMeeting = async (meeting: MeetingItem) => {
    if (!isStaff || deletingId) return;
    setDeletingId(meeting.id);
    try {
      const res = await fetch(`/api/online-classes/meetings/${encodeURIComponent(meeting.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) {
        setMeetings((prev) => prev.filter((m) => m.id !== meeting.id));
        setSelectedMeeting(null);
        setBanner({ type: 'info', text: `Deleted "${meeting.title}".` });
      } else {
        const data = await res.json().catch(() => ({}));
        setBanner({ type: 'error', text: data.error || 'Could not delete class.' });
      }
    } catch {
      setBanner({ type: 'error', text: 'Network error while deleting class.' });
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreateError('');
    if (createForm.title.trim().length < 3) {
      setCreateError('Please enter a class title (at least 3 characters).');
      return;
    }
    const startIsoDate = new Date(`${createForm.date}T${createForm.time}`);
    if (Number.isNaN(startIsoDate.getTime())) {
      setCreateError('Please select a valid date and time.');
      return;
    }
    setCreating(true);
    try {
      const selectedStudents = availableStudents
        .filter((s) => createForm.studentKeys.includes(getStudentKey(s)))
        .map((s) => ({
          studentId: s.id,
          studentEmail: s.email || null,
          studentCode: s.studentCode || null,
          studentName: s.name,
        }));

      const res = await fetch('/api/online-classes/meetings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: createForm.title.trim(),
          provider: createForm.provider,
          startTime: startIsoDate.toISOString(),
          durationMinutes: Number(createForm.durationMinutes) || 60,
          joinUrl: createForm.joinUrl.trim(),
          hostUrl: createForm.hostUrl.trim() || undefined,
          description: createForm.description.trim(),
          teacherEmail: mode === 'admin' && createForm.teacherEmail ? createForm.teacherEmail : undefined,
          batches: createForm.batches,
          students: selectedStudents,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCreateError(data.error || 'Could not schedule class.');
        return;
      }
      if (data.meeting) {
        setMeetings((prev) =>
          [...prev, data.meeting].sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime))
        );
      }
      setCreateOpen(false);
      setCreateForm({
        title: '',
        provider: 'google_meet',
        date: format(new Date(), 'yyyy-MM-dd'),
        time: '18:00',
        durationMinutes: 60,
        joinUrl: '',
        hostUrl: '',
        description: '',
        teacherEmail: '',
        batches: [],
        studentKeys: [],
      });
      setBanner({ type: 'success', text: 'Online class added & shared with selected students/batches.' });
    } catch {
      setCreateError('Network error while creating class.');
    } finally {
      setCreating(false);
    }
  };

  const teacherOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of availableTeachers) {
      map.set(t.email.toLowerCase(), t.name);
    }
    for (const m of meetings) {
      if (m.teacherEmail && !map.has(m.teacherEmail.toLowerCase())) {
        map.set(m.teacherEmail.toLowerCase(), m.teacherName || m.teacherEmail);
      }
    }
    return Array.from(map.entries()).map(([email, name]) => ({ email, name }));
  }, [availableTeachers, meetings]);

  const filteredMeetings = useMemo(() => {
    return meetings.filter((m) => {
      if (providerFilter !== 'all' && m.provider !== providerFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (mode === 'admin' && teacherFilter !== 'all' && m.teacherEmail.toLowerCase() !== teacherFilter) {
        return false;
      }
      return true;
    });
  }, [meetings, providerFilter, statusFilter, mode, teacherFilter]);

  const kpis = useMemo(() => {
    const live = meetings.filter((m) => m.status === 'live').length;
    const upcoming = meetings.filter((m) => m.status === 'scheduled').length;
    const meet = meetings.filter((m) => m.provider === 'google_meet').length;
    const zoom = meetings.filter((m) => m.provider === 'zoom').length;
    return { live, upcoming, meet, zoom };
  }, [meetings]);

  const selfGoogleIntegration = integrations.find(
    (i) =>
      i.provider === 'google_meet' &&
      (mode !== 'admin' || i.teacherEmail.toLowerCase() === (currentUser?.email || '').toLowerCase())
  );
  const selfZoomIntegration = integrations.find(
    (i) =>
      i.provider === 'zoom' &&
      (mode !== 'admin' || i.teacherEmail.toLowerCase() === (currentUser?.email || '').toLowerCase())
  );

  // Calendar grid dates
  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 1 });
    const days: Date[] = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursorDate]);

  const dayHours = Array.from({ length: 15 }, (_, i) => i + 7); // 7 AM – 9 PM

  const getMeetingsForDay = (day: Date) =>
    filteredMeetings.filter((m) => {
      const start = new Date(m.startTime);
      return !Number.isNaN(start.getTime()) && isSameDay(start, day);
    });

  const navigateCalendar = (dir: -1 | 1) => {
    if (viewMode === 'month') setCursorDate((d) => (dir === 1 ? addMonths(d, 1) : subMonths(d, 1)));
    else if (viewMode === 'week') setCursorDate((d) => (dir === 1 ? addWeeks(d, 1) : subWeeks(d, 1)));
    else setCursorDate((d) => (dir === 1 ? addDays(d, 1) : subDays(d, 1)));
  };

  const filteredModalStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return availableStudents;
    return availableStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.batch || '').toLowerCase().includes(q) ||
        (s.studentCode || '').toLowerCase().includes(q)
    );
  }, [availableStudents, studentSearch]);

  const filteredCreateStudents = useMemo(() => {
    const q = createStudentSearch.trim().toLowerCase();
    if (!q) return availableStudents;
    return availableStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.batch || '').toLowerCase().includes(q) ||
        (s.studentCode || '').toLowerCase().includes(q)
    );
  }, [availableStudents, createStudentSearch]);

  // Guest guard (ensures 0x 401 errors on public /)
  if (!currentUser) {
    return (
      <div
        className="rounded-3xl border p-8 sm:p-10 text-center space-y-4"
        style={{ backgroundColor: 'var(--fernly-surface)', borderColor: 'var(--fernly-border)' }}
      >
        <div
          className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
          style={{ backgroundColor: 'var(--fernly-accent-soft)', color: 'var(--fernly-accent-text)' }}
        >
          <Video className="w-6 h-6" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-xl font-bold">Online Classes &amp; Live Calendar</h2>
          <p className="text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
            Sign in to your Student, Faculty, or Admin portal to view assigned Google Meet &amp; Zoom classes and join live sessions.
          </p>
        </div>
        <Link
          href="/auth"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold text-white shadow-xs hover:opacity-95 transition-opacity"
          style={{ backgroundColor: 'var(--accent, #0F5132)' }}
        >
          <span>Sign In to View Classes</span>
          <ExternalLink className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider"
              style={{ backgroundColor: 'var(--fernly-accent-soft)', color: 'var(--fernly-accent-text)' }}
            >
              <Video className="w-3 h-3" />
              {mode === 'admin'
                ? 'Master Online Classes'
                : mode === 'teacher'
                ? oauthEnabled
                  ? 'Live Classes & Sync'
                  : 'Live Classes'
                : 'My Assigned Classes'}
            </span>
            {storageMode === 'private_storage' && isStaff && (
              <span className="text-[11px] px-2 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold">
                Trial Storage Active (SQL migration optional)
              </span>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {mode === 'admin'
              ? 'All Teachers Online Classes'
              : mode === 'teacher'
              ? 'Online Classes & Calendar'
              : 'Online Classes'}
          </h2>
          <p className="text-xs sm:text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
            {mode === 'admin'
              ? 'Monitor scheduled, live, and upcoming Zoom & Google Meet classes across all faculty.'
              : mode === 'teacher'
              ? oauthEnabled
                ? 'Connect Zoom & Google Calendar, sync upcoming classes, and share them with specific batches or students.'
                : 'Schedule Google Meet & Zoom classes manually and share them with specific batches or students.'
              : 'View live and upcoming Zoom & Google Meet sessions shared with you or your batch.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isStaff && (
            <>
              {oauthEnabled && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowSettings((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                    style={{
                      backgroundColor: showSettings ? 'var(--fernly-accent-soft)' : 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                      color: showSettings ? 'var(--fernly-accent-text)' : 'var(--fernly-text)',
                    }}
                  >
                    <Settings2 className="w-4 h-4" />
                    <span>Integrations &amp; OAuth</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSyncNow()}
                    disabled={syncing}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-60 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                    <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setCreateError('');
                  setCreateOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-bold text-white shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                <Plus className="w-4 h-4" />
                <span>Schedule / Add Class</span>
              </button>
            </>
          )}
          {!isStaff && (
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: 'var(--fernly-surface)', borderColor: 'var(--fernly-border)' }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm flex items-start justify-between gap-3 ${
            banner.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : banner.type === 'error'
              ? 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200'
              : 'border-blue-500/30 bg-blue-500/10 text-blue-800 dark:text-blue-200'
          }`}
        >
          <span className="leading-relaxed">{banner.text}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setBanner(null)}
            className="shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Live Now', value: kpis.live, dot: 'bg-rose-500' },
          { label: 'Upcoming', value: kpis.upcoming, dot: 'bg-emerald-500' },
          { label: 'Google Meet', value: kpis.meet, dot: 'bg-emerald-600' },
          { label: 'Zoom', value: kpis.zoom, dot: 'bg-blue-600' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border p-4 flex items-center justify-between"
            style={{ backgroundColor: 'var(--fernly-surface)', borderColor: 'var(--fernly-border)' }}
          >
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--fernly-text-muted)' }}>
                {item.label}
              </p>
              <p className="text-2xl font-extrabold tabular-nums">{item.value}</p>
            </div>
            <span className={`w-2.5 h-2.5 rounded-full ${item.dot}`} />
          </div>
        ))}
      </div>

      {/* OAuth 2.0 Settings Panel (Teacher & Admin) */}
      {isStaff && oauthEnabled && showSettings && (
        <div
          className="rounded-3xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--fernly-surface)', borderColor: 'var(--fernly-border)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">Connect Google Calendar &amp; Zoom (OAuth 2.0)</h3>
              <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                OAuth tokens are AES-256-GCM encrypted at rest and never exposed to browsers or students.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSetupDocs((v) => !v)}
              className="text-xs font-semibold underline cursor-pointer"
              style={{ color: 'var(--fernly-accent-text)' }}
            >
              {showSetupDocs ? 'Hide Setup Instructions' : 'OAuth Setup Instructions'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Google Meet Card */}
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.04] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    Google Calendar (Google Meet)
                  </span>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    {selfGoogleIntegration?.status === 'connected'
                      ? `Connected as ${selfGoogleIntegration.providerEmail || selfGoogleIntegration.teacherEmail}`
                      : selfGoogleIntegration?.status === 'expired'
                      ? 'Token expired — please reconnect'
                      : 'Not connected'}
                  </p>
                  {selfGoogleIntegration?.lastSyncedAt && (
                    <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                      Last synced: {format(new Date(selfGoogleIntegration.lastSyncedAt), 'dd MMM, h:mm a')}
                    </p>
                  )}
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    selfGoogleIntegration?.status === 'connected'
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {selfGoogleIntegration?.status === 'connected' ? 'Connected' : 'Ready'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/api/online-classes/oauth/google/start"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{selfGoogleIntegration?.status === 'connected' ? 'Reconnect Google' : 'Connect Google Calendar'}</span>
                </a>
                {selfGoogleIntegration?.status === 'connected' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSyncNow('google_meet')}
                      disabled={syncing}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-emerald-500/30 text-xs font-semibold hover:bg-emerald-500/10 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Sync</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDisconnect('google_meet', selfGoogleIntegration)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Zoom Card */}
            <div className="rounded-2xl border border-blue-500/25 bg-blue-500/[0.04] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    Zoom Account
                  </span>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    {selfZoomIntegration?.status === 'connected'
                      ? `Connected as ${selfZoomIntegration.providerEmail || selfZoomIntegration.teacherEmail}`
                      : selfZoomIntegration?.status === 'expired'
                      ? 'Token expired — please reconnect'
                      : 'Not connected'}
                  </p>
                  {selfZoomIntegration?.lastSyncedAt && (
                    <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                      Last synced: {format(new Date(selfZoomIntegration.lastSyncedAt), 'dd MMM, h:mm a')}
                    </p>
                  )}
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    selfZoomIntegration?.status === 'connected'
                      ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                      : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {selfZoomIntegration?.status === 'connected' ? 'Connected' : 'Ready'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/api/online-classes/oauth/zoom/start"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{selfZoomIntegration?.status === 'connected' ? 'Reconnect Zoom' : 'Connect Zoom'}</span>
                </a>
                {selfZoomIntegration?.status === 'connected' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSyncNow('zoom')}
                      disabled={syncing}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-blue-500/30 text-xs font-semibold hover:bg-blue-500/10 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Sync</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDisconnect('zoom', selfZoomIntegration)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {showSetupDocs && oauthConfig && (
            <div
              className="rounded-2xl border p-4 space-y-2.5 text-xs"
              style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
            >
              <p className="font-bold">Environment Variables &amp; Callback URLs</p>
              <p style={{ color: 'var(--fernly-text-muted)' }}>
                You can already test scheduling &amp; student sharing using <strong>Schedule / Add Class</strong>. When ready for automatic OAuth sync, add these variables in <code>.env.local</code> or Vercel Environment Variables:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Google Calendar API {oauthConfig.googleConfigured ? '(Configured)' : '(Missing keys)'}
                  </p>
                  <p><code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>, <code>GOOGLE_WEBHOOK_TOKEN</code></p>
                  <div className="flex items-center gap-1.5">
                    <code className="text-[11px] break-all">{oauthConfig.googleRedirectUri}</code>
                    <button
                      type="button"
                      aria-label="Copy Google Redirect URI"
                      onClick={() => handleCopy('google-uri', oauthConfig.googleRedirectUri)}
                      className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                    >
                      {copiedId === 'google-uri' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-blue-700 dark:text-blue-300">
                    Zoom Marketplace OAuth {oauthConfig.zoomConfigured ? '(Configured)' : '(Missing keys)'}
                  </p>
                  <p><code>ZOOM_CLIENT_ID</code>, <code>ZOOM_CLIENT_SECRET</code>, <code>ZOOM_WEBHOOK_SECRET_TOKEN</code></p>
                  <div className="flex items-center gap-1.5">
                    <code className="text-[11px] break-all">{oauthConfig.zoomRedirectUri}</code>
                    <button
                      type="button"
                      aria-label="Copy Zoom Redirect URI"
                      onClick={() => handleCopy('zoom-uri', oauthConfig.zoomRedirectUri)}
                      className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                    >
                      {copiedId === 'zoom-uri' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Calendar / Master List Toolbar */}
      <div
        className="rounded-3xl border p-4 sm:p-5 space-y-4"
        style={{ backgroundColor: 'var(--fernly-surface)', borderColor: 'var(--fernly-border)' }}
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Date navigation */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCursorDate(new Date())}
              className="px-3 py-1.5 rounded-full border text-xs font-semibold hover:opacity-80 cursor-pointer"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              Today
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous period"
                onClick={() => navigateCalendar(-1)}
                className="p-1.5 rounded-full border hover:opacity-80 cursor-pointer"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next period"
                onClick={() => navigateCalendar(1)}
                className="p-1.5 rounded-full border hover:opacity-80 cursor-pointer"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <h3 className="text-base sm:text-lg font-bold tracking-tight ml-1">
              {viewMode === 'month' && format(cursorDate, 'MMMM yyyy')}
              {viewMode === 'week' && `${format(weekDays[0], 'dd MMM')} – ${format(weekDays[6], 'dd MMM yyyy')}`}
              {viewMode === 'day' && format(cursorDate, 'EEEE, dd MMMM yyyy')}
            </h3>
          </div>

          {/* Filters & View switchers */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Provider filter */}
            <div className="inline-flex rounded-full border p-0.5 text-xs font-semibold" style={{ borderColor: 'var(--fernly-border)' }}>
              {([
                { id: 'all', label: 'All' },
                { id: 'google_meet', label: 'Meet' },
                { id: 'zoom', label: 'Zoom' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setProviderFilter(opt.id)}
                  className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                    providerFilter === opt.id
                      ? 'bg-[#111614] text-white dark:bg-white dark:text-[#111614]'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {mode === 'admin' && (
              <>
                <select
                  aria-label="Filter by teacher"
                  value={teacherFilter}
                  onChange={(e) => setTeacherFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-full border text-xs font-semibold bg-transparent"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <option value="all">All Teachers</option>
                  {teacherOptions.map((t) => (
                    <option key={t.email} value={t.email}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | MeetingStatus)}
                  className="px-3 py-1.5 rounded-full border text-xs font-semibold bg-transparent"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <option value="all">All Statuses</option>
                  <option value="live">Live Now</option>
                  <option value="scheduled">Upcoming</option>
                  <option value="ended">Ended</option>
                </select>
                <div className="inline-flex rounded-full border p-0.5 text-xs font-semibold" style={{ borderColor: 'var(--fernly-border)' }}>
                  <button
                    type="button"
                    onClick={() => setAdminLayout('calendar')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer ${
                      adminLayout === 'calendar' ? 'bg-[#111614] text-white dark:bg-white dark:text-[#111614]' : 'opacity-75'
                    }`}
                  >
                    <CalendarIcon className="w-3.5 h-3.5" />
                    <span>Calendar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminLayout('list')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer ${
                      adminLayout === 'list' ? 'bg-[#111614] text-white dark:bg-white dark:text-[#111614]' : 'opacity-75'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>Master List</span>
                  </button>
                </div>
              </>
            )}

            {/* Month / Week / Day toggle */}
            {adminLayout !== 'list' && (
              <div className="inline-flex rounded-full border p-0.5 text-xs font-semibold" style={{ borderColor: 'var(--fernly-border)' }}>
                {(['month', 'week', 'day'] as CalendarViewMode[]).map((vm) => (
                  <button
                    key={vm}
                    type="button"
                    onClick={() => setViewMode(vm)}
                    className={`px-3 py-1 rounded-full capitalize cursor-pointer ${
                      viewMode === vm ? 'text-white' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={viewMode === vm ? { backgroundColor: 'var(--accent, #0F5132)' } : undefined}
                  >
                    {vm}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Loading State */}
        {loading && meetings.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading online classes...</span>
          </div>
        ) : adminLayout === 'list' && mode === 'admin' ? (
          /* Admin Master List View */
          <div className="overflow-x-auto">
            {filteredMeetings.length === 0 ? (
              <div className="py-10 text-center text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
                No classes match the selected filters.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[680px]">
                <thead>
                  <tr className="border-b text-[11px] uppercase tracking-wider" style={{ borderColor: 'var(--fernly-border)', color: 'var(--fernly-text-muted)' }}>
                    <th className="py-2.5 pr-3">Class</th>
                    <th className="py-2.5 pr-3">Teacher</th>
                    <th className="py-2.5 pr-3">Platform</th>
                    <th className="py-2.5 pr-3">Schedule</th>
                    <th className="py-2.5 pr-3">Shared With</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMeetings.map((m) => {
                    const pMeta = getProviderMeta(m.provider);
                    const sMeta = getStatusBadge(m.status);
                    return (
                      <tr
                        key={m.id}
                        className="border-b last:border-b-0 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                        style={{ borderColor: 'var(--fernly-border)' }}
                        onClick={() => setSelectedMeeting(m)}
                      >
                        <td className="py-3 pr-3 font-semibold">{m.title}</td>
                        <td className="py-3 pr-3">{m.teacherName}</td>
                        <td className="py-3 pr-3">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${pMeta.badgeClass}`}>
                            {pMeta.label}
                          </span>
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap text-xs">
                          {format(new Date(m.startTime), 'dd MMM yyyy • h:mm a')}
                        </td>
                        <td className="py-3 pr-3 text-xs">
                          {(m.sharedBatches?.length || 0) > 0
                            ? m.sharedBatches?.join(', ')
                            : ''}
                          {(m.sharedStudentCount || 0) > 0
                            ? `${(m.sharedBatches?.length || 0) > 0 ? ' + ' : ''}${m.sharedStudentCount} student(s)`
                            : (m.sharedBatches?.length || 0) === 0
                            ? 'Not shared'
                            : ''}
                        </td>
                        <td className="py-3 pr-3">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${sMeta.cls}`}>
                            {sMeta.label}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedMeeting(m);
                            }}
                            className="px-3 py-1 rounded-full border text-xs font-semibold hover:opacity-80 cursor-pointer"
                            style={{ borderColor: 'var(--fernly-border)' }}
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ) : viewMode === 'month' ? (
          /* Month Grid */
          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="grid grid-cols-7 gap-1 mb-1">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                  <div
                    key={d}
                    className="text-center text-[11px] font-bold uppercase tracking-wider py-1"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthDays.map((day) => {
                  const dayMeetings = getMeetingsForDay(day);
                  const inMonth = isSameMonth(day, cursorDate);
                  const today = isToday(day);
                  return (
                    <div
                      key={day.toISOString()}
                      className={`min-h-[96px] rounded-xl border p-1.5 flex flex-col gap-1 transition-colors ${
                        inMonth ? '' : 'opacity-45'
                      }`}
                      style={{
                        borderColor: today ? 'var(--accent, #0F5132)' : 'var(--fernly-border)',
                        backgroundColor: today ? 'var(--fernly-accent-soft)' : 'transparent',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCursorDate(day);
                          setViewMode('day');
                        }}
                        className="self-start text-[11px] font-bold px-1.5 py-0.5 rounded-md hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      >
                        {format(day, 'd')}
                      </button>
                      <div className="space-y-1">
                        {dayMeetings.slice(0, 3).map((m) => {
                          const pMeta = getProviderMeta(m.provider);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setSelectedMeeting(m)}
                              className={`w-full text-left px-1.5 py-1 rounded-md text-[10px] font-semibold truncate cursor-pointer transition-colors ${pMeta.chipClass}`}
                              title={`${m.title} (${format(new Date(m.startTime), 'h:mm a')})`}
                            >
                              {format(new Date(m.startTime), 'h:mm a')} {m.title}
                            </button>
                          );
                        })}
                        {dayMeetings.length > 3 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCursorDate(day);
                              setViewMode('day');
                            }}
                            className="text-[10px] font-bold px-1 underline cursor-pointer"
                            style={{ color: 'var(--fernly-accent-text)' }}
                          >
                            +{dayMeetings.length - 3} more
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : viewMode === 'week' ? (
          /* Week Grid */
          <div className="overflow-x-auto">
            <div className="grid grid-cols-7 gap-2 min-w-[720px]">
              {weekDays.map((day) => {
                const dayMeetings = getMeetingsForDay(day);
                const today = isToday(day);
                return (
                  <div
                    key={day.toISOString()}
                    className="rounded-2xl border p-2.5 min-h-[240px] flex flex-col gap-2"
                    style={{
                      borderColor: today ? 'var(--accent, #0F5132)' : 'var(--fernly-border)',
                      backgroundColor: today ? 'var(--fernly-accent-soft)' : 'transparent',
                    }}
                  >
                    <div className="border-b pb-1.5" style={{ borderColor: 'var(--fernly-border)' }}>
                      <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--fernly-text-muted)' }}>
                        {format(day, 'EEE')}
                      </p>
                      <p className="text-base font-extrabold">{format(day, 'dd MMM')}</p>
                    </div>
                    {dayMeetings.length === 0 ? (
                      <p className="text-[11px] opacity-50 pt-2">No classes</p>
                    ) : (
                      dayMeetings.map((m) => {
                        const pMeta = getProviderMeta(m.provider);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSelectedMeeting(m)}
                            className={`w-full text-left p-2 rounded-xl text-[11px] space-y-1 cursor-pointer transition-colors ${pMeta.chipClass}`}
                          >
                            <p className="font-bold line-clamp-2">{m.title}</p>
                            <p className="opacity-80">{format(new Date(m.startTime), 'h:mm a')}</p>
                            <span className={`inline-flex px-1.5 py-0.5 rounded text-[9px] font-bold ${pMeta.badgeClass}`}>
                              {pMeta.short}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Day Time-Slot View */
          <div className="space-y-1.5">
            {dayHours.map((hr) => {
              const slotMeetings = filteredMeetings.filter((m) => {
                const start = new Date(m.startTime);
                return !Number.isNaN(start.getTime()) && isSameDay(start, cursorDate) && start.getHours() === hr;
              });
              const slotLabel = format(addDays(startOfDay(cursorDate), 0).setHours(hr, 0, 0, 0), 'h:mm a');
              return (
                <div
                  key={hr}
                  className="grid grid-cols-[72px_1fr] gap-3 items-start border-b pb-2 last:border-b-0"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <span className="text-xs font-semibold pt-1 tabular-nums" style={{ color: 'var(--fernly-text-muted)' }}>
                    {slotLabel}
                  </span>
                  <div className="space-y-2 min-h-[28px]">
                    {slotMeetings.map((m) => {
                      const pMeta = getProviderMeta(m.provider);
                      const sMeta = getStatusBadge(m.status);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMeeting(m)}
                          className={`w-full text-left p-3 rounded-xl flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${pMeta.chipClass}`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm">{m.title}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${pMeta.badgeClass}`}>
                                {pMeta.label}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sMeta.cls}`}>
                                {sMeta.label}
                              </span>
                            </div>
                            <p className="text-xs opacity-80">
                              {format(new Date(m.startTime), 'h:mm a')} – {format(new Date(m.endTime), 'h:mm a')} • {m.teacherName}
                            </p>
                          </div>
                          <span className="text-xs font-bold underline">Details →</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Helpful Empty State */}
        {!loading && filteredMeetings.length === 0 && (
          <div className="rounded-2xl border border-dashed p-6 text-center space-y-2" style={{ borderColor: 'var(--fernly-border)' }}>
            <p className="text-sm font-bold">
              {mode === 'student'
                ? 'No online classes shared with you yet'
                : 'No online classes scheduled yet'}
            </p>
            <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--fernly-text-muted)' }}>
              {mode === 'student'
                ? 'When your teacher shares a Zoom or Google Meet class with you or your batch, it will appear here automatically with a Join Class button.'
                : oauthEnabled
                ? 'Click "Schedule / Add Class" to add a Google Meet or Zoom link immediately, or connect your account in "Integrations & OAuth" to auto-sync.'
                : 'Click "Schedule / Add Class" to add a Google Meet or Zoom link manually and share it with your students or batches.'}
            </p>
          </div>
        )}
      </div>

      {/* Meeting Detail & Sharing Modal */}
      {selectedMeeting && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedMeeting(null);
          }}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border shadow-2xl p-6 space-y-5"
            style={{ backgroundColor: 'var(--fernly-surface)', borderColor: 'var(--fernly-border)' }}
          >
            {(() => {
              const pMeta = getProviderMeta(selectedMeeting.provider);
              const sMeta = getStatusBadge(selectedMeeting.status);
              const launchUrl = isStaff
                ? selectedMeeting.hostUrl || selectedMeeting.joinUrl
                : selectedMeeting.joinUrl;
              return (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${pMeta.badgeClass}`}>
                          {pMeta.label}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${sMeta.cls}`}>
                          {sMeta.label}
                        </span>
                        {selectedMeeting.sharedViaBatch && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border" style={{ borderColor: 'var(--fernly-border)' }}>
                            Batch: {selectedMeeting.sharedViaBatch}
                          </span>
                        )}
                      </div>
                      <h3 className="text-xl font-extrabold leading-snug break-words">
                        {selectedMeeting.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      aria-label="Close class details"
                      onClick={() => setSelectedMeeting(null)}
                      className="p-2 rounded-full border hover:opacity-80 shrink-0 cursor-pointer"
                      style={{ borderColor: 'var(--fernly-border)' }}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2 text-xs sm:text-sm">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 shrink-0" style={{ color: 'var(--fernly-accent-text)' }} />
                      <span>{formatDateTimeRange(selectedMeeting.startTime, selectedMeeting.endTime)} ({selectedMeeting.durationMinutes} min)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 shrink-0" style={{ color: 'var(--fernly-accent-text)' }} />
                      <span>Host: <strong>{selectedMeeting.teacherName}</strong></span>
                    </div>
                    {selectedMeeting.description && (
                      <p className="pt-1 leading-relaxed whitespace-pre-line" style={{ color: 'var(--fernly-text-muted)' }}>
                        {selectedMeeting.description}
                      </p>
                    )}
                  </div>

                  {/* Join link box */}
                  <div
                    className="rounded-2xl border p-3 flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--fernly-text-muted)' }}>
                        Student Join Link
                      </p>
                      <p className="text-xs truncate font-medium">{selectedMeeting.joinUrl}</p>
                    </div>
                    <button
                      type="button"
                      aria-label="Copy join link"
                      onClick={() => handleCopy(`join-${selectedMeeting.id}`, selectedMeeting.joinUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs font-semibold shrink-0 cursor-pointer"
                      style={{ borderColor: 'var(--fernly-border)' }}
                    >
                      {copiedId === `join-${selectedMeeting.id}` ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Primary Action */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={launchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold shadow-xs transition-colors ${pMeta.btnClass}`}
                    >
                      <Video className="w-4 h-4" />
                      <span>{isStaff ? 'Start Class' : 'Join Class'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    {isStaff && selectedMeeting.hostUrl && selectedMeeting.hostUrl !== selectedMeeting.joinUrl && (
                      <a
                        href={selectedMeeting.joinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-xs font-semibold hover:opacity-80"
                        style={{ borderColor: 'var(--fernly-border)' }}
                      >
                        <span>Open Student Join Link</span>
                      </a>
                    )}
                    {isStaff && (
                      <button
                        type="button"
                        disabled={deletingId === selectedMeeting.id}
                        onClick={() => handleDeleteMeeting(selectedMeeting)}
                        className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-500/10 disabled:opacity-60 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{deletingId === selectedMeeting.id ? 'Deleting...' : 'Delete'}</span>
                      </button>
                    )}
                  </div>

                  {/* Targeted Student & Batch Sharing (Teacher & Admin ONLY) */}
                  {isStaff && (
                    <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--fernly-border)' }}>
                      <h4 className="text-sm font-bold">Share with Batches or Specific Students</h4>

                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--fernly-text-muted)' }}>
                          Batches
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {availableBatches.map((b) => {
                            const active = shareBatches.includes(b.name);
                            return (
                              <button
                                key={b.name}
                                type="button"
                                onClick={() => setShareBatches((prev) => toggleItem(prev, b.name))}
                                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                                  active ? 'text-white border-transparent' : 'hover:opacity-80'
                                }`}
                                style={
                                  active
                                    ? { backgroundColor: 'var(--accent, #0F5132)' }
                                    : { borderColor: 'var(--fernly-border)' }
                                }
                              >
                                {active ? '✓ ' : '+ '}
                                {b.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--fernly-text-muted)' }}>
                          Specific Students ({shareStudentKeys.length} selected)
                        </p>
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                          <input
                            type="text"
                            value={studentSearch}
                            onChange={(e) => setStudentSearch(e.target.value)}
                            placeholder="Search student by name, email, batch, or code..."
                            className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs bg-transparent"
                            style={{ borderColor: 'var(--fernly-border)' }}
                          />
                        </div>
                        <div
                          className="max-h-40 overflow-y-auto rounded-xl border divide-y"
                          style={{ borderColor: 'var(--fernly-border)' }}
                        >
                          {filteredModalStudents.length === 0 ? (
                            <p className="p-3 text-xs text-center" style={{ color: 'var(--fernly-text-muted)' }}>
                              No matching students found.
                            </p>
                          ) : (
                            filteredModalStudents.map((s) => {
                              const key = getStudentKey(s);
                              const checked = shareStudentKeys.includes(key);
                              return (
                                <label
                                  key={key}
                                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => setShareStudentKeys((prev) => toggleItem(prev, key))}
                                    />
                                    <span className="truncate font-medium">{s.name}</span>
                                    {s.batch && (
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 shrink-0">
                                        {s.batch}
                                      </span>
                                    )}
                                  </span>
                                  {s.studentCode && (
                                    <span className="text-[10px] opacity-60 shrink-0">{s.studentCode}</span>
                                  )}
                                </label>
                              );
                            })
                          )}
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={savingShare}
                          onClick={handleSaveSharing}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                          style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                        >
                          {savingShare ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                          <span>{savingShare ? 'Saving...' : 'Save Sharing'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Schedule / Add Class Modal (Teacher & Admin) */}
      {createOpen && isStaff && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <form
            onSubmit={handleCreateMeeting}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border shadow-2xl p-6 space-y-4"
            style={{ backgroundColor: 'var(--fernly-surface)', borderColor: 'var(--fernly-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold">Schedule / Add Online Class</h3>
              <button
                type="button"
                aria-label="Close schedule modal"
                onClick={() => setCreateOpen(false)}
                className="p-2 rounded-full border hover:opacity-80 cursor-pointer"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 px-3 py-2 text-xs font-semibold">
                {createError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="sm:col-span-2 space-y-1">
                <span className="font-semibold">Class Title *</span>
                <input
                  required
                  type="text"
                  value={createForm.title}
                  onChange={(e) => setCreateForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Spoken English Roleplay — B1 Evening"
                  className="w-full px-3 py-2 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--fernly-border)' }}
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Platform *</span>
                <select
                  value={createForm.provider}
                  onChange={(e) => setCreateForm((f) => ({ ...f, provider: e.target.value as MeetingProvider }))}
                  className="w-full px-3 py-2 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <option value="google_meet">Google Meet</option>
                  <option value="zoom">Zoom</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Duration</span>
                <select
                  value={createForm.durationMinutes}
                  onChange={(e) => setCreateForm((f) => ({ ...f, durationMinutes: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                  <option value={90}>90 minutes</option>
                  <option value={120}>120 minutes</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Date *</span>
                <input
                  required
                  type="date"
                  value={createForm.date}
                  onChange={(e) => setCreateForm((f) => ({ ...f, date: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--fernly-border)' }}
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Start Time *</span>
                <input
                  required
                  type="time"
                  value={createForm.time}
                  onChange={(e) => setCreateForm((f) => ({ ...f, time: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--fernly-border)' }}
                />
              </label>

              {mode === 'admin' && teacherOptions.length > 0 && (
                <label className="sm:col-span-2 space-y-1">
                  <span className="font-semibold">Assign Host Teacher</span>
                  <select
                    value={createForm.teacherEmail}
                    onChange={(e) => setCreateForm((f) => ({ ...f, teacherEmail: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent"
                    style={{ borderColor: 'var(--fernly-border)' }}
                  >
                    <option value="">Myself ({currentUser.name})</option>
                    {teacherOptions.map((t) => (
                      <option key={t.email} value={t.email}>
                        {t.name} ({t.email})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="sm:col-span-2 space-y-1">
                <span className="font-semibold">Student Join URL (HTTPS) *</span>
                <input
                  required
                  type="url"
                  value={createForm.joinUrl}
                  onChange={(e) => setCreateForm((f) => ({ ...f, joinUrl: e.target.value }))}
                  placeholder={
                    createForm.provider === 'zoom'
                      ? 'https://zoom.us/j/1234567890'
                      : 'https://meet.google.com/abc-defg-hij'
                  }
                  className="w-full px-3 py-2 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--fernly-border)' }}
                />
              </label>

              <label className="sm:col-span-2 space-y-1">
                <span className="font-semibold">Teacher Host / Start URL (Optional, hidden from students)</span>
                <input
                  type="url"
                  value={createForm.hostUrl}
                  onChange={(e) => setCreateForm((f) => ({ ...f, hostUrl: e.target.value }))}
                  placeholder="https://zoom.us/s/..."
                  className="w-full px-3 py-2 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--fernly-border)' }}
                />
              </label>

              <label className="sm:col-span-2 space-y-1">
                <span className="font-semibold">Description / Agenda</span>
                <textarea
                  rows={2}
                  value={createForm.description}
                  onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Topics, preparation notes, or worksheet reference..."
                  className="w-full px-3 py-2 rounded-xl border bg-transparent resize-none"
                  style={{ borderColor: 'var(--fernly-border)' }}
                />
              </label>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-semibold">Share with Batches</p>
              <div className="flex flex-wrap gap-2">
                {availableBatches.map((b) => {
                  const active = createForm.batches.includes(b.name);
                  return (
                    <button
                      key={b.name}
                      type="button"
                      onClick={() =>
                        setCreateForm((f) => ({ ...f, batches: toggleItem(f.batches, b.name) }))
                      }
                      className={`px-3 py-1.5 rounded-full border font-semibold cursor-pointer ${
                        active ? 'text-white border-transparent' : ''
                      }`}
                      style={
                        active
                          ? { backgroundColor: 'var(--accent, #0F5132)' }
                          : { borderColor: 'var(--fernly-border)' }
                      }
                    >
                      {active ? '✓ ' : '+ '}
                      {b.name}
                    </button>
                  );
                })}
              </div>

              {availableStudents.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  <p className="font-semibold">Or Specific Students ({createForm.studentKeys.length} selected)</p>
                  <input
                    type="text"
                    value={createStudentSearch}
                    onChange={(e) => setCreateStudentSearch(e.target.value)}
                    placeholder="Filter students..."
                    className="w-full px-3 py-1.5 rounded-xl border bg-transparent"
                    style={{ borderColor: 'var(--fernly-border)' }}
                  />
                  <div className="max-h-32 overflow-y-auto rounded-xl border divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                    {filteredCreateStudents.map((s) => {
                      const key = getStudentKey(s);
                      const checked = createForm.studentKeys.includes(key);
                      return (
                        <label
                          key={key}
                          className="flex items-center gap-2 px-3 py-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCreateForm((f) => ({
                                ...f,
                                studentKeys: toggleItem(f.studentKeys, key),
                              }))
                            }
                          />
                          <span className="font-medium truncate">{s.name}</span>
                          {s.batch && <span className="text-[10px] opacity-60">{s.batch}</span>}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-full border text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{creating ? 'Saving...' : 'Schedule & Share Class'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
