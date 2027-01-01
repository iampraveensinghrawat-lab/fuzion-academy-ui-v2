'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { STUDY_MATERIALS, StudyMaterial } from '@/lib/materialsData';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { useModalEscape } from '@/lib/useModalEscape';
import { devWarn } from '@/lib/devLog';
import {
  FileText,
  Download,
  Eye,
  Search,
  Filter,
  X,
  Upload,
  CheckCircle,
  ExternalLink,
  Trash2,
  RefreshCw,
  Loader2,
  Lock,
  LogIn,
  ShieldCheck,
  Users,
  BookOpen,
  ClipboardPlus,
  Calendar,
} from 'lucide-react';

interface AcademyBatchOption {
  id: string;
  name: string;
  level?: string;
}

interface AcademyStudentOption {
  id: string;
  name: string;
  email?: string;
  studentCode?: string;
  batch?: string;
}

interface MaterialReaderEntry {
  studentId: string;
  studentCode: string | null;
  studentName: string | null;
  openCount: number;
  lastOpenedAt: string;
}

interface ReadLogsState {
  countsByMaterialId: Record<string, number>;
  readersByMaterialId: Record<string, MaterialReaderEntry[]>;
}

const ENGLISH_CATEGORIES = [
  'Speaking & Discussion',
  'Grammar Practice',
  'Debates & Discussions',
  'Pronunciation & Phonetics',
  'ESL Games & Activities',
] as const;

const GENERAL_CATEGORIES = [
  'Mathematics',
  'Science',
  'Physics / Chemistry / Biology',
  'Social Studies',
  'Worksheets & Question Papers',
  'Chapter Notes',
  'Other',
] as const;

const ENGLISH_LEVELS = [
  { value: 'A1-A2', label: 'A1-A2 Elementary' },
  { value: 'B1-B2', label: 'B1-B2 Intermediate' },
  { value: 'C1 Advanced', label: 'C1 Advanced' },
] as const;

const GENERAL_LEVELS = [
  { value: 'All Levels', label: 'All Levels' },
  { value: 'Foundation', label: 'Foundation' },
  { value: 'Class 6-8', label: 'Class 6-8' },
  { value: 'Class 9-10', label: 'Class 9-10' },
  { value: 'Class 11-12', label: 'Class 11-12' },
  { value: 'Exam Prep', label: 'Exam Prep' },
] as const;

const SAFE_WATERMARK_POSITIONS: ReadonlyArray<React.CSSProperties> = [
  { top: '8%', left: '5%' },
  { top: '10%', right: '6%' },
  { top: '26%', right: '8%' },
  { bottom: '20%', left: '6%' },
  { bottom: '22%', right: '7%' },
  { top: '42%', left: '6%' },
  { top: '18%', left: '34%' },
  { bottom: '28%', left: '36%' },
];

function getDefaultDueDateInput(daysFromNow = 3): string {
  const date = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDueDateDisplay(rawDate: string): string {
  const trimmed = rawDate.trim();
  if (!trimmed) {
    return new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  const parsed = new Date(`${trimmed}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatOpenedTimestamp(iso: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getPdfUrl(filePath: string, fileName: string, isDownload = false): string {
  if (!filePath && !fileName) return '';
  if (filePath.startsWith('/api/pdf')) {
    return isDownload ? `${filePath}${filePath.includes('?') ? '&' : '?'}download=1` : filePath;
  }
  const resolvedName =
    fileName?.trim() ||
    (filePath.startsWith('http://') || filePath.startsWith('https://')
      ? filePath.split('/').pop()?.split('?')[0] || ''
      : filePath);
  if (resolvedName && resolvedName.toLowerCase().endsWith('.pdf')) {
    return `/api/pdf?file=${encodeURIComponent(resolvedName)}${isDownload ? '&download=1' : ''}`;
  }
  if (filePath.startsWith('https://')) {
    return filePath;
  }
  return '';
}

function getDisplayTitle(title: string): string {
  return (title || 'Untitled PDF').replace(/_/g, ' ');
}

export default function MaterialsTab() {
  const { currentUser } = useAuthStore();
  const brand = useTenantBranding();
  const isSignedIn = Boolean(currentUser);
  const activeRole = currentUser?.role;
  const isStaff = activeRole === 'teacher' || activeRole === 'admin';
  const isStudent = activeRole === 'student';
  const isGeneralAcademy = brand.academyCategory === 'general';
  const canViewSharedEnglishPdfs =
    brand.academyCategory !== 'general' && brand.features.sharedPdfLibrary;
  const canUploadPdfs = brand.features.pdfUploader;
  const hasStudyLibrary = canViewSharedEnglishPdfs || canUploadPdfs;

  const categoryOptions = useMemo<string[]>(
    () => (isGeneralAcademy ? [...GENERAL_CATEGORIES] : [...ENGLISH_CATEGORIES]),
    [isGeneralAcademy]
  );
  const levelOptions = useMemo(
    () => (isGeneralAcademy ? [...GENERAL_LEVELS] : [...ENGLISH_LEVELS]),
    [isGeneralAcademy]
  );
  const defaultCategory = categoryOptions[0];
  const defaultLevel = levelOptions[0].value;
  const levelFieldLabel = isGeneralAcademy ? 'Academic Level' : 'CEFR Level';

  const filterCategories = useMemo(() => ['All', ...categoryOptions], [categoryOptions]);
  const filterLevels = useMemo(() => ['All', ...levelOptions.map((l) => l.value)], [levelOptions]);

  const [cloudMaterials, setCloudMaterials] = useState<StudyMaterial[]>([]);
  const [materialsLoaded, setMaterialsLoaded] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedLevel, setSelectedLevel] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingMaterial, setViewingMaterial] = useState<StudyMaterial | null>(null);
  const [watermarkPosIdx, setWatermarkPosIdx] = useState(0);

  // Staff lookup data: batches, students, and read-logs
  const [academyBatches, setAcademyBatches] = useState<AcademyBatchOption[]>([]);
  const [academyStudents, setAcademyStudents] = useState<AcademyStudentOption[]>([]);
  const [readLogs, setReadLogs] = useState<ReadLogsState>({
    countsByMaterialId: {},
    readersByMaterialId: {},
  });

  // Upload PDF Modal State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [modalFile, setModalFile] = useState<File | null>(null);
  const [modalTitle, setModalTitle] = useState('');
  const [modalLevel, setModalLevel] = useState<string>(defaultLevel);
  const [modalCategory, setModalCategory] = useState<string>(defaultCategory);
  const [modalDescription, setModalDescription] = useState('');
  const [modalTargetBatch, setModalTargetBatch] = useState('All Batches');
  const [modalWatermark, setModalWatermark] = useState(false);
  const [modalAlsoAssignHw, setModalAlsoAssignHw] = useState(false);
  const [modalHwTargetType, setModalHwTargetType] = useState<'batch' | 'student'>('batch');
  const [modalHwBatch, setModalHwBatch] = useState('All Batches');
  const [modalHwStudentCode, setModalHwStudentCode] = useState('');
  const [modalHwDueDate, setModalHwDueDate] = useState(() => getDefaultDueDateInput(3));
  const [modalHwInstructions, setModalHwInstructions] = useState('');
  const [modalUploading, setModalUploading] = useState(false);
  const [modalSuccess, setModalSuccess] = useState<string | null>(null);
  const [modalError, setModalError] = useState('');

  // Replace PDF Modal State
  const [replacingMaterial, setReplacingMaterial] = useState<StudyMaterial | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceTitle, setReplaceTitle] = useState('');
  const [replaceLevel, setReplaceLevel] = useState<string>(defaultLevel);
  const [replaceCategory, setReplaceCategory] = useState<string>(defaultCategory);
  const [replaceDescription, setReplaceDescription] = useState('');
  const [replaceTargetBatch, setReplaceTargetBatch] = useState('All Batches');
  const [replaceWatermark, setReplaceWatermark] = useState(false);
  const [replaceUploading, setReplaceUploading] = useState(false);
  const [replaceError, setReplaceError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Assign as Homework Modal State
  const [assigningMaterial, setAssigningMaterial] = useState<StudyMaterial | null>(null);
  const [hwTitle, setHwTitle] = useState('');
  const [hwTargetType, setHwTargetType] = useState<'batch' | 'student'>('batch');
  const [hwBatch, setHwBatch] = useState('All Batches');
  const [hwStudentCode, setHwStudentCode] = useState('');
  const [hwDueDate, setHwDueDate] = useState(() => getDefaultDueDateInput(3));
  const [hwInstructions, setHwInstructions] = useState('');
  const [hwSubmitting, setHwSubmitting] = useState(false);
  const [hwError, setHwError] = useState('');
  const [hwSuccess, setHwSuccess] = useState(false);

  // Opened By (read-logs) Modal State
  const [readersModalMaterial, setReadersModalMaterial] = useState<StudyMaterial | null>(null);

  const anyModalOpen = Boolean(
    viewingMaterial ||
      replacingMaterial ||
      isUploadModalOpen ||
      assigningMaterial ||
      readersModalMaterial
  );

  // Close topmost modal on Escape
  useModalEscape(anyModalOpen, () => {
    if (readersModalMaterial) setReadersModalMaterial(null);
    else if (assigningMaterial) setAssigningMaterial(null);
    else if (replacingMaterial) setReplacingMaterial(null);
    else if (isUploadModalOpen) setIsUploadModalOpen(false);
    else if (viewingMaterial) setViewingMaterial(null);
  });

  // Lock background page scroll while any modal is open
  useEffect(() => {
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [anyModalOpen]);

  // Fetch live academy materials (strictly server-scoped by academy_id)
  useEffect(() => {
    let active = true;
    if (!isSignedIn || !hasStudyLibrary) {
      setCloudMaterials([]);
      setMaterialsLoaded(true);
      return;
    }
    setMaterialsLoaded(false);
    fetch('/api/materials', { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.materials && Array.isArray(data.materials)) {
          setCloudMaterials(data.materials);
        } else {
          setCloudMaterials([]);
        }
        setMaterialsLoaded(true);
      })
      .catch((err) => {
        if (!active) return;
        devWarn('Cloud materials fetch notice:', err);
        setCloudMaterials([]);
        setMaterialsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [isSignedIn, hasStudyLibrary, brand.slug]);

  // Fetch staff metadata (batches, students, read-logs)
  const refreshReadLogs = useCallback(async () => {
    if (!isStaff) return;
    try {
      const res = await fetch('/api/materials/read-logs', {
        cache: 'no-store',
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = await res.json();
      setReadLogs({
        countsByMaterialId:
          data?.countsByMaterialId && typeof data.countsByMaterialId === 'object'
            ? data.countsByMaterialId
            : {},
        readersByMaterialId:
          data?.readersByMaterialId && typeof data.readersByMaterialId === 'object'
            ? data.readersByMaterialId
            : {},
      });
    } catch (err) {
      devWarn('Read-logs fetch notice:', err);
    }
  }, [isStaff]);

  useEffect(() => {
    if (!isSignedIn || !isStaff || !hasStudyLibrary) return;
    let active = true;

    fetch('/api/batches', { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.batches)) return;
        setAcademyBatches(data.batches);
      })
      .catch((err) => devWarn('Batches fetch notice:', err));

    fetch('/api/students', { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.students)) return;
        setAcademyStudents(data.students);
      })
      .catch((err) => devWarn('Students fetch notice:', err));

    refreshReadLogs();

    return () => {
      active = false;
    };
  }, [isSignedIn, isStaff, hasStudyLibrary, refreshReadLogs]);

  // Track student read-log whenever PDF preview opens
  useEffect(() => {
    if (!viewingMaterial || !isStudent) return;
    fetch('/api/materials/read-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ materialId: viewingMaterial.id }),
    }).catch((err) => devWarn('Read-log record notice:', err));
  }, [viewingMaterial, isStudent]);

  // Reposition student watermark pill smoothly every 25 seconds
  const viewingWatermarkText = useMemo(() => {
    if (!viewingMaterial?.watermarkEnabled || !isStudent || !currentUser) return '';
    const identifier = currentUser.studentCode?.trim() || currentUser.email?.trim() || '';
    const name = currentUser.name?.trim() || '';
    return [name, identifier].filter(Boolean).join(' • ');
  }, [viewingMaterial?.watermarkEnabled, isStudent, currentUser]);

  useEffect(() => {
    if (!viewingWatermarkText) return;
    const timer = window.setInterval(() => {
      setWatermarkPosIdx((prev) => {
        const jump = 1 + Math.floor(Math.random() * (SAFE_WATERMARK_POSITIONS.length - 1));
        return (prev + jump) % SAFE_WATERMARK_POSITIONS.length;
      });
    }, 25_000);
    return () => window.clearInterval(timer);
  }, [viewingWatermarkText]);

  const watermarkStyle =
    SAFE_WATERMARK_POSITIONS[watermarkPosIdx % SAFE_WATERMARK_POSITIONS.length] ||
    SAFE_WATERMARK_POSITIONS[0];

  const batchNameOptions = useMemo(() => {
    const names = Array.from(
      new Set(
        academyBatches
          .map((b) => (typeof b.name === 'string' ? b.name.trim() : ''))
          .filter(Boolean)
      )
    );
    return ['All Batches', ...names];
  }, [academyBatches]);

  const selectableStudents = useMemo(
    () =>
      academyStudents.filter(
        (s) => typeof s.studentCode === 'string' && s.studentCode.trim().length > 0
      ),
    [academyStudents]
  );

  // Strict server-scoped materials: NEVER merge browser-wide Zustand items across centers
  const combinedMaterials = useMemo<(StudyMaterial & { isCustom?: boolean })[]>(() => {
    if (!hasStudyLibrary) return [];
    const activeCloud = isSignedIn ? cloudMaterials : [];
    const normalizedCloud = activeCloud.map((m) => ({
      ...m,
      targetBatch: m.targetBatch || 'All Batches',
      watermarkEnabled: Boolean(m.watermarkEnabled),
      isCustom: true,
    }));

    if (!canViewSharedEnglishPdfs) {
      return normalizedCloud;
    }

    const cloudIds = new Set(normalizedCloud.map((m) => m.id));
    return [
      ...normalizedCloud,
      ...STUDY_MATERIALS.filter((m) => !cloudIds.has(m.id)),
    ];
  }, [hasStudyLibrary, isSignedIn, cloudMaterials, canViewSharedEnglishPdfs]);

  const activeCategoryFilter = filterCategories.includes(selectedCategory)
    ? selectedCategory
    : 'All';
  const activeLevelFilter = filterLevels.includes(selectedLevel) ? selectedLevel : 'All';

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedMaterials.filter((mat) => {
      const matchesCat = activeCategoryFilter === 'All' || mat.category === activeCategoryFilter;
      const matchesLvl = activeLevelFilter === 'All' || mat.level === activeLevelFilter;
      const matchesSearch =
        !q ||
        mat.title.toLowerCase().includes(q) ||
        (mat.description || '').toLowerCase().includes(q) ||
        (mat.category || '').toLowerCase().includes(q) ||
        (mat.targetBatch || '').toLowerCase().includes(q);
      return matchesCat && matchesLvl && matchesSearch;
    });
  }, [combinedMaterials, activeCategoryFilter, activeLevelFilter, searchQuery]);

  const openUploadModal = () => {
    if (!isStaff || !canUploadPdfs) return;
    setModalFile(null);
    setModalTitle('');
    setModalLevel(defaultLevel);
    setModalCategory(defaultCategory);
    setModalDescription('');
    setModalTargetBatch('All Batches');
    setModalWatermark(false);
    setModalAlsoAssignHw(false);
    setModalHwTargetType('batch');
    setModalHwBatch('All Batches');
    setModalHwStudentCode(selectableStudents[0]?.studentCode || '');
    setModalHwDueDate(getDefaultDueDateInput(3));
    setModalHwInstructions('');
    setModalError('');
    setModalSuccess(null);
    setIsUploadModalOpen(true);
  };

  const openReplaceModal = (mat: StudyMaterial) => {
    if (!isStaff || !canUploadPdfs) return;
    setReplacingMaterial(mat);
    setReplaceTitle(mat.title);
    setReplaceLevel(mat.level || defaultLevel);
    setReplaceCategory(mat.category || defaultCategory);
    setReplaceDescription(mat.description || '');
    setReplaceTargetBatch(mat.targetBatch || 'All Batches');
    setReplaceWatermark(Boolean(mat.watermarkEnabled));
    setReplaceFile(null);
    setReplaceError('');
  };

  const openAssignHomeworkModal = (mat: StudyMaterial) => {
    setAssigningMaterial(mat);
    setHwTitle(getDisplayTitle(mat.title));
    setHwTargetType('batch');
    setHwBatch(mat.targetBatch && mat.targetBatch !== 'All Batches' ? mat.targetBatch : 'All Batches');
    setHwStudentCode(selectableStudents[0]?.studentCode || '');
    setHwDueDate(getDefaultDueDateInput(3));
    setHwInstructions(mat.description || '');
    setHwError('');
    setHwSuccess(false);
  };

  const submitHomeworkForMaterial = async (params: {
    material: StudyMaterial;
    title: string;
    targetType: 'batch' | 'student';
    batch: string;
    studentCode: string;
    dueDate: string;
    instructions: string;
  }) => {
    const cleanTitle = params.title.trim();
    if (cleanTitle.length < 3) {
      throw new Error('Homework title must be at least 3 characters.');
    }

    const attachmentUrl = getPdfUrl(params.material.filePath, params.material.fileName, false);
    if (!attachmentUrl) {
      throw new Error('Could not resolve a safe PDF URL for this homework attachment.');
    }

    let resolvedBatch = params.batch || 'All Batches';
    let resolvedStudentCode = 'ALL';
    let resolvedStudentName: string | undefined;

    if (params.targetType === 'student') {
      const targetStudent = selectableStudents.find(
        (s) => s.studentCode?.toUpperCase() === params.studentCode.trim().toUpperCase()
      );
      if (!targetStudent || !targetStudent.studentCode) {
        throw new Error('Please choose a valid student.');
      }
      resolvedStudentCode = targetStudent.studentCode.toUpperCase();
      resolvedStudentName = targetStudent.name;
      resolvedBatch = targetStudent.batch || 'All Batches';
    }

    const res = await fetch('/api/homework', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        title: cleanTitle,
        description: params.instructions.trim() || undefined,
        batch: resolvedBatch,
        studentCode: resolvedStudentCode,
        studentName: resolvedStudentName,
        dueDate: formatDueDateDisplay(params.dueDate),
        attachmentUrl,
        attachmentTitle: getDisplayTitle(params.material.title),
        attachmentFileName: params.material.fileName,
        materialId: params.material.id,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Failed to assign PDF as homework.');
    }
    return data;
  };

  const handleDeleteMaterial = async (id: string, title: string) => {
    if (!isStaff || !canUploadPdfs) return;
    if (!window.confirm(`Are you sure you want to remove "${getDisplayTitle(title)}" from the materials library?`)) {
      return;
    }
    setDeletingId(id);
    try {
      await fetch(`/api/materials?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
    } catch (err: unknown) {
      devWarn('Delete material API notice:', err);
    } finally {
      setCloudMaterials((prev) => prev.filter((m) => m.id !== id));
      if (viewingMaterial?.id === id) {
        setViewingMaterial(null);
      }
      if (readersModalMaterial?.id === id) {
        setReadersModalMaterial(null);
      }
      setDeletingId(null);
    }
  };

  const handleModalReplace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacingMaterial) return;

    setReplaceUploading(true);
    setReplaceError('');

    try {
      let publicUrl = replacingMaterial.filePath;
      let cleanName = replacingMaterial.fileName;
      const resolvedBatch = replaceTargetBatch.trim() || 'All Batches';

      if (replaceFile) {
        const formData = new FormData();
        formData.append('file', replaceFile);
        formData.append('title', replaceTitle.trim() || replacingMaterial.title);
        formData.append('level', replaceLevel);
        formData.append('category', replaceCategory);
        formData.append('description', replaceDescription.trim());
        formData.append('targetBatch', resolvedBatch);
        formData.append('watermarkEnabled', replaceWatermark ? 'true' : 'false');

        const uploadRes = await fetch('/api/materials', {
          method: 'POST',
          credentials: 'include',
          body: formData,
        });

        const uploadData = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok || !uploadData.material) {
          throw new Error(uploadData.error || 'Failed to upload replacement PDF');
        }

        publicUrl = uploadData.material.filePath;
        cleanName = uploadData.material.fileName;

        if (uploadData.material.id && uploadData.material.id !== replacingMaterial.id) {
          await fetch(`/api/materials?id=${encodeURIComponent(uploadData.material.id)}`, {
            method: 'DELETE',
            credentials: 'include',
          }).catch(() => {});
        }
      }

      const updatedPayload = {
        id: replacingMaterial.id,
        title: replaceTitle.trim() || replacingMaterial.title,
        fileName: cleanName,
        fileUrl: publicUrl,
        level: replaceLevel,
        category: replaceCategory,
        description: replaceDescription.trim(),
        targetBatch: resolvedBatch,
        watermarkEnabled: replaceWatermark,
      };

      const res = await fetch('/api/materials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(updatedPayload),
      });

      const putData = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(putData.error || 'Failed to replace PDF material');
      }

      const updatedMaterial: StudyMaterial = {
        id: replacingMaterial.id,
        title: replaceTitle.trim() || replacingMaterial.title,
        fileName: cleanName,
        filePath: publicUrl,
        level: replaceLevel,
        category: replaceCategory,
        description: replaceDescription.trim(),
        targetBatch: resolvedBatch,
        watermarkEnabled: replaceWatermark,
      };

      setCloudMaterials((prev) => {
        const exists = prev.some((m) => m.id === replacingMaterial.id);
        if (exists) {
          return prev.map((m) => (m.id === replacingMaterial.id ? updatedMaterial : m));
        }
        return [updatedMaterial, ...prev];
      });

      if (viewingMaterial?.id === replacingMaterial.id) {
        setViewingMaterial(updatedMaterial);
      }

      setReplacingMaterial(null);
    } catch (err: unknown) {
      setReplaceError(err instanceof Error ? err.message : 'Failed to replace PDF material');
    } finally {
      setReplaceUploading(false);
    }
  };

  const handleModalUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalFile) {
      setModalError('Please choose a PDF file.');
      return;
    }
    setModalUploading(true);
    setModalError('');
    setModalSuccess(null);

    try {
      const timestamp = Date.now();
      const cleanName = modalFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const cleanTitle = modalTitle.trim() || modalFile.name.replace(/\.[^/.]+$/, '');
      const resolvedBatch = modalTargetBatch.trim() || 'All Batches';

      const formData = new FormData();
      formData.append('file', modalFile);
      formData.append('title', cleanTitle);
      formData.append('level', modalLevel);
      formData.append('category', modalCategory);
      formData.append('description', modalDescription.trim());
      formData.append('targetBatch', resolvedBatch);
      formData.append('watermarkEnabled', modalWatermark ? 'true' : 'false');

      const res = await fetch('/api/materials', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      let data: { material?: StudyMaterial; error?: string } = {};
      const resText = await res.text();
      try {
        data = JSON.parse(resText);
      } catch {
        if (!res.ok) {
          throw new Error(
            resText.includes('Request Entity Too Large')
              ? 'File size exceeds server upload limits. Please try a smaller compressed PDF.'
              : resText || 'Failed to save PDF material'
          );
        }
      }

      if (!res.ok) {
        throw new Error(data.error || 'Failed to save PDF material');
      }

      const createdMaterial: StudyMaterial = data.material
        ? {
            ...data.material,
            targetBatch: data.material.targetBatch || resolvedBatch,
            watermarkEnabled:
              typeof data.material.watermarkEnabled === 'boolean'
                ? data.material.watermarkEnabled
                : modalWatermark,
          }
        : {
            id: `mat-upload-${timestamp}`,
            title: cleanTitle,
            fileName: cleanName,
            filePath: '',
            level: modalLevel,
            category: modalCategory,
            description: modalDescription.trim(),
            targetBatch: resolvedBatch,
            watermarkEnabled: modalWatermark,
          };

      setCloudMaterials((prev) => [
        createdMaterial,
        ...prev.filter((m) => m.id !== createdMaterial.id),
      ]);

      if (modalAlsoAssignHw) {
        try {
          await submitHomeworkForMaterial({
            material: createdMaterial,
            title: getDisplayTitle(createdMaterial.title),
            targetType: modalHwTargetType,
            batch: modalHwBatch || resolvedBatch,
            studentCode: modalHwStudentCode,
            dueDate: modalHwDueDate,
            instructions: modalHwInstructions || modalDescription,
          });
          setModalSuccess('PDF uploaded and assigned as homework!');
        } catch (hwErr: unknown) {
          const msg =
            hwErr instanceof Error ? hwErr.message : 'Could not assign homework automatically.';
          setModalError(`PDF uploaded to library, but homework assignment failed: ${msg}`);
          setModalUploading(false);
          return;
        }
      } else {
        setModalSuccess('PDF uploaded and published to library!');
      }

      setTimeout(() => {
        setIsUploadModalOpen(false);
        setModalSuccess(null);
        setModalFile(null);
        setModalTitle('');
        setModalDescription('');
        setModalTargetBatch('All Batches');
        setModalWatermark(false);
        setModalAlsoAssignHw(false);
        setModalHwInstructions('');
      }, 1200);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Upload error');
    } finally {
      setModalUploading(false);
    }
  };

  const handleAssignHomeworkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningMaterial) return;
    setHwSubmitting(true);
    setHwError('');
    setHwSuccess(false);

    try {
      await submitHomeworkForMaterial({
        material: assigningMaterial,
        title: hwTitle,
        targetType: hwTargetType,
        batch: hwBatch,
        studentCode: hwStudentCode,
        dueDate: hwDueDate,
        instructions: hwInstructions,
      });
      setHwSuccess(true);
      setTimeout(() => {
        setAssigningMaterial(null);
        setHwSuccess(false);
      }, 1100);
    } catch (err: unknown) {
      setHwError(err instanceof Error ? err.message : 'Failed to assign homework.');
    } finally {
      setHwSubmitting(false);
    }
  };

  // Build level/category select lists for Replace modal so legacy values stay selectable
  const replaceLevelOptions = useMemo(() => {
    const exists = levelOptions.some((opt) => opt.value === replaceLevel);
    if (!replaceLevel || exists) return levelOptions;
    return [{ value: replaceLevel, label: replaceLevel }, ...levelOptions];
  }, [levelOptions, replaceLevel]);

  const replaceCategoryOptions = useMemo(() => {
    if (!replaceCategory || categoryOptions.includes(replaceCategory)) return categoryOptions;
    return [replaceCategory, ...categoryOptions];
  }, [categoryOptions, replaceCategory]);

  const replaceBatchOptions = useMemo(() => {
    if (!replaceTargetBatch || batchNameOptions.includes(replaceTargetBatch)) return batchNameOptions;
    return [...batchNameOptions, replaceTargetBatch];
  }, [batchNameOptions, replaceTargetBatch]);

  const activeReadersList = readersModalMaterial
    ? readLogs.readersByMaterialId[readersModalMaterial.id] || []
    : [];

  const headerCountBadge = canViewSharedEnglishPdfs
    ? `${combinedMaterials.length}+ PDF Resources`
    : `${combinedMaterials.length} PDF${combinedMaterials.length === 1 ? '' : 's'}`;

  const headerSubtitle = isGeneralAcademy
    ? 'Curated chapter notes, worksheets, question papers, and revision PDFs for your students.'
    : canViewSharedEnglishPdfs
    ? 'Curated worksheets, debate prompts, speaking cards, and phonetics drills for offline revision.'
    : `Study PDFs and worksheets uploaded exclusively by ${brand.name} faculty.`;

  if (!hasStudyLibrary) {
    return (
      <div className="space-y-6 animate-fade-in pb-16">
        <div
          className="rounded-3xl border p-8 sm:p-12 text-center shadow-xs flex flex-col items-center justify-center gap-4"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center border"
            style={{
              backgroundColor: 'var(--fernly-accent-soft)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-accent-text)',
            }}
          >
            <BookOpen className="w-7 h-7" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h1 className="text-lg sm:text-xl font-extrabold" style={{ color: 'var(--fernly-text)' }}>
              Study Library is currently disabled for your center
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--fernly-text-muted)' }}>
              Please contact your administrator if you need access to shared study materials or PDF uploads for {brand.name}.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* 1. Header Banner */}
      <div
        className="rounded-3xl p-6 sm:p-8 border shadow-xs"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold fy-text-accent tracking-tight">
                {brand.name} Study Materials &amp; E-Books
              </h1>
              <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full fy-badge-accent border text-[10px] font-bold uppercase whitespace-nowrap">
                {headerCountBadge}
              </span>
            </div>
            <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--fernly-text-muted)' }}>
              {headerSubtitle}
            </p>
          </div>

          {/* Search bar & Upload Action */}
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:w-72 min-w-0">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--fernly-text-muted)' }}
              />
              <input
                type="text"
                placeholder="Search PDF worksheets..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-xl border text-xs font-medium focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              />
            </div>

            {isStaff && canUploadPdfs && (
              <button
                type="button"
                onClick={openUploadModal}
                className="px-3.5 py-2 fy-btn-accent rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload PDF</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Pills */}
        <div
          className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t"
          style={{ borderColor: 'var(--fernly-border)' }}
        >
          <span
            className="text-xs font-bold mr-1 flex items-center gap-1"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            <Filter className="w-3.5 h-3.5" /> Level:
          </span>
          {filterLevels.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                activeLevelFilter === lvl ? 'fy-btn-accent shadow-xs' : 'hover:opacity-80'
              }`}
              style={
                activeLevelFilter === lvl
                  ? undefined
                  : {
                      backgroundColor: 'var(--fernly-canvas)',
                      color: 'var(--fernly-text-muted)',
                      border: '1px solid var(--fernly-border)',
                    }
              }
            >
              {lvl}
            </button>
          ))}

          <span
            className="text-xs font-bold ml-2 sm:ml-4 mr-1"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            Category:
          </span>
          {filterCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                activeCategoryFilter === cat ? 'fy-btn-accent shadow-xs' : 'hover:opacity-80'
              }`}
              style={
                activeCategoryFilter === cat
                  ? undefined
                  : {
                      backgroundColor: 'var(--fernly-canvas)',
                      color: 'var(--fernly-text-muted)',
                      border: '1px solid var(--fernly-border)',
                    }
              }
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Empty State OR Grid of PDF Material Cards */}
      {combinedMaterials.length === 0 ? (
        <div
          className="rounded-3xl border p-8 sm:p-12 text-center shadow-xs flex flex-col items-center justify-center gap-4"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center border"
            style={{
              backgroundColor: 'var(--fernly-accent-soft)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-accent-text)',
            }}
          >
            <BookOpen className="w-7 h-7" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h2 className="text-base sm:text-lg font-extrabold" style={{ color: 'var(--fernly-text)' }}>
              {isSignedIn && !materialsLoaded
                ? 'Loading study materials...'
                : isStaff
                ? 'No PDFs uploaded yet'
                : 'No study materials published yet'}
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--fernly-text-muted)' }}>
              {isStaff && canUploadPdfs
                ? `Upload worksheets, notes, or question papers for ${brand.name}. You can target specific batches, watermark files with student IDs, and assign them as homework.`
                : `Your faculty at ${brand.name} has not published any PDF worksheets yet. Check back soon!`}
            </p>
          </div>
          {isStaff && canUploadPdfs && (
            <button
              type="button"
              onClick={openUploadModal}
              className="mt-1 px-5 py-2.5 fy-btn-accent rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>+ Upload Your First PDF</span>
            </button>
          )}
        </div>
      ) : filteredMaterials.length === 0 ? (
        <div
          className="rounded-3xl border p-8 sm:p-10 text-center shadow-xs space-y-3"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
            No matching PDF materials found
          </p>
          <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
            Try adjusting your search query, level, or category filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('All');
              setSelectedLevel('All');
            }}
            className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredMaterials.map((mat) => {
            const openedCount = readLogs.countsByMaterialId[mat.id] ?? 0;
            const hasBatchScope = Boolean(mat.targetBatch && mat.targetBatch !== 'All Batches');

            return (
              <div
                key={mat.id}
                className="rounded-2xl p-5 border shadow-xs hover:shadow-md transition-all flex flex-col justify-between min-w-0"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border truncate max-w-[190px]"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }}
                      >
                        {mat.category}
                      </span>
                      {mat.isCustom && (
                        <span
                          className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: 'var(--fernly-accent-soft)',
                            color: 'var(--fernly-accent-text)',
                          }}
                        >
                          Uploaded
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-bold fy-badge-accent px-2 py-0.5 rounded-full shrink-0">
                      {mat.level}
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/20">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3
                        className="font-bold text-sm break-words line-clamp-2"
                        style={{ color: 'var(--fernly-text)' }}
                      >
                        {getDisplayTitle(mat.title)}
                      </h3>
                      <p
                        className="text-xs mt-1 break-words line-clamp-2 leading-relaxed"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {mat.description || 'Study worksheet PDF'}
                      </p>
                    </div>
                  </div>

                  {/* Metadata Badges: Target Batch, Watermark, Read-logs */}
                  {(hasBatchScope || mat.watermarkEnabled || isStaff) && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-3.5">
                      {hasBatchScope && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text)',
                          }}
                        >
                          <Users className="w-3 h-3" style={{ color: 'var(--fernly-accent-text)' }} />
                          <span>{mat.targetBatch}</span>
                        </span>
                      )}

                      {mat.watermarkEnabled && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold"
                          style={{
                            backgroundColor: 'rgba(16, 185, 129, 0.1)',
                            borderColor: 'rgba(16, 185, 129, 0.25)',
                            color: 'var(--fernly-accent-text)',
                          }}
                          title="Protected with dynamic student-ID watermark"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>Watermarked</span>
                        </span>
                      )}

                      {isStaff && (
                        <button
                          type="button"
                          onClick={() => setReadersModalMaterial(mat)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold transition-opacity hover:opacity-80 cursor-pointer"
                          style={
                            openedCount > 0
                              ? {
                                  backgroundColor: 'var(--fernly-accent-soft)',
                                  borderColor: 'var(--fernly-border)',
                                  color: 'var(--fernly-accent-text)',
                                }
                              : {
                                  backgroundColor: 'var(--fernly-canvas)',
                                  borderColor: 'var(--fernly-border)',
                                  color: 'var(--fernly-text-muted)',
                                }
                          }
                          title="View students who opened this PDF"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Opened by {openedCount}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div
                  className="mt-5 pt-3 border-t space-y-2"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setViewingMaterial(mat)}
                      className="flex-1 py-2 px-3 fy-btn-soft font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview PDF</span>
                    </button>

                    {isSignedIn ? (
                      <a
                        href={getPdfUrl(mat.filePath, mat.fileName, true)}
                        download={mat.fileName}
                        className="py-2 px-3 border font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-opacity hover:opacity-80"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                        title="Download PDF"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setViewingMaterial(mat)}
                        className="py-2 px-3 border font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-opacity hover:opacity-80 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                        title="Sign in to download PDF"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Staff Management: Replace & Delete */}
                    {isStaff && canUploadPdfs && (
                      <>
                        <button
                          type="button"
                          onClick={() => openReplaceModal(mat)}
                          className="py-2 px-2.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          title="Replace with another PDF or update details"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteMaterial(mat.id, mat.title)}
                          disabled={deletingId === mat.id}
                          className="py-2 px-2.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                          title="Delete this PDF material"
                        >
                          {deletingId === mat.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </>
                    )}
                  </div>

                  {isStaff && (
                    <button
                      type="button"
                      onClick={() => openAssignHomeworkModal(mat)}
                      className="w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-opacity hover:opacity-85 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-accent-text)',
                      }}
                    >
                      <ClipboardPlus className="w-3.5 h-3.5" />
                      <span>Assign as Homework</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. In-Browser PDF Preview Modal */}
      {typeof document !== 'undefined' &&
        viewingMaterial &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setViewingMaterial(null);
            }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6 animate-fade-in"
            role="dialog"
            aria-modal="true"
            aria-label={getDisplayTitle(viewingMaterial.title)}
          >
            <div
              className="rounded-2xl shadow-2xl border w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div
                className="px-4 py-3 border-b flex items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    <FileText className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <span className="font-bold text-sm truncate block">
                      {getDisplayTitle(viewingMaterial.title)}
                    </span>
                    {(viewingMaterial.watermarkEnabled ||
                      (viewingMaterial.targetBatch && viewingMaterial.targetBatch !== 'All Batches')) && (
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {viewingMaterial.targetBatch && viewingMaterial.targetBatch !== 'All Batches' && (
                          <span className="text-[10px] font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                            {viewingMaterial.targetBatch}
                          </span>
                        )}
                        {viewingMaterial.watermarkEnabled && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold"
                            style={{ color: 'var(--fernly-accent-text)' }}
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>Watermarked</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  {isSignedIn && (
                    <>
                      <a
                        href={getPdfUrl(viewingMaterial.filePath, viewingMaterial.fileName, false)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-opacity hover:opacity-80 whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                        title="Open in Full Browser Tab"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Open in Tab</span>
                      </a>

                      <a
                        href={getPdfUrl(viewingMaterial.filePath, viewingMaterial.fileName, true)}
                        download={viewingMaterial.fileName}
                        className="px-2.5 sm:px-3 py-1.5 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm transition-opacity hover:opacity-95 whitespace-nowrap"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                        title="Download PDF"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Download</span>
                      </a>
                    </>
                  )}

                  {isStaff && (
                    <>
                      <button
                        type="button"
                        onClick={() => openAssignHomeworkModal(viewingMaterial)}
                        className="px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-opacity hover:opacity-85 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-accent-text)',
                        }}
                        title="Assign this PDF as Homework"
                      >
                        <ClipboardPlus className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Assign as Homework</span>
                      </button>

                      {canUploadPdfs && (
                        <>
                          <button
                            type="button"
                            onClick={() => openReplaceModal(viewingMaterial)}
                            className="px-2.5 sm:px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            title="Replace this PDF"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span className="hidden lg:inline">Replace</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteMaterial(viewingMaterial.id, viewingMaterial.title)}
                            disabled={deletingId === viewingMaterial.id}
                            className="px-2.5 sm:px-3 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                            title="Delete this PDF"
                          >
                            {deletingId === viewingMaterial.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden lg:inline">Delete</span>
                          </button>
                        </>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setViewingMaterial(null)}
                    aria-label="Close PDF preview"
                    className="p-1.5 rounded-lg border transition-opacity hover:opacity-80 cursor-pointer ml-1"
                    style={{
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text-muted)',
                    }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 w-full bg-slate-900 relative flex flex-col min-h-0 overflow-hidden">
                {!isSignedIn ? (
                  <div className="flex-1 flex items-center justify-center p-6 sm:p-10 bg-gradient-to-br from-slate-900 via-[#0f1f18] to-slate-900">
                    <div
                      className="max-w-md w-full rounded-3xl p-6 sm:p-8 text-center shadow-2xl border space-y-5"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      <div
                        className="w-14 h-14 rounded-2xl border flex items-center justify-center mx-auto"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-accent-text)',
                        }}
                      >
                        <Lock className="w-7 h-7" />
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-lg sm:text-xl font-extrabold">
                          Sign in to preview &amp; download this PDF
                        </h3>
                        <div
                          className="inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text-muted)',
                          }}
                        >
                          <span className="max-w-[200px] truncate">
                            {getDisplayTitle(viewingMaterial.title)}
                          </span>
                          <span>&bull;</span>
                          <span>{viewingMaterial.level}</span>
                          <span>&bull;</span>
                          <span>{viewingMaterial.category}</span>
                        </div>
                        <p
                          className="text-xs sm:text-sm leading-relaxed pt-1"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          Study Library PDFs and worksheets are exclusively available to signed-in{' '}
                          {brand.name} students, teachers, and parents.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
                        <Link
                          href="/auth/student/login"
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl fy-btn-accent text-xs sm:text-sm font-bold shadow-sm transition-opacity hover:opacity-95"
                        >
                          <LogIn className="w-4 h-4" />
                          <span>Student Login</span>
                        </Link>
                        <Link
                          href="/auth"
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-opacity hover:opacity-80"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text)',
                          }}
                        >
                          <span>All Portals (Teacher / Parent / Admin)</span>
                        </Link>
                      </div>

                      <button
                        type="button"
                        onClick={() => setViewingMaterial(null)}
                        className="text-xs font-semibold hover:opacity-80 transition-opacity cursor-pointer"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        Maybe Later
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <iframe
                      src={(() => {
                        const base = getPdfUrl(
                          viewingMaterial.filePath,
                          viewingMaterial.fileName,
                          false
                        );
                        return base.includes('#') ? base : `${base}#view=FitH&navpanes=0`;
                      })()}
                      title={getDisplayTitle(viewingMaterial.title)}
                      referrerPolicy="no-referrer"
                      className="w-full h-full border-0 flex-1 bg-white"
                    />

                    {/* Dynamic Student-ID Watermark Pill */}
                    {viewingWatermarkText && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute z-10 max-w-[85%] select-none truncate rounded-md px-3 py-1 font-medium tracking-wide text-white/50 transition-all duration-1000 ease-out"
                        style={{
                          ...watermarkStyle,
                          backgroundColor: 'rgba(12, 17, 14, 0.34)',
                          backdropFilter: 'blur(2px)',
                          fontSize: '11px',
                          textShadow: '0 1px 2px rgba(0, 0, 0, 0.55)',
                        }}
                      >
                        {viewingWatermarkText}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 4. Upload PDF Modal (Faculty / Admin only) */}
      {typeof document !== 'undefined' &&
        isStaff &&
        canUploadPdfs &&
        isUploadModalOpen &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsUploadModalOpen(false);
            }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
            role="dialog"
            aria-modal="true"
            aria-label="Upload PDF Material"
          >
            <div
              className="rounded-3xl shadow-2xl border w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <div
                className="flex items-center justify-between border-b pb-3"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-8 h-8 rounded-xl flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    <Upload className="w-4 h-4" />
                  </span>
                  <h3 className="font-extrabold text-base">Upload PDF Material</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  aria-label="Close upload modal"
                  className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleModalUpload} className="space-y-4">
                <div
                  className="border-2 border-dashed rounded-2xl p-5 text-center"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft)',
                    borderColor: 'var(--fernly-accent)',
                  }}
                >
                  <Upload
                    className="w-7 h-7 mx-auto mb-1.5"
                    style={{ color: 'var(--fernly-accent-text)' }}
                  />
                  <p className="text-xs font-bold truncate">
                    {modalFile ? modalFile.name : 'Choose a .pdf worksheet from your computer'}
                  </p>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    required
                    className="mt-3 text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:text-white file:bg-emerald-700 hover:file:bg-emerald-800 cursor-pointer max-w-full"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        const f = e.target.files[0];
                        setModalFile(f);
                        if (!modalTitle) setModalTitle(f.name.replace(/\.[^/.]+$/, ''));
                      }
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Document Title</label>
                  <input
                    type="text"
                    placeholder={
                      isGeneralAcademy
                        ? 'e.g. Quadratic Equations Practice Sheet'
                        : 'e.g. A1 Past Tense Dialogue Cards'
                    }
                    required
                    value={modalTitle}
                    onChange={(e) => setModalTitle(e.target.value)}
                    className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none focus:ring-2"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">{levelFieldLabel}</label>
                    <select
                      value={modalLevel}
                      onChange={(e) => setModalLevel(e.target.value)}
                      className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      {levelOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">Category</label>
                    <select
                      value={modalCategory}
                      onChange={(e) => setModalCategory(e.target.value)}
                      className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      {categoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Target Batch</label>
                  <select
                    value={modalTargetBatch}
                    onChange={(e) => {
                      setModalTargetBatch(e.target.value);
                      setModalHwBatch(e.target.value);
                    }}
                    className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    {batchNameOptions.map((batchName) => (
                      <option key={batchName} value={batchName}>
                        {batchName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Brief Description</label>
                  <input
                    type="text"
                    placeholder="Summary of topics or exercises covered..."
                    value={modalDescription}
                    onChange={(e) => setModalDescription(e.target.value)}
                    className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>

                {/* Watermark Protection Toggle */}
                <label
                  className="flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={modalWatermark}
                    onChange={(e) => setModalWatermark(e.target.checked)}
                    className="mt-0.5 accent-emerald-600 cursor-pointer"
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
                      <span>Protect with Student-ID Watermark</span>
                    </span>
                    <span className="text-[11px] block mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                      Shows a subtle floating student name &amp; ID pill inside the viewer.
                    </span>
                  </div>
                </label>

                {/* Optional: Also Assign as Homework */}
                <div
                  className="rounded-xl border p-3 space-y-3"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={modalAlsoAssignHw}
                      onChange={(e) => setModalAlsoAssignHw(e.target.checked)}
                      className="mt-0.5 accent-emerald-600 cursor-pointer"
                    />
                    <div className="min-w-0">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <ClipboardPlus
                          className="w-3.5 h-3.5"
                          style={{ color: 'var(--fernly-accent-text)' }}
                        />
                        <span>Also assign this PDF as homework</span>
                      </span>
                      <span
                        className="text-[11px] block mt-0.5"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        Automatically posts a homework item with this PDF attached right after upload.
                      </span>
                    </div>
                  </label>

                  {modalAlsoAssignHw && (
                    <div
                      className="pt-3 border-t space-y-3"
                      style={{ borderColor: 'var(--fernly-border)' }}
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setModalHwTargetType('batch')}
                          className={`py-1.5 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                            modalHwTargetType === 'batch' ? 'fy-btn-accent' : ''
                          }`}
                          style={
                            modalHwTargetType === 'batch'
                              ? undefined
                              : {
                                  backgroundColor: 'var(--fernly-surface)',
                                  borderColor: 'var(--fernly-border)',
                                  color: 'var(--fernly-text-muted)',
                                }
                          }
                        >
                          Entire Batch
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalHwTargetType('student')}
                          className={`py-1.5 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                            modalHwTargetType === 'student' ? 'fy-btn-accent' : ''
                          }`}
                          style={
                            modalHwTargetType === 'student'
                              ? undefined
                              : {
                                  backgroundColor: 'var(--fernly-surface)',
                                  borderColor: 'var(--fernly-border)',
                                  color: 'var(--fernly-text-muted)',
                                }
                          }
                        >
                          Specific Student
                        </button>
                      </div>

                      {modalHwTargetType === 'batch' ? (
                        <div>
                          <label className="block text-[11px] font-bold mb-1">Homework Batch</label>
                          <select
                            value={modalHwBatch}
                            onChange={(e) => setModalHwBatch(e.target.value)}
                            className="w-full p-2 rounded-lg border text-xs font-medium focus:outline-none"
                            style={{
                              backgroundColor: 'var(--fernly-surface)',
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-text)',
                            }}
                          >
                            {batchNameOptions.map((batchName) => (
                              <option key={batchName} value={batchName}>
                                {batchName}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[11px] font-bold mb-1">Select Student</label>
                          <select
                            value={modalHwStudentCode}
                            onChange={(e) => setModalHwStudentCode(e.target.value)}
                            required={modalAlsoAssignHw && modalHwTargetType === 'student'}
                            className="w-full p-2 rounded-lg border text-xs font-medium focus:outline-none"
                            style={{
                              backgroundColor: 'var(--fernly-surface)',
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-text)',
                            }}
                          >
                            <option value="">Choose a student...</option>
                            {selectableStudents.map((s) => (
                              <option key={s.id} value={s.studentCode || ''}>
                                {s.name} ({s.studentCode}) — {s.batch || 'General'}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] font-bold mb-1">Due Date</label>
                        <input
                          type="date"
                          value={modalHwDueDate}
                          onChange={(e) => setModalHwDueDate(e.target.value)}
                          className="w-full p-2 rounded-lg border text-xs font-medium focus:outline-none"
                          style={{
                            backgroundColor: 'var(--fernly-surface)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text)',
                          }}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold mb-1">Instructions</label>
                        <textarea
                          rows={2}
                          value={modalHwInstructions}
                          onChange={(e) => setModalHwInstructions(e.target.value)}
                          placeholder="e.g. Complete exercises 1 to 5 before next class..."
                          className="w-full p-2 rounded-lg border text-xs font-medium focus:outline-none"
                          style={{
                            backgroundColor: 'var(--fernly-surface)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text)',
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {modalError && (
                  <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-xl">
                    {modalError}
                  </div>
                )}

                {modalSuccess && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold rounded-xl flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    <span>{modalSuccess}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsUploadModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold rounded-xl border hover:opacity-80 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text-muted)',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={modalUploading || !modalFile}
                    className="px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer fy-btn-accent"
                  >
                    {modalUploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        <span>{modalAlsoAssignHw ? 'Publish & Assign' : 'Publish PDF'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* 5. Replace PDF Material Modal */}
      {typeof document !== 'undefined' &&
        isStaff &&
        canUploadPdfs &&
        replacingMaterial &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setReplacingMaterial(null);
            }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
            role="dialog"
            aria-modal="true"
            aria-label="Replace PDF Study Material"
          >
            <div
              className="rounded-3xl shadow-2xl border w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                    <RefreshCw className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base">Replace PDF Study Material</h3>
                    <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                      Update metadata or upload a new PDF file to replace the current one.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReplacingMaterial(null)}
                  aria-label="Close replace modal"
                  className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleModalReplace} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Choose Replacement PDF (Optional)
                  </label>
                  <div
                    className="border-2 border-dashed rounded-2xl p-4 text-center transition-colors"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setReplaceFile(file);
                      }}
                      className="hidden"
                      id="replace-pdf-input"
                    />
                    <label htmlFor="replace-pdf-input" className="cursor-pointer block">
                      <Upload className="w-6 h-6 text-amber-500 mx-auto mb-1.5" />
                      <span className="text-xs font-bold block truncate">
                        {replaceFile ? replaceFile.name : 'Click to select new replacement .pdf'}
                      </span>
                      <span
                        className="text-[11px] block mt-0.5"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {replaceFile
                          ? `${(replaceFile.size / (1024 * 1024)).toFixed(2)} MB selected`
                          : 'Leave blank to keep existing file and only update details'}
                      </span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Document Title</label>
                  <input
                    type="text"
                    value={replaceTitle}
                    onChange={(e) => setReplaceTitle(e.target.value)}
                    placeholder="e.g. Chapter 4 Revision Worksheet"
                    className="w-full px-4 py-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">{levelFieldLabel}</label>
                    <select
                      value={replaceLevel}
                      onChange={(e) => setReplaceLevel(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border text-xs font-medium focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      {replaceLevelOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">Category</label>
                    <select
                      value={replaceCategory}
                      onChange={(e) => setReplaceCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border text-xs font-medium focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      {replaceCategoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Target Batch</label>
                  <select
                    value={replaceTargetBatch}
                    onChange={(e) => setReplaceTargetBatch(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-xs font-medium focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    {replaceBatchOptions.map((batchName) => (
                      <option key={batchName} value={batchName}>
                        {batchName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Brief Description</label>
                  <textarea
                    value={replaceDescription}
                    onChange={(e) => setReplaceDescription(e.target.value)}
                    placeholder="Summary of topics covered..."
                    rows={2}
                    className="w-full px-4 py-2 rounded-xl border text-xs font-medium focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>

                <label
                  className="flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={replaceWatermark}
                    onChange={(e) => setReplaceWatermark(e.target.checked)}
                    className="mt-0.5 accent-emerald-600 cursor-pointer"
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
                      <span>Protect with Student-ID Watermark</span>
                    </span>
                    <span
                      className="text-[11px] block mt-0.5"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      Shows a subtle floating student name &amp; ID pill inside the viewer.
                    </span>
                  </div>
                </label>

                {replaceError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs rounded-xl font-medium">
                    {replaceError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReplacingMaterial(null)}
                    className="px-4 py-2 text-xs font-semibold rounded-xl border hover:opacity-80 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text-muted)',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={replaceUploading}
                    className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md flex items-center gap-2 cursor-pointer ${
                      replaceUploading
                        ? 'bg-amber-400 cursor-not-allowed'
                        : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    {replaceUploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving Changes...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4" />
                        <span>Save &amp; Replace PDF</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* 6. Assign as Homework Modal (1-click from card or preview header) */}
      {typeof document !== 'undefined' &&
        isStaff &&
        assigningMaterial &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setAssigningMaterial(null);
            }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
            role="dialog"
            aria-modal="true"
            aria-label="Assign PDF as Homework"
          >
            <div
              className="rounded-3xl shadow-2xl border w-full max-w-md max-h-[90vh] overflow-y-auto p-6 sm:p-7 space-y-5"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <div
                className="flex items-center justify-between border-b pb-3"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    <ClipboardPlus className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-base">Assign as Homework</h3>
                    <p className="text-[11px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                      Pre-filled with selected PDF attachment
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAssigningMaterial(null)}
                  aria-label="Close assign homework modal"
                  className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div
                className="flex items-center gap-2.5 p-3 rounded-xl border"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <FileText className="w-4 h-4 text-rose-500 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold truncate">
                    {getDisplayTitle(assigningMaterial.title)}
                  </p>
                  <p className="text-[10px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                    {assigningMaterial.fileName}
                  </p>
                </div>
              </div>

              <form onSubmit={handleAssignHomeworkSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold mb-1">Homework Title</label>
                  <input
                    type="text"
                    required
                    value={hwTitle}
                    onChange={(e) => setHwTitle(e.target.value)}
                    placeholder="e.g. Complete Worksheet #3"
                    className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Assign To</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHwTargetType('batch')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                        hwTargetType === 'batch' ? 'fy-btn-accent' : ''
                      }`}
                      style={
                        hwTargetType === 'batch'
                          ? undefined
                          : {
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-text-muted)',
                            }
                      }
                    >
                      Entire Batch
                    </button>
                    <button
                      type="button"
                      onClick={() => setHwTargetType('student')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                        hwTargetType === 'student' ? 'fy-btn-accent' : ''
                      }`}
                      style={
                        hwTargetType === 'student'
                          ? undefined
                          : {
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-text-muted)',
                            }
                      }
                    >
                      Specific Student
                    </button>
                  </div>
                </div>

                {hwTargetType === 'batch' ? (
                  <div>
                    <label className="block text-xs font-bold mb-1">Target Batch</label>
                    <select
                      value={hwBatch}
                      onChange={(e) => setHwBatch(e.target.value)}
                      className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      {batchNameOptions.map((batchName) => (
                        <option key={batchName} value={batchName}>
                          {batchName}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold mb-1">Select Student</label>
                    <select
                      value={hwStudentCode}
                      onChange={(e) => setHwStudentCode(e.target.value)}
                      required
                      className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      <option value="">Choose a student...</option>
                      {selectableStudents.map((s) => (
                        <option key={s.id} value={s.studentCode || ''}>
                          {s.name} ({s.studentCode}) — {s.batch || 'General'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="flex items-center gap-1 text-xs font-bold mb-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Due Date</span>
                  </label>
                  <input
                    type="date"
                    value={hwDueDate}
                    onChange={(e) => setHwDueDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Instructions</label>
                  <textarea
                    rows={3}
                    value={hwInstructions}
                    onChange={(e) => setHwInstructions(e.target.value)}
                    placeholder="Instructions for students completing this PDF..."
                    className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </div>

                {hwError && (
                  <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-xl">
                    {hwError}
                  </div>
                )}

                {hwSuccess && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold rounded-xl flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    <span>Homework assigned with PDF attached!</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAssigningMaterial(null)}
                    className="px-4 py-2 text-xs font-semibold rounded-xl border hover:opacity-80 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text-muted)',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={hwSubmitting}
                    className="px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md flex items-center gap-2 disabled:opacity-50 cursor-pointer fy-btn-accent"
                  >
                    {hwSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Assigning...</span>
                      </>
                    ) : (
                      <>
                        <ClipboardPlus className="w-4 h-4" />
                        <span>Assign Homework</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* 7. Opened By (Read-Logs) Modal */}
      {typeof document !== 'undefined' &&
        isStaff &&
        readersModalMaterial &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setReadersModalMaterial(null);
            }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
            role="dialog"
            aria-modal="true"
            aria-label="Students who opened PDF"
          >
            <div
              className="rounded-3xl shadow-2xl border w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden"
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
                  <h3 className="font-extrabold text-base flex items-center gap-2">
                    <Eye className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
                    <span>Opened By ({activeReadersList.length})</span>
                  </h3>
                  <p className="text-xs truncate mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                    {getDisplayTitle(readersModalMaterial.title)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => refreshReadLogs()}
                    className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text-muted)',
                    }}
                    title="Refresh read logs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadersModalMaterial(null)}
                    aria-label="Close opened by modal"
                    className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-5 overflow-y-auto flex-1">
                {activeReadersList.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <Eye
                      className="w-8 h-8 mx-auto opacity-40"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    />
                    <p className="text-sm font-bold">No student opens recorded yet</p>
                    <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                      Read activity will appear here as soon as students preview this PDF.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activeReadersList.map((reader) => (
                      <div
                        key={reader.studentId}
                        className="rounded-xl border p-3.5 flex items-center justify-between gap-3"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold truncate">
                              {reader.studentName || 'Student'}
                            </span>
                            {reader.studentCode && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full fy-badge-accent">
                                {reader.studentCode}
                              </span>
                            )}
                          </div>
                          <p
                            className="text-[11px] mt-1"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            Last opened: {formatOpenedTimestamp(reader.lastOpenedAt)}
                          </p>
                        </div>
                        <span
                          className="text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 whitespace-nowrap"
                          style={{
                            backgroundColor: 'var(--fernly-surface)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-accent-text)',
                          }}
                        >
                          {reader.openCount} {reader.openCount === 1 ? 'open' : 'opens'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
