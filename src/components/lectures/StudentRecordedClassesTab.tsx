'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import toast, { Toaster } from 'react-hot-toast';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Film,
  Loader2,
  Play,
  PlayCircle,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import LecturePlayer, { type LectureVideoProvider } from '@/components/lectures/LecturePlayer';
import { useAuthStore } from '@/lib/authStore';
import { useAppStore } from '@/lib/store';
import { useModalEscape } from '@/lib/useModalEscape';

type FilterChip = 'all' | 'missed' | 'unwatched' | 'watched';

interface StudentLectureItem {
  id: string;
  batchId: string;
  title: string;
  description: string | null;
  classDate: string; // YYYY-MM-DD
  provider: LectureVideoProvider;
  videoId: string;
  embedUrl: string;
  durationMinutes: number | null;
  notesUrl: string | null;
  expiresAt: string | null;
  watched: boolean;
  lastWatchedAt: string | null;
  wasAbsentOnClassDate: boolean;
  isMissedCatchUp: boolean;
}

interface MonthGroup {
  key: string; // YYYY-MM
  label: string; // e.g., December 2026
  items: StudentLectureItem[];
}

function getSafeNotesUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function parseIsoDateLocal(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function formatDateBadge(dateStr: string): string {
  const d = parseIsoDateLocal(dateStr);
  if (!d) return dateStr;
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function formatMonthYearLabel(ym: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) return ym;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  if (Number.isNaN(d.getTime())) return ym;
  return d.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function getExpiryDaysLabel(expiresAt: string | null): { label: string; urgent: boolean } | null {
  if (!expiresAt) return null;
  const expiryMs = new Date(expiresAt).getTime();
  if (Number.isNaN(expiryMs)) return null;
  const diffMs = expiryMs - Date.now();
  if (diffMs <= 0) return null;
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (days <= 1) return { label: 'Expiring today', urgent: true };
  if (days <= 30) return { label: `Expiring in ${days} days`, urgent: days <= 5 };
  return null;
}

function formatDuration(minutes: number | null): string | null {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes <= 0) {
    return null;
  }
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function LoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading recorded classes">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-52 rounded-xl bg-black/10 dark:bg-white/10" />
          <div className="h-4 w-72 max-w-full rounded-lg bg-black/5 dark:bg-white/5" />
        </div>
        <div className="h-9 w-36 rounded-xl bg-black/10 dark:bg-white/10" />
      </div>

      <div
        className="h-14 w-full rounded-2xl border"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      />

      <div className="space-y-3">
        <div className="h-5 w-36 rounded-lg bg-black/10 dark:bg-white/10" />
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-24 w-full rounded-2xl border"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          />
        ))}
      </div>
    </div>
  );
}

export default function StudentRecordedClassesTab() {
  const { currentUser } = useAuthStore();
  const { studentBatch } = useAppStore();

  const [lectures, setLectures] = useState<StudentLectureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeFilter, setActiveFilter] = useState<FilterChip>('all');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeLectureId, setActiveLectureId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchLectures = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const res = await fetch('/api/lectures', {
        cache: 'no-store',
        credentials: 'include',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Could not load recorded classes right now.');
      }

      const rawList = Array.isArray(data?.lectures) ? data.lectures : [];
      const sanitized: StudentLectureItem[] = rawList.map((row: Record<string, unknown>) => ({
        id: String(row.id || ''),
        batchId: String(row.batchId || ''),
        title: String(row.title || 'Recorded Class'),
        description: typeof row.description === 'string' && row.description.trim() ? row.description : null,
        classDate: String(row.classDate || ''),
        provider: row.provider === 'gdrive' ? 'gdrive' : 'youtube',
        videoId: String(row.videoId || ''),
        embedUrl: String(row.embedUrl || ''),
        durationMinutes:
          typeof row.durationMinutes === 'number' && Number.isFinite(row.durationMinutes)
            ? row.durationMinutes
            : null,
        notesUrl: typeof row.notesUrl === 'string' ? row.notesUrl : null,
        expiresAt: typeof row.expiresAt === 'string' ? row.expiresAt : null,
        watched: Boolean(row.watched),
        lastWatchedAt: typeof row.lastWatchedAt === 'string' ? row.lastWatchedAt : null,
        wasAbsentOnClassDate: Boolean(row.wasAbsentOnClassDate),
        isMissedCatchUp: Boolean(row.isMissedCatchUp),
      }));

      sanitized.sort((a, b) => b.classDate.localeCompare(a.classDate));
      setLectures(sanitized);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load recordings. Please try again.';
      setError(message);
      if (isManualRefresh) {
        toast.error(message);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchLectures(false);
  }, [fetchLectures]);

  const activeLecture = useMemo(
    () => lectures.find((item) => item.id === activeLectureId) || null,
    [lectures, activeLectureId]
  );

  const closePlayer = useCallback(() => {
    setActiveLectureId(null);
  }, []);

  useModalEscape(Boolean(activeLecture), closePlayer);

  useEffect(() => {
    if (!activeLecture || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [activeLecture]);

  const handleToggleWatched = useCallback(
    async (lecture: StudentLectureItem, nextWatched: boolean) => {
      if (togglingId === lecture.id) return;
      const previous = lectures;

      setTogglingId(lecture.id);
      setLectures((prev) =>
        prev.map((item) =>
          item.id === lecture.id
            ? {
                ...item,
                watched: nextWatched,
                lastWatchedAt: nextWatched ? new Date().toISOString() : item.lastWatchedAt,
              }
            : item
        )
      );

      try {
        const res = await fetch(`/api/lectures/${encodeURIComponent(lecture.id)}/watch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ watched: nextWatched }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || 'Could not update watch status.');
        }

        toast.success(
          nextWatched
            ? 'Marked as watched.'
            : 'Moved back to unwatched.'
        );
      } catch (err) {
        setLectures(previous);
        toast.error(err instanceof Error ? err.message : 'Failed to save progress.');
      } finally {
        setTogglingId(null);
      }
    },
    [lectures, togglingId]
  );

  const watermarkText = useMemo(() => {
    return [currentUser?.name, currentUser?.studentCode, currentUser?.mobile]
      .map((part) => (typeof part === 'string' ? part.trim() : ''))
      .filter(Boolean)
      .join(' • ');
  }, [currentUser?.name, currentUser?.studentCode, currentUser?.mobile]);

  const missedCatchUpLectures = useMemo(
    () =>
      lectures
        .filter((item) => item.isMissedCatchUp && !item.watched)
        .sort((a, b) => b.classDate.localeCompare(a.classDate)),
    [lectures]
  );

  const counts = useMemo(() => {
    let missed = 0;
    let unwatched = 0;
    let watched = 0;
    for (const item of lectures) {
      if (item.isMissedCatchUp && !item.watched) missed += 1;
      if (item.watched) watched += 1;
      else unwatched += 1;
    }
    return { all: lectures.length, missed, unwatched, watched };
  }, [lectures]);

  const filteredLectures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lectures.filter((item) => {
      if (activeFilter === 'missed' && !(item.isMissedCatchUp && !item.watched)) {
        return false;
      }
      if (activeFilter === 'unwatched' && item.watched) {
        return false;
      }
      if (activeFilter === 'watched' && !item.watched) {
        return false;
      }
      if (selectedMonth && !item.classDate.startsWith(selectedMonth)) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.description || ''} ${item.classDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [lectures, activeFilter, selectedMonth, searchQuery]);

  const monthGroups = useMemo<MonthGroup[]>(() => {
    const groups = new Map<string, StudentLectureItem[]>();
    for (const item of filteredLectures) {
      const ym = item.classDate.slice(0, 7) || 'other';
      const existing = groups.get(ym);
      if (existing) {
        existing.push(item);
      } else {
        groups.set(ym, [item]);
      }
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, items]) => ({
        key,
        label: key === 'other' ? 'Other Recordings' : formatMonthYearLabel(key),
        items: items.sort((a, b) => b.classDate.localeCompare(a.classDate)),
      }));
  }, [filteredLectures]);

  const hasActiveFilters = activeFilter !== 'all' || Boolean(selectedMonth) || Boolean(searchQuery.trim());
  const displayBatch = currentUser?.batch || studentBatch || 'Your Batch';

  const clearFilters = () => {
    setActiveFilter('all');
    setSelectedMonth('');
    setSearchQuery('');
  };

  if (loading) {
    return (
      <section className="max-w-5xl mx-auto">
        <LoadingSkeleton />
      </section>
    );
  }

  return (
    <section className="max-w-5xl mx-auto space-y-6">
      <Toaster
        position="bottom-right"
        containerStyle={{ zIndex: 1100 }}
        toastOptions={{
          duration: 3000,
          style: {
            background: 'var(--fernly-surface)',
            color: 'var(--fernly-text)',
            border: '1px solid var(--fernly-border)',
            borderRadius: '12px',
            fontSize: '13px',
            fontWeight: 500,
          },
        }}
      />

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight"
            style={{ color: 'var(--fernly-text)', letterSpacing: '-0.025em' }}
          >
            Recorded Classes
          </h1>
          <p className="text-sm max-w-[65ch]" style={{ color: 'var(--fernly-text-muted)' }}>
            Revisit lessons and catch up on missed sessions for{' '}
            <span className="font-semibold" style={{ color: 'var(--fernly-text)' }}>
              {displayBatch}
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {counts.all > 0 && (
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold tabular-nums"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {counts.watched} / {counts.all} watched
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void fetchLectures(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85 disabled:opacity-60 cursor-pointer"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
            aria-label="Refresh recorded classes"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          className="rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                Could not load recorded classes
              </p>
              <p className="text-xs text-rose-800/85 dark:text-rose-300/90">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchLectures(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors shrink-0 cursor-pointer"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Priority Strip: Missed Classes — Catch Up */}
      {missedCatchUpLectures.length > 0 && (
        <div
          className="rounded-2xl border p-4 sm:p-5 space-y-3.5 bg-amber-50/75 dark:bg-amber-950/20 border-amber-200/90 dark:border-amber-800/50"
          aria-label="Missed classes to catch up on"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 shrink-0">
                <AlertCircle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-amber-950 dark:text-amber-100 leading-tight">
                  Missed Classes — Catch Up
                </h2>
                <p className="text-xs text-amber-900/75 dark:text-amber-200/75">
                  You were marked absent on {missedCatchUpLectures.length === 1 ? 'this class date' : 'these class dates'}. Watch to clear from your catch-up strip.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold tabular-nums bg-amber-200/80 dark:bg-amber-900/60 text-amber-950 dark:text-amber-100">
              {missedCatchUpLectures.length} pending
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {missedCatchUpLectures.map((lecture) => {
              const duration = formatDuration(lecture.durationMinutes);
              const expiry = getExpiryDaysLabel(lecture.expiresAt);
              return (
                <div
                  key={lecture.id}
                  className="rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200">
                        <Calendar className="w-3 h-3" />
                        {formatDateBadge(lecture.classDate)}
                      </span>
                      {duration && (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          <Clock className="w-3 h-3" />
                          {duration}
                        </span>
                      )}
                      {expiry && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
                            expiry.urgent
                              ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-200'
                              : 'bg-amber-100/70 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {expiry.label}
                        </span>
                      )}
                    </div>
                    <p
                      className="text-sm font-semibold truncate"
                      style={{ color: 'var(--fernly-text)' }}
                      title={lecture.title}
                    >
                      {lecture.title}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveLectureId(lecture.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-accent)',
                      color: 'var(--fernly-accent-contrast)',
                    }}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Watch Class</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      {lectures.length > 0 && (
        <div
          className="rounded-2xl border p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          {/* Quick filter chips */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter recorded classes">
            {(
              [
                { id: 'all', label: 'All', count: counts.all },
                { id: 'missed', label: 'Missed Classes', count: counts.missed },
                { id: 'unwatched', label: 'Unwatched', count: counts.unwatched },
                { id: 'watched', label: 'Watched', count: counts.watched },
              ] as Array<{ id: FilterChip; label: string; count: number }>
            ).map((chip) => {
              const isSelected = activeFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setActiveFilter(chip.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer"
                  style={
                    isSelected
                      ? {
                          backgroundColor: 'var(--fernly-accent)',
                          borderColor: 'var(--fernly-accent)',
                          color: 'var(--fernly-accent-contrast)',
                        }
                      : {
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }
                  }
                >
                  <span>{chip.label}</span>
                  <span
                    className="tabular-nums text-[11px] opacity-85"
                    aria-hidden="true"
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Month selector & search */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1 sm:w-52">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--fernly-text-muted)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by topic..."
                aria-label="Search recorded classes by topic"
                className="w-full pl-8 pr-7 py-1.5 rounded-xl border text-xs focus:outline-none focus-visible:ring-2 transition-colors"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
                  style={{ color: 'var(--fernly-text-muted)' }}
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Filter by month"
              className="px-3 py-1.5 rounded-xl border text-xs font-medium tabular-nums focus:outline-none focus-visible:ring-2 transition-colors"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            />

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold hover:opacity-80 transition-opacity whitespace-nowrap cursor-pointer"
                style={{ color: 'var(--fernly-accent-text)' }}
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {/* Empty State: No recordings at all */}
      {!error && lectures.length === 0 && (
        <div
          className="rounded-2xl border px-6 py-14 text-center space-y-3"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div
            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border"
            style={{
              backgroundColor: 'var(--fernly-accent-soft)',
              borderColor: 'var(--fernly-accent-border)',
              color: 'var(--fernly-accent-text)',
            }}
          >
            <Film className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold" style={{ color: 'var(--fernly-text)' }}>
              No recordings uploaded for your batch yet
            </h2>
            <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--fernly-text-muted)' }}>
              Once your teacher publishes class recordings for {displayBatch}, they will appear here organized by month.
            </p>
          </div>
        </div>
      )}

      {/* Empty State: Filters yielded zero matches */}
      {!error && lectures.length > 0 && filteredLectures.length === 0 && (
        <div
          className="rounded-2xl border px-6 py-12 text-center space-y-3"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div
            className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              color: 'var(--fernly-text-muted)',
            }}
          >
            <Search className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
              No recordings match your filters
            </p>
            <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
              Try switching the status filter, picking another month, or clearing your search.
            </p>
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--fernly-accent-soft)',
              color: 'var(--fernly-accent-text)',
            }}
          >
            Reset Filters
          </button>
        </div>
      )}

      {/* Batch-Scoped Timeline Grouped by Month & Year */}
      {monthGroups.length > 0 && (
        <div className="space-y-7">
          {monthGroups.map((group) => (
            <div key={group.key} className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2
                  className="text-base font-bold tracking-tight"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  {group.label}
                </h2>
                <span
                  className="text-xs font-medium tabular-nums"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  {group.items.length} {group.items.length === 1 ? 'class' : 'classes'}
                </span>
              </div>

              <div className="space-y-2.5">
                {group.items.map((lecture) => {
                  const duration = formatDuration(lecture.durationMinutes);
                  const expiry = getExpiryDaysLabel(lecture.expiresAt);
                  const safeNotesUrl = getSafeNotesUrl(lecture.notesUrl);
                  const showMissedBadge = lecture.isMissedCatchUp && !lecture.watched;

                  return (
                    <article
                      key={lecture.id}
                      className="rounded-2xl border p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        {/* Date & Status Badges Row */}
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold tabular-nums"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-text)',
                            }}
                          >
                            <Calendar className="w-3.5 h-3.5 opacity-75" />
                            {formatDateBadge(lecture.classDate)}
                          </span>

                          {duration && (
                            <span
                              className="inline-flex items-center gap-1 text-xs font-medium tabular-nums"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              <Clock className="w-3.5 h-3.5" />
                              {duration}
                            </span>
                          )}

                          {showMissedBadge && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200">
                              <AlertCircle className="w-3 h-3" />
                              Missed Class
                            </span>
                          )}

                          {lecture.watched && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 dark:bg-emerald-900/35 text-emerald-800 dark:text-emerald-300">
                              <Check className="w-3 h-3" />
                              Watched
                            </span>
                          )}

                          {expiry && (
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
                                expiry.urgent
                                  ? 'bg-rose-100 dark:bg-rose-900/35 text-rose-800 dark:text-rose-200'
                                  : 'bg-amber-100/80 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {expiry.label}
                            </span>
                          )}
                        </div>

                        {/* Title & optional description */}
                        <div className="space-y-1">
                          <h3
                            className="text-sm sm:text-base font-bold leading-snug"
                            style={{ color: 'var(--fernly-text)' }}
                          >
                            {lecture.title}
                          </h3>
                          {lecture.description && (
                            <p
                              className="text-xs leading-relaxed line-clamp-2 max-w-[70ch]"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              {lecture.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {safeNotesUrl && (
                          <a
                            href={safeNotesUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-text)',
                            }}
                          >
                            <FileText className="w-3.5 h-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
                            <span>Open Notes</span>
                            <ExternalLink className="w-3 h-3 opacity-65" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => setActiveLectureId(lecture.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                          style={
                            lecture.watched
                              ? {
                                  backgroundColor: 'var(--fernly-accent-soft)',
                                  color: 'var(--fernly-accent-text)',
                                }
                              : {
                                  backgroundColor: 'var(--fernly-accent)',
                                  color: 'var(--fernly-accent-contrast)',
                                }
                          }
                        >
                          <PlayCircle className="w-4 h-4" />
                          <span>{lecture.watched ? 'Watch Again' : 'Watch Class'}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Player Modal (Portal at z-[999]) */}
      {mounted &&
        activeLecture &&
        createPortal(
          <div
            className="fixed inset-0 z-[999] flex items-center justify-center p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-lecture-modal-title"
          >
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-black/65 backdrop-blur-sm"
              onClick={closePlayer}
              aria-hidden="true"
            />

            {/* Modal Panel */}
            <div
              className="relative z-10 w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border shadow-2xl"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              {/* Modal Header */}
              <div
                className="sticky top-0 z-20 flex items-start justify-between gap-4 px-5 py-4 border-b"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div className="min-w-0 space-y-1">
                  <h2
                    id="student-lecture-modal-title"
                    className="text-base sm:text-lg font-bold leading-snug"
                    style={{ color: 'var(--fernly-text)' }}
                  >
                    {activeLecture.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    <span className="inline-flex items-center gap-1 tabular-nums font-medium">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDateBadge(activeLecture.classDate)}
                    </span>
                    {formatDuration(activeLecture.durationMinutes) && (
                      <span className="inline-flex items-center gap-1 tabular-nums font-medium">
                        <Clock className="w-3.5 h-3.5" />
                        {formatDuration(activeLecture.durationMinutes)}
                      </span>
                    )}
                    {activeLecture.isMissedCatchUp && !activeLecture.watched && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200">
                        Missed Class
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={closePlayer}
                  className="p-2 rounded-xl border transition-colors hover:opacity-80 shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                  aria-label="Close player modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Video Player */}
              <div className="p-4 sm:p-5 space-y-4">
                <LecturePlayer
                  embedUrl={activeLecture.embedUrl}
                  provider={activeLecture.provider}
                  title={activeLecture.title}
                  watermarkText={watermarkText}
                />

                {activeLecture.description && (
                  <p
                    className="text-sm leading-relaxed max-w-[72ch]"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    {activeLecture.description}
                  </p>
                )}

                {/* Actions Footer */}
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {(() => {
                      const safeNotesUrl = getSafeNotesUrl(activeLecture.notesUrl);
                      if (!safeNotesUrl) return null;
                      return (
                        <a
                          href={safeNotesUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text)',
                          }}
                        >
                          <FileText className="w-3.5 h-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
                          <span>Open Notes</span>
                          <ExternalLink className="w-3 h-3 opacity-65" />
                        </a>
                      );
                    })()}
                  </div>

                  <button
                    type="button"
                    disabled={togglingId === activeLecture.id}
                    onClick={() => void handleToggleWatched(activeLecture, !activeLecture.watched)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all disabled:opacity-70 cursor-pointer"
                    style={
                      activeLecture.watched
                        ? {
                            backgroundColor: 'var(--fernly-accent-soft)',
                            color: 'var(--fernly-accent-text)',
                          }
                        : {
                            backgroundColor: 'var(--fernly-accent)',
                            color: 'var(--fernly-accent-contrast)',
                          }
                    }
                  >
                    {togglingId === activeLecture.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : activeLecture.watched ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    <span>{activeLecture.watched ? 'Watched' : 'Mark as Watched'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
