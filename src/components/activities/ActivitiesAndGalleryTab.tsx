'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Megaphone,
  PartyPopper,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { useAuthStore } from '@/lib/authStore';
import {
  ACTIVITY_TYPE_OPTIONS,
  ACTIVITY_XP_REWARDS,
  requiresWinnersPhoto,
  type ActivityType,
  type GalleryAlbumCategory,
} from '@/lib/activityPlannerRules';
import { compressGalleryImage, formatBytes } from '@/lib/clientImageCompress';

export interface ActivityPhoto {
  id: string;
  activityId: string;
  albumCategory: string;
  albumTitle: string;
  caption?: string | null;
  eventDate: string;
  storagePath: string;
  imageUrl: string;
  createdAt: string;
}

export interface ActivityRegistrationItem {
  id: string;
  studentId: string;
  studentCode?: string | null;
  studentName: string;
  studentEmail?: string | null;
  batchName?: string | null;
  attended: boolean;
  placement: '1st' | '2nd' | null;
  xpAwarded: number;
  registeredAt: string;
}

export interface CenterActivityItem {
  id: string;
  academyId: string;
  title: string;
  description?: string | null;
  activityType: ActivityType;
  targetBatch: string;
  eventDate: string;
  startTime?: string | null;
  endTime?: string | null;
  venue?: string | null;
  maxSeats?: number | null;
  registrationDeadline?: string | null;
  status: 'scheduled' | 'closed' | 'cancelled';
  firstPlaceStudentId?: string | null;
  firstPlaceStudentName?: string | null;
  secondPlaceStudentId?: string | null;
  secondPlaceStudentName?: string | null;
  closureNotes?: string | null;
  closedAt?: string | null;
  closedBy?: string | null;
  registrationCount: number;
  myRegistration: {
    id: string;
    attended: boolean;
    placement: '1st' | '2nd' | null;
    xpAwarded: number;
  } | null;
  registrations: ActivityRegistrationItem[];
  participantPhotos: ActivityPhoto[];
  winnersPhotos: ActivityPhoto[];
  requiresWinnersPhoto: boolean;
}

export interface GalleryItem {
  id: string;
  academyId: string;
  activityId: string | null;
  albumCategory: GalleryAlbumCategory;
  albumTitle: string;
  caption?: string | null;
  eventDate: string;
  storagePath: string;
  imageUrl: string;
  isPublicPromo: boolean;
  uploadedBy?: string | null;
  createdAt: string;
}

interface ActivitiesAndGalleryTabProps {
  role: 'admin' | 'teacher' | 'student' | 'parent';
  studentBatch?: string;
  childStudentIds?: string[];
  initialSubTab?: 'calendar' | 'gallery';
}

const ACTIVITY_BADGE_MAP: Record<ActivityType, { label: string; color: string }> = {
  competition: { label: 'Competition', color: '#D97706' },
  test: { label: 'Test', color: '#2563EB' },
  mock_interview: { label: 'Mock Interview', color: '#7C3AED' },
  exam_prep: { label: 'Exam Prep', color: '#0891B2' },
  extra_class: { label: 'Extra Class', color: '#059669' },
  workshop: { label: 'Workshop', color: '#DB2777' },
};

const GALLERY_CATEGORY_LABELS: Record<GalleryAlbumCategory, string> = {
  activity_participants: 'Participants',
  activity_winners: 'Winners',
  internal_event: 'Internal Event',
  promotion: 'Promotion',
};

function formatDateBadge(dateStr: string): { day: string; mon: string; full: string } {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { day: '--', mon: '---', full: dateStr };
  }
  return {
    day: String(parsed.getDate()).padStart(2, '0'),
    mon: parsed.toLocaleDateString('en-IN', { month: 'short' }),
    full: parsed.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
  };
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

async function triggerBrowserDownload(url: string, filename: string): Promise<void> {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export default function ActivitiesAndGalleryTab({
  role,
  studentBatch,
  childStudentIds = [],
  initialSubTab = 'calendar',
}: ActivitiesAndGalleryTabProps) {
  const brand = useTenantBranding();
  const { currentUser } = useAuthStore();
  const [batches, setBatches] = useState<Array<{ name?: string }>>([]);
  const isStaff = role === 'admin' || role === 'teacher';

  useEffect(() => {
    if (!isStaff) {
      setBatches([]);
      return;
    }
    let active = true;
    fetch(`/api/batches?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.batches)) return;
        setBatches(data.batches);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isStaff, brand.slug]);

  const [mounted, setMounted] = useState(false);
  const [subTab, setSubTab] = useState<'calendar' | 'gallery'>(initialSubTab);

  // Activities state
  const [activities, setActivities] = useState<CenterActivityItem[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'upcoming' | 'closed' | 'all'>('upcoming');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Gallery state
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(true);
  const [galleryFilter, setGalleryFilter] = useState<
    'all' | 'activities' | 'internal_event' | 'promotion'
  >('all');

  // Schedule Activity Modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [schedForm, setSchedForm] = useState({
    title: '',
    activityType: 'competition' as ActivityType,
    targetBatch: 'All Batches',
    eventDate: getTodayIso(),
    startTime: '10:00',
    endTime: '11:30',
    venue: '',
    maxSeats: '',
    description: '',
  });
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Manage & Photo-Gated Close Drawer
  const [manageActivityId, setManageActivityId] = useState<string | null>(null);
  const [attendedIds, setAttendedIds] = useState<Set<string>>(new Set());
  const [firstPlaceId, setFirstPlaceId] = useState('');
  const [secondPlaceId, setSecondPlaceId] = useState('');
  const [closureNotes, setClosureNotes] = useState('');
  const [uploadingZone, setUploadingZone] = useState<'participants' | 'winners' | null>(null);
  const [closingActivity, setClosingActivity] = useState(false);

  // Manual Gallery Upload Modal
  const [showGalleryUploadModal, setShowGalleryUploadModal] = useState(false);
  const [galForm, setGalForm] = useState({
    albumCategory: 'internal_event' as 'internal_event' | 'promotion',
    albumTitle: '',
    eventDate: getTodayIso(),
    caption: '',
    isPublicPromo: true,
  });
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadingGallery, setUploadingGallery] = useState(false);

  // Lightbox
  const [lightboxList, setLightboxList] = useState<
    Array<{ id: string; imageUrl: string; title: string; subtitle?: string | null; badge?: string }>
  >([]);
  const [lightboxIdx, setLightboxIdx] = useState<number>(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  const manageActivity = useMemo(
    () => activities.find((a) => a.id === manageActivityId) || null,
    [activities, manageActivityId]
  );

  const fetchActivities = useCallback(async () => {
    if (!brand.features.activityPlanner) {
      setActivities([]);
      setLoadingActivities(false);
      return;
    }
    setLoadingActivities(true);
    try {
      const res = await fetch(`/api/activities?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setActivities(Array.isArray(data.activities) ? data.activities : []);
        setSchemaMissing(Boolean(data.schemaMissing));
      }
    } catch {
      toast.error('Could not load activities.');
    } finally {
      setLoadingActivities(false);
    }
  }, [brand.features.activityPlanner]);

  const fetchGallery = useCallback(async () => {
    if (!brand.features.activityPlanner) {
      setGalleryItems([]);
      setLoadingGallery(false);
      return;
    }
    setLoadingGallery(true);
    try {
      const res = await fetch(`/api/gallery?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setGalleryItems(Array.isArray(data.items) ? data.items : []);
        if (data.schemaMissing) setSchemaMissing(true);
      }
    } catch {
      toast.error('Could not load center gallery.');
    } finally {
      setLoadingGallery(false);
    }
  }, [brand.features.activityPlanner]);

  useEffect(() => {
    setActivities([]);
    setGalleryItems([]);
    fetchActivities();
    fetchGallery();
  }, [brand.slug, fetchActivities, fetchGallery]);

  useEffect(() => {
    const hasModal = showScheduleModal || Boolean(manageActivityId) || showGalleryUploadModal || lightboxList.length > 0;
    if (!hasModal) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxList.length > 0) setLightboxList([]);
        else if (showScheduleModal) setShowScheduleModal(false);
        else if (showGalleryUploadModal) setShowGalleryUploadModal(false);
        else if (manageActivityId) setManageActivityId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [showScheduleModal, manageActivityId, showGalleryUploadModal, lightboxList.length]);

  const batchOptions = useMemo(() => {
    const names = new Set<string>(['All Batches']);
    for (const b of batches || []) {
      if (b?.name) names.add(b.name);
    }
    return Array.from(names);
  }, [batches]);

  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const myBatch = (studentBatch || currentUser?.batch || '').trim().toLowerCase();

    return activities.filter((a) => {
      if (role === 'student' && myBatch) {
        const tb = (a.targetBatch || 'All Batches').trim().toLowerCase();
        if (tb !== 'all batches' && tb !== myBatch) return false;
      }
      if (statusFilter === 'upcoming' && a.status !== 'scheduled') return false;
      if (statusFilter === 'closed' && a.status !== 'closed') return false;
      if (q) {
        const hay = `${a.title} ${a.targetBatch} ${a.venue || ''} ${a.activityType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activities, statusFilter, searchQuery, role, studentBatch, currentUser?.batch]);

  const openManageDrawer = (activity: CenterActivityItem) => {
    setManageActivityId(activity.id);
    setAttendedIds(new Set(activity.registrations.filter((r) => r.attended).map((r) => r.studentId)));
    setFirstPlaceId(activity.firstPlaceStudentId || '');
    setSecondPlaceId(activity.secondPlaceStudentId || '');
    setClosureNotes(activity.closureNotes || '');
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedForm.title.trim()) {
      toast.error('Please enter an activity title.');
      return;
    }
    setSavingSchedule(true);
    try {
      const res = await fetch('/api/activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schedForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || 'Could not schedule activity.');
        return;
      }
      toast.success('Activity scheduled!');
      setShowScheduleModal(false);
      setSchedForm({
        title: '',
        activityType: 'competition',
        targetBatch: 'All Batches',
        eventDate: getTodayIso(),
        startTime: '10:00',
        endTime: '11:30',
        venue: '',
        maxSeats: '',
        description: '',
      });
      await fetchActivities();
    } catch {
      toast.error('Network error while scheduling.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleRegisterToggle = async (activity: CenterActivityItem) => {
    const isReg = Boolean(activity.myRegistration);
    setBusyId(activity.id);
    try {
      const res = await fetch('/api/activities', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: isReg ? 'unregister' : 'register',
          activityId: activity.id,
          studentName: currentUser?.name || currentUser?.email,
          studentCode: currentUser?.studentCode || null,
          batchName: currentUser?.batch || studentBatch || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || 'Could not update registration.');
        return;
      }
      toast.success(isReg ? 'Registration cancelled.' : 'Registered for activity!');
      await fetchActivities();
    } catch {
      toast.error('Network error.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadClosurePhotos = async (
    activity: CenterActivityItem,
    zone: 'participants' | 'winners',
    files: FileList | null
  ) => {
    if (!files || files.length === 0) return;
    setUploadingZone(zone);
    let uploadedCount = 0;
    try {
      for (const rawFile of Array.from(files)) {
        const compressed = await compressGalleryImage(rawFile);
        const fd = new FormData();
        fd.append('file', compressed.file);
        fd.append(
          'albumCategory',
          zone === 'participants' ? 'activity_participants' : 'activity_winners'
        );
        fd.append('albumTitle', activity.title);
        fd.append('eventDate', activity.eventDate);
        fd.append('activityId', activity.id);
        fd.append(
          'caption',
          zone === 'participants' ? 'Participants / Group Photo' : '1st & 2nd Place Winners'
        );
        const res = await fetch('/api/gallery', { method: 'POST', body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(data?.error || `Failed to upload ${rawFile.name}`);
          continue;
        }
        uploadedCount += 1;
      }
      if (uploadedCount > 0) {
        toast.success(`Uploaded ${uploadedCount} ${zone} photo${uploadedCount > 1 ? 's' : ''}!`);
        await Promise.all([fetchActivities(), fetchGallery()]);
      }
    } finally {
      setUploadingZone(null);
    }
  };

  const handleDeleteGalleryItem = async (id: string) => {
    try {
      const res = await fetch(`/api/gallery?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || 'Could not delete photo.');
        return;
      }
      toast.success('Photo removed.');
      await Promise.all([fetchActivities(), fetchGallery()]);
    } catch {
      toast.error('Network error.');
    }
  };

  const handleCloseActivity = async () => {
    if (!manageActivity) return;
    setClosingActivity(true);
    try {
      const res = await fetch('/api/activities', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'close',
          activityId: manageActivity.id,
          attendedStudentIds: Array.from(attendedIds),
          firstPlaceStudentId: firstPlaceId || null,
          secondPlaceStudentId: secondPlaceId || null,
          closureNotes: closureNotes.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || 'Upload required proof photos before closing.');
        return;
      }
      toast.success(
        data.xpAwardedCount
          ? `Activity closed! Bonus XP awarded to ${data.xpAwardedCount} student${data.xpAwardedCount > 1 ? 's' : ''}.`
          : 'Activity closed with verified photo proof!'
      );
      setManageActivityId(null);
      await Promise.all([fetchActivities(), fetchGallery()]);
    } catch {
      toast.error('Network error while closing activity.');
    } finally {
      setClosingActivity(false);
    }
  };

  const handleDeleteActivity = async (id: string) => {
    if (!window.confirm('Delete this activity?')) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/activities?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        toast.error('Could not delete activity.');
        return;
      }
      toast.success('Activity deleted.');
      await fetchActivities();
    } finally {
      setBusyId(null);
    }
  };

  const handleManualGalleryUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!galForm.albumTitle.trim()) {
      toast.error('Please enter an album / poster title.');
      return;
    }
    if (selectedFiles.length === 0) {
      toast.error('Select at least one image.');
      return;
    }
    setUploadingGallery(true);
    let uploaded = 0;
    let savedBytes = 0;
    try {
      for (const rawFile of selectedFiles) {
        const compressed = await compressGalleryImage(rawFile);
        savedBytes += Math.max(0, compressed.originalBytes - compressed.compressedBytes);
        const fd = new FormData();
        fd.append('file', compressed.file);
        fd.append('albumCategory', galForm.albumCategory);
        fd.append('albumTitle', galForm.albumTitle.trim());
        fd.append('eventDate', galForm.eventDate);
        fd.append('caption', galForm.caption.trim());
        fd.append(
          'isPublicPromo',
          galForm.albumCategory === 'promotion' && galForm.isPublicPromo ? 'true' : 'false'
        );
        const res = await fetch('/api/gallery', { method: 'POST', body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(data?.error || `Failed to upload ${rawFile.name}`);
          continue;
        }
        uploaded += 1;
      }
      if (uploaded > 0) {
        toast.success(
          savedBytes > 10000
            ? `Uploaded ${uploaded} photo${uploaded > 1 ? 's' : ''} (saved ${formatBytes(savedBytes)} via compression)!`
            : `Uploaded ${uploaded} photo${uploaded > 1 ? 's' : ''}!`
        );
        setShowGalleryUploadModal(false);
        setSelectedFiles([]);
        setGalForm({
          albumCategory: 'internal_event',
          albumTitle: '',
          eventDate: getTodayIso(),
          caption: '',
          isPublicPromo: true,
        });
        await fetchGallery();
      }
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleTogglePublicPromo = async (item: GalleryItem) => {
    try {
      const res = await fetch('/api/gallery', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, isPublicPromo: !item.isPublicPromo }),
      });
      if (!res.ok) {
        toast.error('Could not update visibility.');
        return;
      }
      toast.success(
        !item.isPublicPromo
          ? 'Now visible on your public center page!'
          : 'Hidden from public center page.'
      );
      await fetchGallery();
    } catch {
      toast.error('Network error.');
    }
  };

  const filteredGallery = useMemo(() => {
    return galleryItems.filter((item) => {
      if (galleryFilter === 'all') return true;
      if (galleryFilter === 'activities') {
        return (
          item.albumCategory === 'activity_participants' ||
          item.albumCategory === 'activity_winners'
        );
      }
      return item.albumCategory === galleryFilter;
    });
  }, [galleryItems, galleryFilter]);

  if (!brand.features.activityPlanner) {
    return (
      <div
        className="rounded-3xl border p-8 sm:p-12 text-center space-y-2"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
          color: 'var(--fernly-text)',
        }}
      >
        <CalendarDays className="w-8 h-8 mx-auto opacity-45" />
        <h2 className="text-base font-bold">Activities &amp; Gallery is Disabled</h2>
        <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--fernly-text-muted)' }}>
          Ask your coaching center administrator to enable the Activity Planner &amp; Gallery module.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div
        className="rounded-3xl border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
          color: 'var(--fernly-text)',
        }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span
              className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--fernly-accent) 12%, transparent)',
                color: 'var(--fernly-accent-text)',
              }}
            >
              {subTab === 'calendar' ? (
                <CalendarDays className="w-5 h-5" />
              ) : (
                <ImageIcon className="w-5 h-5" />
              )}
            </span>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
                Activities &amp; Center Gallery
              </h1>
              <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                {isStaff
                  ? 'Schedule events, track attendance & winners, and close with mandatory photo proof.'
                  : role === 'parent'
                    ? 'Stay updated on upcoming center activities, participation & event photos.'
                    : 'Register for upcoming events, earn bonus XP, and download your event photos.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-full p-1 border"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <button
              type="button"
              onClick={() => setSubTab('calendar')}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5"
              style={
                subTab === 'calendar'
                  ? { backgroundColor: 'var(--fernly-accent)', color: '#FFFFFF' }
                  : { color: 'var(--fernly-text-muted)' }
              }
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Calendar ({activities.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('gallery')}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5"
              style={
                subTab === 'gallery'
                  ? { backgroundColor: 'var(--fernly-accent)', color: '#FFFFFF' }
                  : { color: 'var(--fernly-text-muted)' }
              }
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Gallery ({galleryItems.length})</span>
            </button>
          </div>

          {isStaff && subTab === 'calendar' && (
            <button
              type="button"
              onClick={() => setShowScheduleModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white shadow-xs cursor-pointer hover:opacity-95"
              style={{ backgroundColor: 'var(--fernly-accent)' }}
            >
              <Plus className="w-4 h-4" />
              <span>Schedule Activity</span>
            </button>
          )}
          {isStaff && subTab === 'gallery' && (
            <button
              type="button"
              onClick={() => setShowGalleryUploadModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white shadow-xs cursor-pointer hover:opacity-95"
              style={{ backgroundColor: 'var(--fernly-accent)' }}
            >
              <Upload className="w-4 h-4" />
              <span>Upload Photos</span>
            </button>
          )}
        </div>
      </div>

      {schemaMissing && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 px-4 py-3 text-xs font-medium">
          Run <code className="font-mono font-bold">supabase/migrations/20270102_activity_planner_and_gallery.sql</code> in Supabase SQL Editor to activate live activity scheduling &amp; gallery storage.
        </div>
      )}

      {/* CALENDAR SUB-TAB */}
      {subTab === 'calendar' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'upcoming', label: 'Upcoming' },
                  { id: 'closed', label: 'Completed' },
                  { id: 'all', label: 'All Events' },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors"
                  style={
                    statusFilter === pill.id
                      ? {
                          backgroundColor: 'var(--fernly-accent)',
                          borderColor: 'var(--fernly-accent)',
                          color: '#FFFFFF',
                        }
                      : {
                          backgroundColor: 'var(--fernly-surface)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }
                  }
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--fernly-text-muted)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search activities..."
                className="w-full pl-9 pr-3 py-2 rounded-full border text-xs outline-none"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              />
            </div>
          </div>

          {loadingActivities ? (
            <div className="py-12 text-center">
              <Loader2 className="w-5 h-5 animate-spin mx-auto opacity-60" />
            </div>
          ) : filteredActivities.length === 0 ? (
            <div
              className="rounded-3xl border border-dashed p-10 text-center space-y-2"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text-muted)',
              }}
            >
              <CalendarDays className="w-7 h-7 mx-auto opacity-50" />
              <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
                No activities found
              </p>
              <p className="text-xs">
                {isStaff
                  ? 'Click "Schedule Activity" to plan your next test, mock interview, extra class, or competition.'
                  : 'New upcoming events scheduled by your teachers will appear right here.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredActivities.map((act) => {
                const badge = ACTIVITY_BADGE_MAP[act.activityType] || {
                  label: act.activityType,
                  color: '#0F5132',
                };
                const dateInfo = formatDateBadge(act.eventDate);
                const childRegs =
                  role === 'parent'
                    ? act.registrations.filter(
                        (r) =>
                          childStudentIds.length === 0 ||
                          childStudentIds.includes(r.studentId) ||
                          (r.studentCode && childStudentIds.includes(r.studentCode))
                      )
                    : [];
                const seatFull = Boolean(
                  act.maxSeats && act.registrationCount >= act.maxSeats && !act.myRegistration
                );

                return (
                  <div
                    key={act.id}
                    className="rounded-3xl border p-5 flex flex-col justify-between gap-4 transition-shadow hover:shadow-sm"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    <div className="flex items-start gap-4">
                      {/* Date Pill */}
                      <div
                        className="w-14 h-16 rounded-2xl border flex flex-col items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${badge.color} 11%, var(--fernly-surface))`,
                          borderColor: `color-mix(in srgb, ${badge.color} 28%, transparent)`,
                        }}
                      >
                        <span
                          className="text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: badge.color }}
                        >
                          {dateInfo.mon}
                        </span>
                        <span className="text-xl font-extrabold leading-none">{dateInfo.day}</span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${badge.color} 13%, var(--fernly-surface))`,
                              color: badge.color,
                            }}
                          >
                            {badge.label}
                          </span>
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                            style={{
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-text-muted)',
                            }}
                          >
                            {act.targetBatch}
                          </span>
                          {act.status === 'closed' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Completed
                            </span>
                          )}
                          {act.status === 'cancelled' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                              Cancelled
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm sm:text-base font-extrabold leading-snug">
                          {act.title}
                        </h3>
                        {act.description && (
                          <p
                            className="text-xs line-clamp-2"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            {act.description}
                          </p>
                        )}

                        <div
                          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] pt-1"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          {(act.startTime || act.endTime) && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {act.startTime || '—'}
                              {act.endTime ? ` – ${act.endTime}` : ''}
                            </span>
                          )}
                          {act.venue && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" />
                              {act.venue}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" />
                            {act.registrationCount}
                            {act.maxSeats ? ` / ${act.maxSeats}` : ''} registered
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Winners Banner on Closed Activities */}
                    {act.status === 'closed' &&
                      (act.firstPlaceStudentName || act.secondPlaceStudentName) && (
                        <div className="rounded-2xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/25 px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                            <Trophy className="w-3.5 h-3.5" />
                            Winners:
                          </span>
                          {act.firstPlaceStudentName && (
                            <span className="font-semibold">
                              1st: <span className="font-extrabold">{act.firstPlaceStudentName}</span>
                            </span>
                          )}
                          {act.secondPlaceStudentName && (
                            <span className="font-semibold">
                              2nd: <span className="font-extrabold">{act.secondPlaceStudentName}</span>
                            </span>
                          )}
                        </div>
                      )}

                    {/* Parent child status */}
                    {role === 'parent' && childRegs.length > 0 && (
                      <div
                        className="rounded-2xl px-3.5 py-2 text-xs flex flex-wrap items-center gap-2"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          color: 'var(--fernly-text)',
                        }}
                      >
                        {childRegs.map((cr) => (
                          <span key={cr.id} className="inline-flex items-center gap-1.5 font-semibold">
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            {cr.studentName}:{' '}
                            {cr.placement
                              ? `${cr.placement} Place Winner (+${cr.xpAwarded} XP)`
                              : cr.attended
                                ? `Attended (+${cr.xpAwarded} XP)`
                                : 'Registered'}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Footer Actions */}
                    <div
                      className="pt-3 border-t flex flex-wrap items-center justify-between gap-2"
                      style={{ borderColor: 'var(--fernly-border)' }}
                    >
                      <div className="flex items-center gap-2 text-[11px] font-semibold">
                        <span style={{ color: 'var(--fernly-text-muted)' }}>
                          {act.participantPhotos.length} group &bull; {act.winnersPhotos.length}{' '}
                          winner photos
                        </span>
                        {act.status === 'scheduled' && isStaff && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--fernly-accent) 10%, transparent)',
                              color: 'var(--fernly-accent-text)',
                            }}
                          >
                            <ShieldCheck className="w-3 h-3" />
                            {act.requiresWinnersPhoto ? '2 photo sets req.' : '1 photo set req.'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {isStaff && (
                          <>
                            <button
                              type="button"
                              onClick={() => openManageDrawer(act)}
                              className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white cursor-pointer hover:opacity-95"
                              style={{ backgroundColor: 'var(--fernly-accent)' }}
                            >
                              {act.status === 'closed' ? 'View Proof & Winners' : 'Manage & Close'}
                            </button>
                            {act.status !== 'closed' && (
                              <button
                                type="button"
                                disabled={busyId === act.id}
                                onClick={() => handleDeleteActivity(act.id)}
                                className="p-1.5 rounded-full border text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                style={{ borderColor: 'var(--fernly-border)' }}
                                aria-label="Delete activity"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}

                        {role === 'student' && act.status === 'scheduled' && (
                          <button
                            type="button"
                            disabled={busyId === act.id || seatFull}
                            onClick={() => handleRegisterToggle(act)}
                            className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 ${
                              act.myRegistration
                                ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'text-white'
                            }`}
                            style={
                              act.myRegistration
                                ? undefined
                                : { backgroundColor: 'var(--fernly-accent)' }
                            }
                          >
                            {busyId === act.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : act.myRegistration ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : null}
                            <span>
                              {act.myRegistration
                                ? 'Registered'
                                : seatFull
                                  ? 'Full'
                                  : 'Register Now'}
                            </span>
                          </button>
                        )}

                        {role === 'student' && act.myRegistration && act.status === 'closed' && (
                          <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            {act.myRegistration.placement
                              ? `${act.myRegistration.placement} Place • +${act.myRegistration.xpAwarded} XP`
                              : act.myRegistration.attended
                                ? `Attended • +${act.myRegistration.xpAwarded} XP`
                                : 'Registered'}
                          </span>
                        )}

                        {(act.participantPhotos.length > 0 || act.winnersPhotos.length > 0) &&
                          !isStaff && (
                            <button
                              type="button"
                              onClick={() => {
                                const all = [...act.winnersPhotos, ...act.participantPhotos].map(
                                  (p) => ({
                                    id: p.id,
                                    imageUrl: p.imageUrl,
                                    title: act.title,
                                    subtitle:
                                      p.albumCategory === 'activity_winners'
                                        ? '1st & 2nd Place Winners'
                                        : 'Participants / Group Photo',
                                    badge:
                                      p.albumCategory === 'activity_winners'
                                        ? 'Winners'
                                        : 'Participants',
                                  })
                                );
                                setLightboxList(all);
                                setLightboxIdx(0);
                              }}
                              className="px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                              style={{
                                borderColor: 'var(--fernly-border)',
                                color: 'var(--fernly-text)',
                              }}
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>Photos</span>
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* GALLERY SUB-TAB */}
      {subTab === 'gallery' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: 'All Photos' },
                { id: 'activities', label: 'Activity Albums' },
                { id: 'internal_event', label: 'Internal Events' },
                { id: 'promotion', label: 'Promotions & Posters' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setGalleryFilter(pill.id)}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors"
                style={
                  galleryFilter === pill.id
                    ? {
                        backgroundColor: 'var(--fernly-accent)',
                        borderColor: 'var(--fernly-accent)',
                        color: '#FFFFFF',
                      }
                    : {
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text-muted)',
                      }
                }
              >
                {pill.label}
              </button>
            ))}
          </div>

          {loadingGallery ? (
            <div className="py-12 text-center">
              <Loader2 className="w-5 h-5 animate-spin mx-auto opacity-60" />
            </div>
          ) : filteredGallery.length === 0 ? (
            <div
              className="rounded-3xl border border-dashed p-10 text-center space-y-2"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text-muted)',
              }}
            >
              <PartyPopper className="w-7 h-7 mx-auto opacity-50" />
              <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
                No photos in this gallery yet
              </p>
              <p className="text-xs">
                {isStaff
                  ? 'Close an activity with proof photos or click "Upload Photos" to add guest lectures, birthdays, celebrations, or new batch posters.'
                  : 'Event photos and new batch posters from your coaching center will appear here.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredGallery.map((item, idx) => (
                <div
                  key={item.id}
                  className="group rounded-3xl border overflow-hidden flex flex-col transition-shadow hover:shadow-md"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxList(
                        filteredGallery.map((g) => ({
                          id: g.id,
                          imageUrl: g.imageUrl,
                          title: g.albumTitle,
                          subtitle: g.caption || formatDateBadge(g.eventDate).full,
                          badge: GALLERY_CATEGORY_LABELS[g.albumCategory],
                        }))
                      );
                      setLightboxIdx(idx);
                    }}
                    className="relative aspect-[4/3] w-full bg-black/5 dark:bg-black/30 overflow-hidden cursor-pointer"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.albumTitle}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-black/65 text-white backdrop-blur-xs">
                      {GALLERY_CATEGORY_LABELS[item.albumCategory]}
                    </span>
                    {item.albumCategory === 'promotion' && item.isPublicPromo && (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white inline-flex items-center gap-1">
                        <ExternalLink className="w-2.5 h-2.5" />
                        Public
                      </span>
                    )}
                  </button>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-0.5">
                      <p className="text-xs font-extrabold truncate">{item.albumTitle}</p>
                      <p className="text-[11px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                        {item.caption || formatDateBadge(item.eventDate).full}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--fernly-border)' }}>
                      <button
                        type="button"
                        onClick={() =>
                          triggerBrowserDownload(
                            item.imageUrl,
                            `${item.albumTitle.replace(/[^a-z0-9]+/gi, '_')}.webp`
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer hover:opacity-80"
                        style={{ color: 'var(--fernly-accent-text)' }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>

                      {isStaff && (
                        <div className="flex items-center gap-1.5">
                          {item.albumCategory === 'promotion' && (
                            <button
                              type="button"
                              onClick={() => handleTogglePublicPromo(item)}
                              title={
                                item.isPublicPromo
                                  ? 'Hide from public /c/[slug] page'
                                  : 'Show on public /c/[slug] page'
                              }
                              className="p-1.5 rounded-full border cursor-pointer hover:opacity-80"
                              style={{ borderColor: 'var(--fernly-border)' }}
                            >
                              {item.isPublicPromo ? (
                                <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5 opacity-60" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteGalleryItem(item.id)}
                            className="p-1.5 rounded-full border text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            style={{ borderColor: 'var(--fernly-border)' }}
                            aria-label="Delete photo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SCHEDULE ACTIVITY MODAL */}
      {mounted &&
        showScheduleModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowScheduleModal(false)}
          >
            <form
              onSubmit={handleScheduleSubmit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <div
                className="px-5 py-4 border-b flex items-center justify-between"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <h2 className="text-base font-extrabold">Schedule Center Activity</h2>
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="p-1.5 rounded-full border cursor-pointer"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
                <label className="block space-y-1">
                  <span className="font-bold">Activity Title *</span>
                  <input
                    type="text"
                    required
                    value={schedForm.title}
                    onChange={(e) => setSchedForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g., Saturday Debate Competition"
                    className="w-full px-3.5 py-2.5 rounded-xl border outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-bold">Activity Type *</span>
                    <select
                      value={schedForm.activityType}
                      onChange={(e) =>
                        setSchedForm((p) => ({
                          ...p,
                          activityType: e.target.value as ActivityType,
                        }))
                      }
                      className="w-full px-3 py-2.5 rounded-xl border outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="font-bold">Target Batch</span>
                    <select
                      value={schedForm.targetBatch}
                      onChange={(e) =>
                        setSchedForm((p) => ({ ...p, targetBatch: e.target.value }))
                      }
                      className="w-full px-3 py-2.5 rounded-xl border outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      {batchOptions.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div
                  className="rounded-xl px-3 py-2 text-[11px] font-medium border"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--fernly-accent) 8%, transparent)',
                    borderColor: 'color-mix(in srgb, var(--fernly-accent) 22%, transparent)',
                    color: 'var(--fernly-accent-text)',
                  }}
                >
                  Closure Proof Rule:{' '}
                  {requiresWinnersPhoto(schedForm.activityType)
                    ? 'Both Participants Photo AND Winners Photo (1st & 2nd) will be required to close.'
                    : 'Participants / Group Photo is required; Winners Photo is optional for this event type.'}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block space-y-1">
                    <span className="font-bold">Event Date *</span>
                    <input
                      type="date"
                      required
                      value={schedForm.eventDate}
                      onChange={(e) => setSchedForm((p) => ({ ...p, eventDate: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-bold">Start Time</span>
                    <input
                      type="time"
                      value={schedForm.startTime}
                      onChange={(e) => setSchedForm((p) => ({ ...p, startTime: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-bold">End Time</span>
                    <input
                      type="time"
                      value={schedForm.endTime}
                      onChange={(e) => setSchedForm((p) => ({ ...p, endTime: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-bold">Venue / Room</span>
                    <input
                      type="text"
                      value={schedForm.venue}
                      onChange={(e) => setSchedForm((p) => ({ ...p, venue: e.target.value }))}
                      placeholder="e.g., Main Hall / Room 2"
                      className="w-full px-3.5 py-2.5 rounded-xl border outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-bold">Max Seats (optional)</span>
                    <input
                      type="number"
                      min={1}
                      max={2000}
                      value={schedForm.maxSeats}
                      onChange={(e) => setSchedForm((p) => ({ ...p, maxSeats: e.target.value }))}
                      placeholder="Unlimited"
                      className="w-full px-3.5 py-2.5 rounded-xl border outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="font-bold">Instructions / Description</span>
                  <textarea
                    rows={3}
                    value={schedForm.description}
                    onChange={(e) =>
                      setSchedForm((p) => ({ ...p, description: e.target.value }))
                    }
                    placeholder="Share preparation topics, rules, or dress code..."
                    className="w-full px-3.5 py-2.5 rounded-xl border outline-none resize-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </label>
              </div>

              <div
                className="px-5 py-3.5 border-t flex items-center justify-end gap-2"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 rounded-full border text-xs font-bold cursor-pointer"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSchedule}
                  className="px-5 py-2 rounded-full text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  {savingSchedule && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Publish Activity</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MANAGE & PHOTO-GATED CLOSE DRAWER */}
      {mounted &&
        manageActivity &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-black/55 backdrop-blur-xs flex justify-end"
            onClick={() => setManageActivityId(null)}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl h-full border-l shadow-2xl flex flex-col"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <div
                className="px-5 py-4 border-b flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="min-w-0">
                  <p
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--fernly-accent-text)' }}
                  >
                    Photo-Gated Activity Closure
                  </p>
                  <h2 className="text-base font-extrabold truncate">{manageActivity.title}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setManageActivityId(null)}
                  className="p-2 rounded-full border cursor-pointer"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                {/* 2-Zone Photo Proof Uploader */}
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider">
                    1. Mandatory Closure Proof Photos
                  </h3>

                  {/* Zone 1: Participants */}
                  <div
                    className="rounded-2xl border p-4 space-y-2.5"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor:
                        manageActivity.participantPhotos.length > 0
                          ? '#10B981'
                          : 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold">Participants / Group Photo</p>
                        <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          Students performing or taking the test
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          manageActivity.participantPhotos.length > 0
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {manageActivity.participantPhotos.length > 0
                          ? `${manageActivity.participantPhotos.length} uploaded`
                          : 'Required'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {manageActivity.participantPhotos.map((p) => (
                        <div key={p.id} className="relative w-20 h-16 rounded-xl overflow-hidden border">
                          <img src={p.imageUrl} alt="Participant" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => handleDeleteGalleryItem(p.id)}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      <label className="w-20 h-16 rounded-xl border border-dashed flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:opacity-80">
                        {uploadingZone === 'participants' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <Upload className="w-4 h-4" />
                            <span className="text-[10px] font-bold">Add</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            handleUploadClosurePhotos(manageActivity, 'participants', e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Zone 2: Winners */}
                  <div
                    className="rounded-2xl border p-4 space-y-2.5"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor:
                        manageActivity.winnersPhotos.length > 0
                          ? '#10B981'
                          : 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold">Winners Photo (1st &amp; 2nd Place)</p>
                        <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          {manageActivity.requiresWinnersPhoto
                            ? 'Required for competitions, tests & mock interviews'
                            : 'Optional for extra classes, exam prep & workshops'}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          manageActivity.winnersPhotos.length > 0
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : manageActivity.requiresWinnersPhoto
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {manageActivity.winnersPhotos.length > 0
                          ? `${manageActivity.winnersPhotos.length} uploaded`
                          : manageActivity.requiresWinnersPhoto
                            ? 'Required'
                            : 'Optional'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {manageActivity.winnersPhotos.map((p) => (
                        <div key={p.id} className="relative w-20 h-16 rounded-xl overflow-hidden border">
                          <img src={p.imageUrl} alt="Winners" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => handleDeleteGalleryItem(p.id)}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      <label className="w-20 h-16 rounded-xl border border-dashed flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:opacity-80">
                        {uploadingZone === 'winners' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <Upload className="w-4 h-4" />
                            <span className="text-[10px] font-bold">Add</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            handleUploadClosurePhotos(manageActivity, 'winners', e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Attendance Checklist */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider">
                      2. Attendance ({attendedIds.size} / {manageActivity.registrations.length})
                    </h3>
                    <span className="text-[10px] font-bold" style={{ color: 'var(--fernly-accent-text)' }}>
                      +{ACTIVITY_XP_REWARDS.attended} XP attended
                    </span>
                  </div>

                  {manageActivity.registrations.length === 0 ? (
                    <p
                      className="rounded-xl border border-dashed p-4 text-center text-[11px]"
                      style={{ borderColor: 'var(--fernly-border)', color: 'var(--fernly-text-muted)' }}
                    >
                      No students have registered yet. You can still close the activity with proof photos.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {manageActivity.registrations.map((reg) => {
                        const checked =
                          attendedIds.has(reg.studentId) ||
                          firstPlaceId === reg.studentId ||
                          secondPlaceId === reg.studentId;
                        return (
                          <label
                            key={reg.id}
                            className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 cursor-pointer"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: checked ? '#10B981' : 'var(--fernly-border)',
                            }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setAttendedIds((prev) => {
                                    const next = new Set(prev);
                                    if (e.target.checked) next.add(reg.studentId);
                                    else next.delete(reg.studentId);
                                    return next;
                                  });
                                }}
                                className="rounded"
                              />
                              <div className="min-w-0">
                                <p className="font-bold truncate">{reg.studentName}</p>
                                <p className="text-[10px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                                  {reg.studentCode || reg.batchName || 'Registered Student'}
                                </p>
                              </div>
                            </div>
                            {reg.xpAwarded > 0 && (
                              <span className="text-[10px] font-bold text-emerald-600">
                                +{reg.xpAwarded} XP
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Winner Tagging */}
                {manageActivity.registrations.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider">
                      3. Tag Winners (Auto Bonus XP)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="font-bold text-amber-700 dark:text-amber-300">
                          1st Place (+{ACTIVITY_XP_REWARDS.firstPlace} XP)
                        </span>
                        <select
                          value={firstPlaceId}
                          onChange={(e) => setFirstPlaceId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border outline-none"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          <option value="">None</option>
                          {manageActivity.registrations.map((r) => (
                            <option key={r.studentId} value={r.studentId}>
                              {r.studentName}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold">
                          2nd Place (+{ACTIVITY_XP_REWARDS.secondPlace} XP)
                        </span>
                        <select
                          value={secondPlaceId}
                          onChange={(e) => setSecondPlaceId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border outline-none"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          <option value="">None</option>
                          {manageActivity.registrations
                            .filter((r) => r.studentId !== firstPlaceId)
                            .map((r) => (
                              <option key={r.studentId} value={r.studentId}>
                                {r.studentName}
                              </option>
                            ))}
                        </select>
                      </label>
                    </div>
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="font-bold">Closure Remarks (optional)</span>
                  <textarea
                    rows={2}
                    value={closureNotes}
                    onChange={(e) => setClosureNotes(e.target.value)}
                    placeholder="Highlights or feedback from the session..."
                    className="w-full px-3 py-2 rounded-xl border outline-none resize-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </label>
              </div>

              {(() => {
                const hasParticipants = manageActivity.participantPhotos.length >= 1;
                const hasWinners =
                  !manageActivity.requiresWinnersPhoto ||
                  manageActivity.winnersPhotos.length >= 1;
                const canClose = hasParticipants && hasWinners;
                return (
                  <div
                    className="px-5 py-4 border-t space-y-2.5"
                    style={{ borderColor: 'var(--fernly-border)' }}
                  >
                    {!canClose && (
                      <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                        {!hasParticipants && !hasWinners
                          ? 'Upload both Participants Photo and Winners Photo to unlock closure.'
                          : !hasParticipants
                            ? 'Upload at least 1 Participants / Group Photo to unlock closure.'
                            : 'Upload at least 1 Winners Photo (1st & 2nd place) to unlock closure.'}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={!canClose || closingActivity}
                      onClick={handleCloseActivity}
                      className="w-full py-2.5 rounded-full text-xs font-extrabold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                      style={{ backgroundColor: 'var(--fernly-accent)' }}
                    >
                      {closingActivity ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>
                        {manageActivity.status === 'closed'
                          ? 'Save Updates'
                          : 'Mark Activity Closed'}
                      </span>
                    </button>
                  </div>
                );
              })()}
            </aside>
          </div>,
          document.body
        )}

      {/* MANUAL GALLERY UPLOAD MODAL */}
      {mounted &&
        showGalleryUploadModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowGalleryUploadModal(false)}
          >
            <form
              onSubmit={handleManualGalleryUpload}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <div
                className="px-5 py-4 border-b flex items-center justify-between"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <h2 className="text-base font-extrabold">Upload to Center Gallery</h2>
                <button
                  type="button"
                  onClick={() => setShowGalleryUploadModal(false)}
                  className="p-1.5 rounded-full border cursor-pointer"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs overflow-y-auto">
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'internal_event', label: 'Internal Event', icon: PartyPopper },
                      { id: 'promotion', label: 'Promotion / Poster', icon: Megaphone },
                    ] as const
                  ).map((cat) => {
                    const Icon = cat.icon;
                    const active = galForm.albumCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setGalForm((p) => ({ ...p, albumCategory: cat.id }))
                        }
                        className="rounded-2xl border p-3 flex flex-col items-center gap-1.5 font-bold cursor-pointer"
                        style={
                          active
                            ? {
                                backgroundColor: 'color-mix(in srgb, var(--fernly-accent) 12%, transparent)',
                                borderColor: 'var(--fernly-accent)',
                                color: 'var(--fernly-accent-text)',
                              }
                            : {
                                backgroundColor: 'var(--fernly-canvas)',
                                borderColor: 'var(--fernly-border)',
                                color: 'var(--fernly-text-muted)',
                              }
                        }
                      >
                        <Icon className="w-4 h-4" />
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>

                <label className="block space-y-1">
                  <span className="font-bold">Album / Poster Title *</span>
                  <input
                    type="text"
                    required
                    value={galForm.albumTitle}
                    onChange={(e) => setGalForm((p) => ({ ...p, albumTitle: e.target.value }))}
                    placeholder={
                      galForm.albumCategory === 'promotion'
                        ? 'e.g., New Spoken English Batch — Feb 2027'
                        : 'e.g., Guest Lecture / Birthday Celebration'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-bold">Date</span>
                  <input
                    type="date"
                    value={galForm.eventDate}
                    onChange={(e) => setGalForm((p) => ({ ...p, eventDate: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-bold">Caption (optional)</span>
                  <input
                    type="text"
                    value={galForm.caption}
                    onChange={(e) => setGalForm((p) => ({ ...p, caption: e.target.value }))}
                    placeholder="Short note shown under the photo..."
                    className="w-full px-3.5 py-2.5 rounded-xl border outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </label>

                {galForm.albumCategory === 'promotion' && (
                  <label
                    className="flex items-start gap-2.5 rounded-2xl border p-3 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={galForm.isPublicPromo}
                      onChange={(e) =>
                        setGalForm((p) => ({ ...p, isPublicPromo: e.target.checked }))
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <p className="font-bold">Show on Public Center Page (/c/{brand.slug})</p>
                      <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                        Let prospective students &amp; parents see this new batch poster publicly.
                      </p>
                    </div>
                  </label>
                )}

                <label
                  className="block rounded-2xl border border-dashed p-5 text-center cursor-pointer hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <Upload className="w-5 h-5 mx-auto mb-1 opacity-70" />
                  <p className="font-bold">
                    {selectedFiles.length > 0
                      ? `${selectedFiles.length} image${selectedFiles.length > 1 ? 's' : ''} selected`
                      : 'Choose photos (auto-compressed before upload)'}
                  </p>
                  <p className="text-[10px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    JPEG, PNG, or WebP &bull; Stored strictly under your center
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
                  />
                </label>
              </div>

              <div
                className="px-5 py-3.5 border-t flex items-center justify-end gap-2"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <button
                  type="button"
                  onClick={() => setShowGalleryUploadModal(false)}
                  className="px-4 py-2 rounded-full border text-xs font-bold cursor-pointer"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingGallery}
                  className="px-5 py-2 rounded-full text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  {uploadingGallery && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Upload</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* FULL-SCREEN PORTALED LIGHTBOX */}
      {mounted &&
        lightboxList.length > 0 &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-xs flex flex-col justify-between p-4"
            onClick={() => setLightboxList([])}
          >
            <div
              className="flex items-center justify-between gap-3 text-white max-w-6xl w-full mx-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <p className="text-sm font-extrabold truncate">{lightboxList[lightboxIdx]?.title}</p>
                <p className="text-xs text-white/70 truncate">
                  {lightboxList[lightboxIdx]?.badge}
                  {lightboxList[lightboxIdx]?.subtitle
                    ? ` • ${lightboxList[lightboxIdx]?.subtitle}`
                    : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const cur = lightboxList[lightboxIdx];
                    if (cur) {
                      triggerBrowserDownload(
                        cur.imageUrl,
                        `${cur.title.replace(/[^a-z0-9]+/gi, '_')}.webp`
                      );
                    }
                  }}
                  className="px-3.5 py-2 rounded-full bg-white text-[#111] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxList([])}
                  className="p-2 rounded-full bg-white/15 text-white cursor-pointer hover:bg-white/25"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              className="flex-1 flex items-center justify-center relative my-4"
              onClick={(e) => e.stopPropagation()}
            >
              {lightboxList.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((i) => (i - 1 + lightboxList.length) % lightboxList.length)
                  }
                  className="absolute left-2 sm:left-6 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/30 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              <img
                src={lightboxList[lightboxIdx]?.imageUrl}
                alt={lightboxList[lightboxIdx]?.title}
                className="max-h-[75vh] max-w-full rounded-2xl object-contain"
              />
              {lightboxList.length > 1 && (
                <button
                  type="button"
                  onClick={() => setLightboxIdx((i) => (i + 1) % lightboxList.length)}
                  className="absolute right-2 sm:right-6 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/30 cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            <p className="text-center text-xs text-white/60">
              {lightboxIdx + 1} / {lightboxList.length}
            </p>
          </div>,
          document.body
        )}
    </div>
  );
}
