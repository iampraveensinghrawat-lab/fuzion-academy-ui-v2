'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import toast, { Toaster } from 'react-hot-toast';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  ExternalLink,
  FileText,
  Film,
  HardDrive,
  Info,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
  Youtube,
} from 'lucide-react';
import LecturePlayer from '@/components/lectures/LecturePlayer';
import { useModalEscape } from '@/lib/useModalEscape';
import {
  LectureWatchStatusResponse,
  LectureWatchStudentItem,
  StaffLectureItem,
  parseLectureVideoUrl,
  validateSafeNotesUrl,
} from '@/lib/videoParser';

export interface StaffRecordedLecturesTabProps {
  batches: Array<{ id: string; name: string }>;
}

type StatusFilter = 'all' | 'published' | 'draft' | 'expired';
type ExpiryPreset = 'never' | '7d' | '14d' | '30d' | 'custom';
type WatchDrawerFilter = 'all' | 'absent' | 'unwatched' | 'watched';

interface LectureFormState {
  batchId: string;
  classDate: string;
  title: string;
  description: string;
  rawUrl: string;
  durationMinutes: string;
  notesUrl: string;
  isPublished: boolean;
  expiryPreset: ExpiryPreset;
  customExpiryDate: string;
}

function getTodayIstDate(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function addDaysToDate(dateStr: string, days: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getTodayIstDate();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function resolveExpiryForPayload(form: LectureFormState): string | null {
  if (form.expiryPreset === 'never') return null;
  if (form.expiryPreset === '7d') return addDaysToDate(form.classDate, 7);
  if (form.expiryPreset === '14d') return addDaysToDate(form.classDate, 14);
  if (form.expiryPreset === '30d') return addDaysToDate(form.classDate, 30);
  const custom = form.customExpiryDate.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(custom) ? custom : null;
}

function formatDateBadge(dateStr: string): { weekday: string; day: string; monthYear: string; full: string } {
  if (!dateStr) return { weekday: '', day: '--', monthYear: '', full: '—' };
  const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { weekday: '', day: dateStr, monthYear: '', full: dateStr };
  }
  return {
    weekday: parsed.toLocaleDateString('en-IN', { weekday: 'short' }),
    day: parsed.toLocaleDateString('en-IN', { day: '2-digit' }),
    monthYear: parsed.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
    full: parsed.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }),
  };
}

function formatShortTimestamp(iso: string | null): string {
  if (!iso) return 'Not watched';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Watched';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getDaysUntilExpiry(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const parsed = new Date(expiresAt);
  if (Number.isNaN(parsed.getTime())) return null;
  const diffMs = parsed.getTime() - Date.now();
  return Math.ceil(diffMs / 86_400_000);
}

function getLectureStatus(lecture: StaffLectureItem): 'published' | 'draft' | 'expired' {
  if (lecture.isExpired) return 'expired';
  return lecture.isPublished ? 'published' : 'draft';
}

function buildInitialForm(defaultBatch: string, editing?: StaffLectureItem | null): LectureFormState {
  if (editing) {
    const expiryDateSlice = editing.expiresAt ? editing.expiresAt.slice(0, 10) : '';
    return {
      batchId: editing.batchId || defaultBatch,
      classDate: editing.classDate ? editing.classDate.slice(0, 10) : getTodayIstDate(),
      title: editing.title || '',
      description: editing.description || '',
      rawUrl: editing.rawUrl || '',
      durationMinutes: editing.durationMinutes ? String(editing.durationMinutes) : '',
      notesUrl: editing.notesUrl || '',
      isPublished: Boolean(editing.isPublished),
      expiryPreset: expiryDateSlice ? 'custom' : 'never',
      customExpiryDate: expiryDateSlice,
    };
  }
  return {
    batchId: defaultBatch,
    classDate: getTodayIstDate(),
    title: '',
    description: '',
    rawUrl: '',
    durationMinutes: '',
    notesUrl: '',
    isPublished: true,
    expiryPreset: 'never',
    customExpiryDate: '',
  };
}

function LecturesSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading recorded lectures">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="animate-pulse rounded-2xl border p-4 sm:p-5"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="h-16 w-16 shrink-0 rounded-xl bg-[var(--fernly-canvas)]" />
              <div className="space-y-2.5 pt-0.5">
                <div className="h-4 w-52 rounded-md bg-[var(--fernly-canvas)]" />
                <div className="flex gap-2">
                  <div className="h-5 w-20 rounded-full bg-[var(--fernly-canvas)]" />
                  <div className="h-5 w-24 rounded-full bg-[var(--fernly-canvas)]" />
                  <div className="h-5 w-16 rounded-full bg-[var(--fernly-canvas)]" />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-9 w-32 rounded-xl bg-[var(--fernly-canvas)]" />
              <div className="h-9 w-24 rounded-xl bg-[var(--fernly-canvas)]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function StaffRecordedLecturesTab({ batches }: StaffRecordedLecturesTabProps) {
  const [mounted, setMounted] = useState(false);
  const [lectures, setLectures] = useState<StaffLectureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Filters
  const [batchFilter, setBatchFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLecture, setEditingLecture] = useState<StaffLectureItem | null>(null);
  const [form, setForm] = useState<LectureFormState>(() =>
    buildInitialForm(batches[0]?.name || '')
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Preview Player Modal
  const [previewLecture, setPreviewLecture] = useState<StaffLectureItem | null>(null);

  // Watch Status Drawer
  const [watchDrawerLecture, setWatchDrawerLecture] = useState<StaffLectureItem | null>(null);
  const [watchStatus, setWatchStatus] = useState<LectureWatchStatusResponse | null>(null);
  const [watchLoading, setWatchLoading] = useState(false);
  const [watchError, setWatchError] = useState<string | null>(null);
  const [watchFilter, setWatchFilter] = useState<WatchDrawerFilter>('all');

  // Row mutations
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Body scroll lock while any portal overlay is open
  const anyOverlayOpen = Boolean(modalOpen || previewLecture || watchDrawerLecture);
  useEffect(() => {
    if (!anyOverlayOpen || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [anyOverlayOpen]);

  useModalEscape(anyOverlayOpen, () => {
    if (previewLecture) {
      setPreviewLecture(null);
    } else if (watchDrawerLecture) {
      setWatchDrawerLecture(null);
    } else if (modalOpen && !saving) {
      setModalOpen(false);
    }
  });

  const batchOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const b of batches) {
      const clean = b.name?.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    }
    for (const l of lectures) {
      const clean = l.batchId?.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    }
    return list;
  }, [batches, lectures]);

  const loadLectures = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setFetchError(null);

      try {
        const params = new URLSearchParams();
        if (batchFilter && batchFilter !== 'all') params.set('batch', batchFilter);
        if (monthFilter) params.set('month', monthFilter);
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (debouncedSearch) params.set('q', debouncedSearch);
        params.set('t', String(Date.now()));

        const res = await fetch(`/api/lectures?${params.toString()}`, {
          cache: 'no-store',
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Could not load recorded lectures.');
        }
        setLectures(Array.isArray(data.lectures) ? data.lectures : []);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Network error while loading recorded lectures.';
        setFetchError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [batchFilter, monthFilter, statusFilter, debouncedSearch]
  );

  useEffect(() => {
    loadLectures();
  }, [loadLectures]);

  const parsedPreviewUrl = useMemo(() => {
    const trimmed = form.rawUrl.trim();
    if (!trimmed) return null;
    return parseLectureVideoUrl(trimmed);
  }, [form.rawUrl]);

  const notesValidation = useMemo(() => {
    const trimmed = form.notesUrl.trim();
    if (!trimmed) return { ok: true as const, url: null };
    return validateSafeNotesUrl(trimmed);
  }, [form.notesUrl]);

  const openAddModal = () => {
    setEditingLecture(null);
    setForm(buildInitialForm(batchFilter !== 'all' ? batchFilter : batchOptions[0] || ''));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (lecture: StaffLectureItem) => {
    setEditingLecture(lecture);
    setForm(buildInitialForm(batchOptions[0] || lecture.batchId, lecture));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveLecture = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.batchId.trim()) {
      setFormError('Please select a batch for this recording.');
      return;
    }
    if (!form.classDate.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(form.classDate.trim())) {
      setFormError('Please pick a valid class date.');
      return;
    }
    if (!form.title.trim()) {
      setFormError('Please enter a topic title.');
      return;
    }

    const parsedVideo = parseLectureVideoUrl(form.rawUrl.trim());
    if (!parsedVideo.ok) {
      setFormError(parsedVideo.error);
      return;
    }

    const safeNotes = validateSafeNotesUrl(form.notesUrl.trim());
    if (!safeNotes.ok) {
      setFormError(safeNotes.error);
      return;
    }

    let durationMinutes: number | null = null;
    if (form.durationMinutes.trim() !== '') {
      const n = Number(form.durationMinutes.trim());
      if (!Number.isFinite(n) || n < 1 || n > 600) {
        setFormError('Duration must be between 1 and 600 minutes.');
        return;
      }
      durationMinutes = Math.round(n);
    }

    if (form.expiryPreset === 'custom' && !/^\d{4}-\d{2}-\d{2}$/.test(form.customExpiryDate.trim())) {
      setFormError('Please choose a custom expiry date or select Never.');
      return;
    }

    const payload = {
      ...(editingLecture ? { id: editingLecture.id } : {}),
      batchId: form.batchId.trim(),
      title: form.title.trim(),
      description: form.description.trim() || null,
      classDate: form.classDate.trim(),
      rawUrl: form.rawUrl.trim(),
      durationMinutes,
      notesUrl: safeNotes.url,
      isPublished: form.isPublished,
      expiresAt: resolveExpiryForPayload(form),
    };

    setSaving(true);
    try {
      const res = await fetch('/api/lectures', {
        method: editingLecture ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || 'Could not save recording. Please check the fields and retry.');
        return;
      }

      toast.success(editingLecture ? 'Recording updated.' : 'Recording added to library.');
      setModalOpen(false);
      setEditingLecture(null);
      await loadLectures(true);
    } catch {
      setFormError('Network error while saving recording. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (lecture: StaffLectureItem) => {
    const nextPublished = !lecture.isPublished;
    setTogglingId(lecture.id);
    try {
      const res = await fetch('/api/lectures', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id: lecture.id, isPublished: nextPublished }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not update publish status.');
        return;
      }
      setLectures((prev) =>
        prev.map((item) =>
          item.id === lecture.id ? (data.lecture || { ...item, isPublished: nextPublished }) : item
        )
      );
      toast.success(nextPublished ? 'Recording published to students.' : 'Recording moved to draft.');
    } catch {
      toast.error('Network error while updating publish status.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteLecture = async (lectureId: string) => {
    setDeletingId(lectureId);
    try {
      const res = await fetch(`/api/lectures?id=${encodeURIComponent(lectureId)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not delete recording.');
        return;
      }
      setLectures((prev) => prev.filter((item) => item.id !== lectureId));
      setConfirmDeleteId(null);
      toast.success('Recording deleted.');
    } catch {
      toast.error('Network error while deleting recording.');
    } finally {
      setDeletingId(null);
    }
  };

  const openWatchDrawer = async (lecture: StaffLectureItem) => {
    setWatchDrawerLecture(lecture);
    setWatchStatus(null);
    setWatchError(null);
    setWatchFilter('all');
    setWatchLoading(true);
    try {
      const res = await fetch(`/api/lectures/${encodeURIComponent(lecture.id)}/watch-status?t=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not load watch status.');
      }
      setWatchStatus(data as LectureWatchStatusResponse);
    } catch (err) {
      setWatchError(err instanceof Error ? err.message : 'Network error loading watch status.');
    } finally {
      setWatchLoading(false);
    }
  };

  const hasActiveFilters =
    batchFilter !== 'all' || monthFilter !== '' || statusFilter !== 'all' || searchInput.trim() !== '';

  const resetFilters = () => {
    setBatchFilter('all');
    setMonthFilter('');
    setStatusFilter('all');
    setSearchInput('');
    setDebouncedSearch('');
  };

  const summary = useMemo(() => {
    let published = 0;
    let draft = 0;
    let expired = 0;
    let pendingCatchUp = 0;
    for (const l of lectures) {
      const status = getLectureStatus(l);
      if (status === 'published') published += 1;
      else if (status === 'draft') draft += 1;
      else expired += 1;
      pendingCatchUp += Math.max(0, (l.absentCount || 0) - (l.absentCaughtUpCount || 0));
    }
    return { total: lectures.length, published, draft, expired, pendingCatchUp };
  }, [lectures]);

  const watchStudentsGrouped = useMemo(() => {
    const all = watchStatus?.students || [];
    const filtered = all.filter((s) => {
      if (watchFilter === 'absent') return s.wasAbsentOnClassDate;
      if (watchFilter === 'watched') return s.watched;
      if (watchFilter === 'unwatched') return !s.watched;
      return true;
    });
    const watched: LectureWatchStudentItem[] = [];
    const unwatched: LectureWatchStudentItem[] = [];
    for (const student of filtered) {
      if (student.watched) watched.push(student);
      else unwatched.push(student);
    }
    return { totalFiltered: filtered.length, watched, unwatched };
  }, [watchStatus, watchFilter]);

  return (
    <div className="space-y-5">
      <Toaster
        position="bottom-right"
        containerStyle={{ zIndex: 1100 }}
        toastOptions={{
          style: {
            background: 'var(--fernly-surface)',
            color: 'var(--fernly-text)',
            border: '1px solid var(--fernly-border)',
            fontSize: '13px',
          },
        }}
      />

      {/* Header */}
      <div
        className="flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div className="space-y-1">
          <h2
            className="flex items-center gap-2 text-lg font-bold tracking-tight sm:text-xl"
            style={{ color: 'var(--fernly-text)', letterSpacing: '-0.02em' }}
          >
            <Film className="h-5 w-5 shrink-0" style={{ color: 'var(--fernly-accent-text)' }} />
            Recorded Lectures Library
          </h2>
          <p className="max-w-2xl text-xs sm:text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
            Publish YouTube Unlisted or Google Drive class recordings for each batch and monitor who has caught up.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadLectures(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer sm:text-sm"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            <Plus className="h-4 w-4" />
            Add Recording
          </button>
        </div>
      </div>

      {/* Compact inline operational summary bar */}
      <div
        className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border px-4 py-2.5 text-xs tabular-nums"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
          color: 'var(--fernly-text-muted)',
        }}
      >
        <span>
          <strong className="font-semibold" style={{ color: 'var(--fernly-text)' }}>
            {summary.total}
          </strong>{' '}
          {summary.total === 1 ? 'recording' : 'recordings'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
          <strong className="font-semibold" style={{ color: 'var(--fernly-text)' }}>
            {summary.published}
          </strong>{' '}
          published
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
          <strong className="font-semibold" style={{ color: 'var(--fernly-text)' }}>
            {summary.draft}
          </strong>{' '}
          draft
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          <strong className="font-semibold" style={{ color: 'var(--fernly-text)' }}>
            {summary.expired}
          </strong>{' '}
          expired
        </span>
        {summary.pendingCatchUp > 0 && (
          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            <strong className="font-semibold">{summary.pendingCatchUp}</strong> absent catch-up pending
          </span>
        )}
      </div>

      {/* Filters */}
      <div
        className="rounded-2xl border p-3.5 sm:p-4"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--fernly-text-muted)' }}
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by topic..."
              aria-label="Search recordings by topic"
              className="w-full rounded-xl border py-2 pl-9 pr-3 text-xs outline-none transition-colors focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              aria-label="Filter by batch"
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none transition-colors focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <option value="all">All Batches</option>
              {batchOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter by month"
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none transition-colors focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            />
          </div>

          <div className="flex items-center gap-2 lg:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filter by status"
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none transition-colors focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <option value="all">All Statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="expired">Expired</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold transition-opacity hover:opacity-80 cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text-muted)',
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <LecturesSkeleton />
      ) : fetchError ? (
        <div
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border px-6 py-12 text-center"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <AlertCircle className="h-7 w-7 text-rose-600 dark:text-rose-400" />
          <div className="space-y-1">
            <p className="text-sm font-semibold" style={{ color: 'var(--fernly-text)' }}>
              Unable to load recordings
            </p>
            <p className="max-w-md text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
              {fetchError}
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadLectures()}
            className="mt-1 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try Again
          </button>
        </div>
      ) : lectures.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-6 py-14 text-center"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl"
            style={{
              backgroundColor: 'var(--fernly-accent-soft)',
              color: 'var(--fernly-accent-text)',
            }}
          >
            <Film className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold" style={{ color: 'var(--fernly-text)' }}>
              {hasActiveFilters ? 'No recordings match your filters' : 'No class recordings yet'}
            </p>
            <p className="max-w-sm text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
              {hasActiveFilters
                ? 'Try clearing a filter or searching with another topic keyword.'
                : 'Add your first YouTube Unlisted or Google Drive recording so students can catch up on missed classes.'}
            </p>
          </div>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-1 rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              Clear Filters
            </button>
          ) : (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-1 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--fernly-accent)' }}
            >
              <Plus className="h-4 w-4" />
              Add First Recording
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {lectures.map((lecture) => {
            const dateBadge = formatDateBadge(lecture.classDate);
            const status = getLectureStatus(lecture);
            const daysLeft = getDaysUntilExpiry(lecture.expiresAt);
            const pendingAbsent = Math.max(0, (lecture.absentCount || 0) - (lecture.absentCaughtUpCount || 0));
            const safeNotes = lecture.notesUrl ? validateSafeNotesUrl(lecture.notesUrl) : { ok: false as const, error: '' };
            const isConfirmingDelete = confirmDeleteId === lecture.id;
            const isBusy = togglingId === lecture.id || deletingId === lecture.id;

            return (
              <article
                key={lecture.id}
                className="rounded-2xl border p-4 transition-colors sm:p-5"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Date badge + Details */}
                  <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
                    <div
                      className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl border text-center tabular-nums"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <span
                        className="text-[10px] font-semibold uppercase"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {dateBadge.weekday}
                      </span>
                      <span
                        className="text-lg font-bold leading-tight"
                        style={{ color: 'var(--fernly-text)' }}
                      >
                        {dateBadge.day}
                      </span>
                      <span
                        className="text-[10px] leading-tight"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {dateBadge.monthYear.split(' ')[0]}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <h3
                        className="truncate text-sm font-bold sm:text-base"
                        style={{ color: 'var(--fernly-text)' }}
                      >
                        {lecture.title}
                      </h3>

                      {lecture.description && (
                        <p
                          className="line-clamp-1 max-w-2xl text-xs"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          {lecture.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] font-semibold">
                        {/* Batch pill */}
                        <span
                          className="inline-flex items-center rounded-full px-2.5 py-0.5"
                          style={{
                            backgroundColor: 'var(--fernly-accent-soft)',
                            color: 'var(--fernly-accent-text)',
                          }}
                        >
                          {lecture.batchId}
                        </span>

                        {/* Provider badge */}
                        <span
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text-muted)',
                          }}
                        >
                          {lecture.provider === 'youtube' ? (
                            <>
                              <Youtube className="h-3 w-3 text-rose-600 dark:text-rose-400" />
                              YouTube Unlisted
                            </>
                          ) : (
                            <>
                              <HardDrive className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                              Google Drive
                            </>
                          )}
                        </span>

                        {/* Status badge */}
                        {status === 'published' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Published
                          </span>
                        )}
                        {status === 'draft' && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-text-muted)',
                            }}
                          >
                            <EyeOff className="h-3 w-3" />
                            Draft
                          </span>
                        )}
                        {status === 'expired' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300">
                            <AlertCircle className="h-3 w-3" />
                            Expired
                          </span>
                        )}

                        {lecture.durationMinutes && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium tabular-nums"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            <Clock className="h-3 w-3" />
                            {lecture.durationMinutes} min
                          </span>
                        )}

                        {daysLeft !== null && !lecture.isExpired && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium tabular-nums ${
                              daysLeft <= 3
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                                : ''
                            }`}
                            style={
                              daysLeft > 3
                                ? { color: 'var(--fernly-text-muted)' }
                                : undefined
                            }
                          >
                            <Calendar className="h-3 w-3" />
                            {daysLeft <= 0 ? 'Expires today' : `Expires in ${daysLeft}d`}
                          </span>
                        )}

                        {safeNotes.ok && safeNotes.url && (
                          <a
                            href={safeNotes.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 transition-opacity hover:opacity-80"
                            style={{
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-accent-text)',
                            }}
                          >
                            <FileText className="h-3 w-3" />
                            Notes
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Watch Progress + Controls */}
                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
                    <button
                      type="button"
                      onClick={() => openWatchDrawer(lecture)}
                      className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold tabular-nums transition-opacity hover:opacity-85 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      <Users className="h-3.5 w-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
                      <span>
                        {lecture.watchedCount} / {lecture.totalBatchStudents} watched
                      </span>
                      {lecture.absentCount > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                            pendingAbsent > 0
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                          }`}
                        >
                          {pendingAbsent > 0
                            ? `${pendingAbsent} absent left`
                            : `${lecture.absentCount} absent caught up`}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewLecture(lecture)}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
                      style={{ backgroundColor: 'var(--fernly-accent)' }}
                    >
                      <Play className="h-3.5 w-3.5" />
                      Preview
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTogglePublish(lecture)}
                      disabled={isBusy}
                      title={lecture.isPublished ? 'Move to Draft' : 'Publish to Students'}
                      aria-label={lecture.isPublished ? 'Move to Draft' : 'Publish to Students'}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      {togglingId === lecture.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : lecture.isPublished ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(lecture)}
                      disabled={isBusy}
                      title="Edit recording"
                      aria-label="Edit recording"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    {isConfirmingDelete ? (
                      <div className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-2 py-1 dark:border-rose-800 dark:bg-rose-950/40">
                        <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                          Delete?
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteLecture(lecture.id)}
                          disabled={deletingId === lecture.id}
                          className="rounded-lg bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                        >
                          {deletingId === lecture.id ? 'Removing...' : 'Yes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={deletingId === lecture.id}
                          className="rounded-lg px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/40 cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(lecture.id)}
                        disabled={isBusy}
                        title="Delete recording"
                        aria-label="Delete recording"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Recording Modal */}
      {mounted &&
        modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[999] flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lecture-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !saving) setModalOpen(false);
            }}
          >
            <div
              className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              {/* Modal Header */}
              <div
                className="flex items-center justify-between border-b px-5 py-4"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div>
                  <h3 id="lecture-modal-title" className="text-base font-bold sm:text-lg">
                    {editingLecture ? 'Edit Recording' : 'Add Recording'}
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    Paste a YouTube Unlisted or Google Drive link to auto-generate a student-safe player.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !saving && setModalOpen(false)}
                  aria-label="Close modal"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-opacity hover:opacity-80 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text-muted)',
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleSaveLecture} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {formError && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Video URL + Live Detection & Preview */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="lecture-raw-url"
                      className="text-xs font-semibold"
                      style={{ color: 'var(--fernly-text)' }}
                    >
                      Video URL <span className="text-rose-500">*</span>
                    </label>
                    {parsedPreviewUrl?.ok && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft)',
                          color: 'var(--fernly-accent-text)',
                        }}
                      >
                        {parsedPreviewUrl.provider === 'youtube' ? (
                          <>
                            <Youtube className="h-3 w-3 text-rose-600 dark:text-rose-400" />
                            YouTube Unlisted
                          </>
                        ) : (
                          <>
                            <HardDrive className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                            Google Drive
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  <input
                    id="lecture-raw-url"
                    type="url"
                    required
                    value={form.rawUrl}
                    onChange={(e) => setForm((prev) => ({ ...prev, rawUrl: e.target.value }))}
                    placeholder="https://youtu.be/... or https://drive.google.com/file/d/.../view"
                    className="w-full rounded-xl border px-3.5 py-2.5 text-xs outline-none transition-colors focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor:
                        parsedPreviewUrl && !parsedPreviewUrl.ok
                          ? 'rgb(225 29 72)'
                          : 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />

                  {parsedPreviewUrl && !parsedPreviewUrl.ok && (
                    <p className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      {parsedPreviewUrl.error}
                    </p>
                  )}

                  {parsedPreviewUrl?.ok && parsedPreviewUrl.provider === 'gdrive' && (
                    <div
                      className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text-muted)',
                      }}
                    >
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--fernly-accent-text)' }} />
                      <span>
                        Make sure Drive sharing is set to &apos;Anyone with the link can view&apos; so students can play it.
                      </span>
                    </div>
                  )}

                  {parsedPreviewUrl?.ok && (
                    <div className="pt-1">
                      <p className="mb-1.5 text-[11px] font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                        Live Preview
                      </p>
                      <div className="max-w-md">
                        <LecturePlayer
                          embedUrl={parsedPreviewUrl.embedUrl}
                          provider={parsedPreviewUrl.provider}
                          title={form.title.trim() || 'Recording preview'}
                          compact
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Batch + Class Date */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="lecture-batch" className="text-xs font-semibold">
                      Batch <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="lecture-batch"
                      required
                      value={form.batchId}
                      onChange={(e) => setForm((prev) => ({ ...prev, batchId: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      {batchOptions.length === 0 ? (
                        <option value="">No batches available</option>
                      ) : (
                        batchOptions.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="lecture-date" className="text-xs font-semibold">
                      Class Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="lecture-date"
                      type="date"
                      required
                      value={form.classDate}
                      onChange={(e) => setForm((prev) => ({ ...prev, classDate: e.target.value }))}
                      className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </div>
                </div>

                {/* Topic Title */}
                <div className="space-y-1.5">
                  <label htmlFor="lecture-title" className="text-xs font-semibold">
                    Topic Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="lecture-title"
                    type="text"
                    required
                    maxLength={180}
                    value={form.title}
                    onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                    placeholder="e.g., Conditional Sentences & Speaking Drill"
                    className="w-full rounded-xl border px-3.5 py-2.5 text-xs outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>

                {/* Description */}
                <div className="space-y-1.5">
                  <label htmlFor="lecture-description" className="text-xs font-semibold">
                    Description <span className="font-normal" style={{ color: 'var(--fernly-text-muted)' }}>(optional)</span>
                  </label>
                  <textarea
                    id="lecture-description"
                    rows={2}
                    maxLength={1000}
                    value={form.description}
                    onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Key grammar points covered or homework instructions..."
                    className="w-full resize-none rounded-xl border px-3.5 py-2 text-xs outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>

                {/* Duration + Notes URL */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label htmlFor="lecture-duration" className="text-xs font-semibold">
                      Duration (mins)
                    </label>
                    <input
                      id="lecture-duration"
                      type="number"
                      min={1}
                      max={600}
                      value={form.durationMinutes}
                      onChange={(e) => setForm((prev) => ({ ...prev, durationMinutes: e.target.value }))}
                      placeholder="45"
                      className="w-full rounded-xl border px-3 py-2.5 text-xs tabular-nums outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label htmlFor="lecture-notes-url" className="text-xs font-semibold">
                      Notes / PDF URL <span className="font-normal" style={{ color: 'var(--fernly-text-muted)' }}>(optional)</span>
                    </label>
                    <input
                      id="lecture-notes-url"
                      type="text"
                      value={form.notesUrl}
                      onChange={(e) => setForm((prev) => ({ ...prev, notesUrl: e.target.value }))}
                      placeholder="https://... or /api/pdf?..."
                      className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: !notesValidation.ok ? 'rgb(225 29 72)' : 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                    {!notesValidation.ok && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">
                        {notesValidation.error}
                      </p>
                    )}
                  </div>
                </div>

                {/* Publish Toggle + Auto-Expire */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="lecture-expiry-preset" className="text-xs font-semibold">
                      Auto-Expire After
                    </label>
                    <select
                      id="lecture-expiry-preset"
                      value={form.expiryPreset}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          expiryPreset: e.target.value as ExpiryPreset,
                        }))
                      }
                      className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      <option value="never">Never</option>
                      <option value="7d">7 Days</option>
                      <option value="14d">14 Days</option>
                      <option value="30d">30 Days</option>
                      <option value="custom">Custom Date</option>
                    </select>

                    {form.expiryPreset === 'custom' && (
                      <input
                        type="date"
                        value={form.customExpiryDate}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, customExpiryDate: e.target.value }))
                        }
                        aria-label="Custom expiry date"
                        className="mt-2 w-full rounded-xl border px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]/30 sm:text-sm"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold">Visibility</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.isPublished}
                      onClick={() =>
                        setForm((prev) => ({ ...prev, isPublished: !prev.isPublished }))
                      }
                      className="flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer sm:text-sm"
                      style={{
                        backgroundColor: form.isPublished
                          ? 'var(--fernly-accent-soft)'
                          : 'var(--fernly-canvas)',
                        borderColor: form.isPublished
                          ? 'var(--fernly-accent)'
                          : 'var(--fernly-border)',
                        color: form.isPublished
                          ? 'var(--fernly-accent-text)'
                          : 'var(--fernly-text-muted)',
                      }}
                    >
                      <span className="inline-flex items-center gap-2">
                        {form.isPublished ? (
                          <Eye className="h-4 w-4" />
                        ) : (
                          <EyeOff className="h-4 w-4" />
                        )}
                        {form.isPublished ? 'Published to batch' : 'Saved as draft'}
                      </span>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          form.isPublished ? '' : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                        style={
                          form.isPublished
                            ? { backgroundColor: 'var(--fernly-accent)' }
                            : undefined
                        }
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                            form.isPublished ? 'translate-x-[18px]' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </div>

                {/* Footer buttons */}
                <div
                  className="flex items-center justify-end gap-2 border-t pt-4"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    disabled={saving}
                    className="rounded-xl border px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-80 disabled:opacity-50 cursor-pointer sm:text-sm"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || Boolean(parsedPreviewUrl && !parsedPreviewUrl.ok) || !notesValidation.ok}
                    className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer sm:text-sm"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {editingLecture ? 'Save Changes' : 'Add Recording'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Preview Player Modal */}
      {mounted &&
        previewLecture &&
        createPortal(
          <div
            className="fixed inset-0 z-[999] flex items-center justify-center bg-black/70 p-3 backdrop-blur-[2px] sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewLecture(null);
            }}
          >
            <div
              className="w-full max-w-4xl overflow-hidden rounded-2xl border shadow-2xl"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <div
                className="flex items-start justify-between gap-4 border-b px-5 py-4"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="min-w-0 space-y-1">
                  <h3 id="preview-modal-title" className="truncate text-base font-bold sm:text-lg">
                    {previewLecture.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--fernly-accent-soft)',
                        color: 'var(--fernly-accent-text)',
                      }}
                    >
                      {previewLecture.batchId}
                    </span>
                    <span>{formatDateBadge(previewLecture.classDate).full}</span>
                    {previewLecture.durationMinutes && <span>{previewLecture.durationMinutes} min</span>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewLecture(null)}
                  aria-label="Close preview"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-opacity hover:opacity-80 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text-muted)',
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5">
                <LecturePlayer
                  embedUrl={previewLecture.embedUrl}
                  provider={previewLecture.provider}
                  title={previewLecture.title}
                />
                {previewLecture.description && (
                  <p className="mt-3 text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--fernly-text-muted)' }}>
                    {previewLecture.description}
                  </p>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Watch Status Drawer */}
      {mounted &&
        watchDrawerLecture &&
        createPortal(
          <div
            className="fixed inset-0 z-[999] flex justify-end bg-black/50 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="watch-drawer-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setWatchDrawerLecture(null);
            }}
          >
            <div
              className="flex h-full w-full max-w-md flex-col border-l shadow-2xl"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              {/* Drawer Header */}
              <div
                className="flex items-start justify-between gap-3 border-b px-5 py-4"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="min-w-0 space-y-1">
                  <h3 id="watch-drawer-title" className="truncate text-base font-bold">
                    Watch Progress
                  </h3>
                  <p className="truncate text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    {watchDrawerLecture.title}
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    {watchDrawerLecture.batchId} • {formatDateBadge(watchDrawerLecture.classDate).full}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWatchDrawerLecture(null)}
                  aria-label="Close watch status drawer"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-opacity hover:opacity-80 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text-muted)',
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {watchLoading ? (
                  <div className="space-y-3 py-4" aria-busy="true">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className="h-14 animate-pulse rounded-xl"
                        style={{ backgroundColor: 'var(--fernly-canvas)' }}
                      />
                    ))}
                  </div>
                ) : watchError ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-8 text-center text-xs text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300">
                    <AlertCircle className="h-5 w-5" />
                    <span>{watchError}</span>
                    <button
                      type="button"
                      onClick={() => openWatchDrawer(watchDrawerLecture)}
                      className="mt-1 rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : watchStatus ? (
                  <>
                    {/* Compact Summary */}
                    <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                      <div
                        className="rounded-xl border px-2 py-2.5"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <div className="text-lg font-bold" style={{ color: 'var(--fernly-text)' }}>
                          {watchStatus.watchedCount}/{watchStatus.totalStudents}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          Watched
                        </div>
                      </div>
                      <div
                        className="rounded-xl border px-2 py-2.5"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <div className="text-lg font-bold text-amber-700 dark:text-amber-300">
                          {watchStatus.absentCount}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          Absent that day
                        </div>
                      </div>
                      <div
                        className="rounded-xl border px-2 py-2.5"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                          {watchStatus.absentCaughtUpCount}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          Caught up
                        </div>
                      </div>
                    </div>

                    {/* Filter chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: `All (${watchStatus.totalStudents})` },
                          { id: 'absent', label: `Absent (${watchStatus.absentCount})` },
                          { id: 'unwatched', label: `Not Watched (${Math.max(0, watchStatus.totalStudents - watchStatus.watchedCount)})` },
                          { id: 'watched', label: `Watched (${watchStatus.watchedCount})` },
                        ] as const
                      ).map((chip) => {
                        const active = watchFilter === chip.id;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            onClick={() => setWatchFilter(chip.id)}
                            className="rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? 'var(--fernly-accent-soft)'
                                : 'var(--fernly-canvas)',
                              borderColor: active
                                ? 'var(--fernly-accent)'
                                : 'var(--fernly-border)',
                              color: active
                                ? 'var(--fernly-accent-text)'
                                : 'var(--fernly-text-muted)',
                            }}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>

                    {watchStudentsGrouped.totalFiltered === 0 ? (
                      <div
                        className="rounded-xl border border-dashed px-4 py-8 text-center text-xs"
                        style={{
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }}
                      >
                        No students in this filter.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Not Watched section */}
                        {watchStudentsGrouped.unwatched.length > 0 && (
                          <section className="space-y-2">
                            <h4
                              className="text-xs font-semibold"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              Not Watched ({watchStudentsGrouped.unwatched.length})
                            </h4>
                            <div className="space-y-2">
                              {watchStudentsGrouped.unwatched.map((student) => (
                                <div
                                  key={student.id}
                                  className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                                    student.wasAbsentOnClassDate
                                      ? 'border-amber-300 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30'
                                      : ''
                                  }`}
                                  style={
                                    student.wasAbsentOnClassDate
                                      ? undefined
                                      : {
                                          backgroundColor: 'var(--fernly-canvas)',
                                          borderColor: 'var(--fernly-border)',
                                        }
                                  }
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold sm:text-sm">
                                      {student.name}
                                    </p>
                                    <p
                                      className="truncate text-[11px]"
                                      style={{ color: 'var(--fernly-text-muted)' }}
                                    >
                                      {student.studentCode || student.email || 'Student'}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 flex-col items-end gap-1">
                                    {student.wasAbsentOnClassDate ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                                        <AlertTriangle className="h-3 w-3" />
                                        Absent • Pending
                                      </span>
                                    ) : (
                                      <span
                                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                        style={{
                                          backgroundColor: 'var(--fernly-surface)',
                                          color: 'var(--fernly-text-muted)',
                                        }}
                                      >
                                        Pending
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </section>
                        )}

                        {/* Watched section */}
                        {watchStudentsGrouped.watched.length > 0 && (
                          <section className="space-y-2">
                            <h4
                              className="text-xs font-semibold"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              Watched ({watchStudentsGrouped.watched.length})
                            </h4>
                            <div className="space-y-2">
                              {watchStudentsGrouped.watched.map((student) => (
                                <div
                                  key={student.id}
                                  className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5"
                                  style={{
                                    backgroundColor: 'var(--fernly-canvas)',
                                    borderColor: 'var(--fernly-border)',
                                  }}
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold sm:text-sm">
                                      {student.name}
                                    </p>
                                    <p
                                      className="truncate text-[11px]"
                                      style={{ color: 'var(--fernly-text-muted)' }}
                                    >
                                      {student.studentCode || student.email || 'Student'}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 flex-col items-end gap-0.5">
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                      <CheckCircle2 className="h-3 w-3" />
                                      {student.wasAbsentOnClassDate ? 'Absent • Caught Up' : 'Watched'}
                                    </span>
                                    <span
                                      className="text-[10px] tabular-nums"
                                      style={{ color: 'var(--fernly-text-muted)' }}
                                    >
                                      {formatShortTimestamp(student.lastWatchedAt)}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </section>
                        )}
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
