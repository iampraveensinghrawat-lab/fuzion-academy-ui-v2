'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore, StudentRecord, FeePaymentRecord } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useStudentRealtimeSync } from '@/lib/useStudentRealtimeSync';
import { useModalEscape } from '@/lib/useModalEscape';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { devWarn } from '@/lib/devLog';
import { GAMES_CATALOG, GAME_CATEGORIES } from '@/lib/gamesData';
import { STUDY_MATERIALS, type StudyMaterial } from '@/lib/materialsData';
import {
  Users,
  CalendarCheck,
  FileQuestion,
  BookOpen,
  Upload,
  Download,
  Plus,
  Trash2,
  Edit2,
  Search,
  CheckCircle,
  XCircle,
  Save,
  Gamepad2,
  Play,
  Sparkles,
  ExternalLink,
  Loader2,
  Award,
  RefreshCw,
  X,
  Receipt,
  BellRing,
  Layers,
  Clock,
  MessageCircle,
  Lock,
  Unlock,
  FileText,
} from 'lucide-react';
import {
  computeCertificateEligibility,
  CourseDurationMonths,
} from '@/lib/certificateUtils';
import {
  createAbsentAlertWhatsAppUrl,
  createFeeReminderWhatsAppUrl,
  createWeeklyProgressWhatsAppUrl,
  getPendingFeeAmount,
} from '@/lib/whatsappTemplates';
import toast from 'react-hot-toast';

function formatActivityDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  if (s === 0) return '0m';
  if (s < 60) return `${s}s`;
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

function resolveSafePdfUrl(filePath?: string, fileName?: string): string {
  if (!filePath && !fileName) return '';
  if (filePath && filePath.startsWith('/api/pdf')) return filePath;
  const resolvedName =
    fileName?.trim() ||
    (filePath && (filePath.startsWith('http://') || filePath.startsWith('https://'))
      ? filePath.split('/').pop()?.split('?')[0] || ''
      : filePath || '');
  if (resolvedName && resolvedName.toLowerCase().endsWith('.pdf')) {
    return `/api/pdf?file=${encodeURIComponent(resolvedName)}`;
  }
  if (filePath && filePath.startsWith('https://')) return filePath;
  return '';
}

export default function FacultyPortalTab() {
  const {
    students,
    studentsHydrated,
    addStudent,
    updateStudent,
    deleteStudent,
    addHomework,
    addMaterial,
    deleteMaterial,
    updateMaterial,
    openGame,
    setActiveTab,
  } = useAppStore();
  const router = useRouter();
  const { currentUser, accounts, logout, removeStudentAccount } = useAuthStore();
  const [sessionExpiredError, setSessionExpiredError] = useState(false);

  const redirectToPortalLogin = () => {
    const targetLogin =
      currentUser?.role === 'admin' ? '/auth/admin/login' : '/auth/teacher/login';
    logout();
    router.push(targetLogin);
  };

  const sessionExpiredMessage =
    'Your login session expired. Click "Sign In Again" below, sign in once, and re-upload your file.';

  useStudentRealtimeSync();

  const [activeSubTab, setActiveSubTab] = useState<
    'students' | 'batches' | 'attendance' | 'quizzes' | 'homework' | 'uploader' | 'pdf-uploader' | 'reports'
  >('students');

  // Cloud Batches state
  const [batches, setBatches] = useState<
    Array<{
      id: string;
      name: string;
      mode: 'online' | 'offline' | 'hybrid';
      timing?: string;
      level?: string;
      createdAt?: string;
    }>
  >([
    { id: 'batch-b1-evening', name: 'B1-Evening', mode: 'hybrid', timing: 'Mon–Fri • 6:00 PM', level: 'B1 Intermediate' },
    { id: 'batch-a2-morning', name: 'A2-Morning', mode: 'offline', timing: 'Mon–Fri • 10:00 AM', level: 'A2 Elementary' },
    { id: 'batch-b2-advanced', name: 'B2-Advanced', mode: 'hybrid', timing: 'Mon–Fri • 7:30 PM', level: 'B2 Upper-Intermediate' },
    { id: 'batch-ielts', name: 'IELTS-Batch', mode: 'online', timing: 'Mon–Sat • 8:00 PM', level: 'IELTS 7.0+ Target' },
  ]);
  const [newBatchName, setNewBatchName] = useState('');
  const brand = useTenantBranding();
  const canViewSharedEnglishPdfs =
    brand.academyCategory !== 'general' && brand.features.sharedPdfLibrary;
  const canUploadPdfs = brand.features.pdfUploader;
  const hasStudyLibrary = canViewSharedEnglishPdfs || canUploadPdfs;
  const canViewSharedEslGames =
    brand.academyCategory !== 'general' && brand.features.gamesLibrary;
  const canUploadHtmlGames = brand.features.htmlGameUploader;
  const hasGamesArcade = canViewSharedEslGames || canUploadHtmlGames;

  useEffect(() => {
    if (!canUploadHtmlGames && activeSubTab === 'uploader') {
      setActiveSubTab('students');
    }
    if (!canUploadPdfs && activeSubTab === 'pdf-uploader') {
      setActiveSubTab('students');
    }
  }, [canUploadHtmlGames, canUploadPdfs, activeSubTab]);
  const [newBatchMode, setNewBatchMode] = useState<'hybrid' | 'online' | 'offline'>('hybrid');
  const [newBatchTiming, setNewBatchTiming] = useState('');
  const [newBatchLevel, setNewBatchLevel] = useState('');
  const [creatingBatch, setCreatingBatch] = useState(false);
  const [deletingBatchId, setDeletingBatchId] = useState<string | null>(null);
  const [studentActivities, setStudentActivities] = useState<
    Array<{
      studentKey: string;
      studentId?: string;
      studentCode?: string;
      studentEmail?: string;
      totalTimeSeconds: number;
      todayTimeSeconds: number;
      gamesPlayedCount: number;
      quizzesSolvedCount: number;
      avgQuizScorePct: number;
      totalXpEarned?: number;
    }>
  >([]);

  const [batchFilter, setBatchFilter] = useState('All Batches');
  const [feeFilter, setFeeFilter] = useState<'all' | 'Paid' | 'Partial' | 'Unpaid'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add Student Modal / Form state
  const [isAddingStudent, setIsAddingStudent] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentEmail, setNewStudentEmail] = useState('');
  const [newStudentBatch, setNewStudentBatch] = useState('B1-Evening');
  const [newStudentRemarks, setNewStudentRemarks] = useState('');
  const [attendanceMarked, setAttendanceMarked] = useState<Record<string, 'present' | 'absent' | 'late'>>({});

  // Editing state
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editMarks, setEditMarks] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [editStatus, setEditStatus] = useState<'Active' | 'Pending' | 'Approved'>('Active');
  const [editFeeStatus, setEditFeeStatus] = useState<'Paid' | 'Unpaid' | 'Partial'>('Unpaid');
  const [editFeeHistory, setEditFeeHistory] = useState<FeePaymentRecord[]>([]);

  // Fee Payment History Modal state
  const [feeModalStudent, setFeeModalStudent] = useState<StudentRecord | null>(null);
  const [feeDraftStatus, setFeeDraftStatus] = useState<'Paid' | 'Unpaid' | 'Partial'>('Unpaid');
  const [feeDraftHistory, setFeeDraftHistory] = useState<FeePaymentRecord[]>([]);
  const [newFeeTitle, setNewFeeTitle] = useState('');
  const [newFeeAmount, setNewFeeAmount] = useState('');
  const [newFeeMethod, setNewFeeMethod] = useState('UPI');
  const [newFeeEntryStatus, setNewFeeEntryStatus] = useState<'Paid' | 'Unpaid'>('Paid');
  const [newFeeDate, setNewFeeDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingFeeModal, setSavingFeeModal] = useState(false);

  // Fee Reminders state
  const [feeReminders, setFeeReminders] = useState<
    Array<{ id: string; studentId: string; studentEmail?: string; sentAt: string }>
  >([]);
  const [sendingReminderId, setSendingReminderId] = useState<string | null>(null);
  const [certUpdatingId, setCertUpdatingId] = useState<string | null>(null);

  const handleUpdateStudentCertificate = async (
    std: StudentRecord,
    updates: { courseDurationMonths?: CourseDurationMonths; certificateReleased?: boolean }
  ) => {
    setCertUpdatingId(std.id);
    const prevDuration = std.courseDurationMonths ?? 3;
    const prevReleased = Boolean(std.certificateReleased);

    updateStudent(std.id, updates);

    try {
      const res = await fetch('/api/students', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: std.id,
          email: std.email,
          ...updates,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        updateStudent(std.id, {
          courseDurationMonths: prevDuration,
          certificateReleased: prevReleased,
        });
        toast.error(data.error || 'Could not update certificate settings');
        return;
      }
      if (data?.student) {
        updateStudent(std.id, {
          courseDurationMonths: data.student.courseDurationMonths,
          certificateReleased: data.student.certificateReleased,
          certificateReleasedBy: data.student.certificateReleasedBy,
          certificateReleasedAt: data.student.certificateReleasedAt,
        });
      }
      if (typeof updates.certificateReleased === 'boolean') {
        toast.success(
          updates.certificateReleased
            ? `Certificate released for ${std.name}`
            : `Certificate locked for ${std.name}`
        );
      } else if (updates.courseDurationMonths) {
        toast.success(`Course duration set to ${updates.courseDurationMonths} Months for ${std.name}`);
      }
    } catch {
      updateStudent(std.id, {
        courseDurationMonths: prevDuration,
        certificateReleased: prevReleased,
      });
      toast.error('Network error updating certificate settings');
    } finally {
      setCertUpdatingId(null);
    }
  };

  const findStudentActivity = (std: StudentRecord) =>
    studentActivities.find(
      (a) =>
        (std.studentCode && a.studentCode?.toUpperCase() === std.studentCode.toUpperCase()) ||
        (std.email && a.studentEmail?.toLowerCase() === std.email.toLowerCase()) ||
        a.studentId === std.id
    );

  const resolveStudentPhone = (std: StudentRecord): string | undefined => {
    if (std.phone && std.phone.trim()) return std.phone;
    const match = accounts.find(
      (a) =>
        a.id === std.id ||
        (std.studentCode && a.studentCode?.toUpperCase() === std.studentCode.toUpperCase()) ||
        (std.email && a.email.toLowerCase() === std.email.trim().toLowerCase())
    );
    return match?.mobile;
  };

  const handleDeleteStudent = async (std: StudentRecord) => {
    deleteStudent(std.id);
    removeStudentAccount(std.id, std.email);
    try {
      const params = new URLSearchParams();
      params.set('id', std.id);
      if (std.email) params.set('email', std.email);
      await fetch(`/api/students?${params.toString()}`, {
        method: 'DELETE',
        credentials: 'include',
      });
    } catch (err) {
      devWarn('Remote student delete notice:', err);
    }
  };

  // Quiz creator state
  const [quizTitle, setQuizTitle] = useState('');
  const [quizUrl, setQuizUrl] = useState('');
  const [quizBatch, setQuizBatch] = useState('All Batches');
  const [quizQuestions, setQuizQuestions] = useState(15);
  const [quizCreating, setQuizCreating] = useState(false);
  const [quizList, setQuizList] = useState<any[]>([]);

  // Homework manager state
  const [hwTitle, setHwTitle] = useState('');
  const [hwDescription, setHwDescription] = useState('');
  const [hwBatch, setHwBatch] = useState('All Batches');
  const [hwStudentTarget, setHwStudentTarget] = useState('ALL');
  const [hwDueDate, setHwDueDate] = useState(() => {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [hwSelectedMaterialId, setHwSelectedMaterialId] = useState('');
  const [academyMaterials, setAcademyMaterials] = useState<StudyMaterial[]>([]);
  const [hwAssigning, setHwAssigning] = useState(false);
  const [hwFeedback, setHwFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [cloudHomeworks, setCloudHomeworks] = useState<any[]>([]);
  const [cloudGamesList, setCloudGamesList] = useState<any[]>([]);
  const [cloudDeletedGameIds, setCloudDeletedGameIds] = useState<string[]>([]);
  const [gameManageSearch, setGameManageSearch] = useState('');
  const [gameManageCategory, setGameManageCategory] = useState('All Categories');

  // Fetch live cloud quizzes, games, materials, and homework on mount
  useEffect(() => {
    fetch('/api/quizzes', { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.quizzes && Array.isArray(data.quizzes)) {
          setQuizList(data.quizzes);
        }
      })
      .catch((err) => devWarn('Cloud quizzes fetch notice:', err));

    fetch(`/api/homework?mode=faculty&t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.homeworks && Array.isArray(data.homeworks)) {
          setCloudHomeworks(data.homeworks);
        }
      })
      .catch((err) => devWarn('Cloud homework fetch notice:', err));

    fetch(`/api/fee-reminders?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.reminders)) {
          setFeeReminders(data.reminders);
        }
      })
      .catch(() => {});

    fetch(`/api/batches?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.batches) && data.batches.length > 0) {
          setBatches(data.batches);
        }
      })
      .catch(() => {});

    fetch(`/api/student-activity?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.list)) {
          setStudentActivities(data.list);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setCloudGamesList([]);
    setCloudDeletedGameIds([]);
    if (!hasGamesArcade) {
      return;
    }
    let active = true;
    fetch(`/api/games?t=${Date.now()}`, { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.deletedIds)) {
          setCloudDeletedGameIds(data.deletedIds);
        }
        if (Array.isArray(data.games)) {
          setCloudGamesList(data.games);
        }
      })
      .catch((err) => {
        if (!active) return;
        devWarn('Cloud games fetch notice:', err);
        setCloudGamesList([]);
        setCloudDeletedGameIds([]);
      });
    return () => {
      active = false;
    };
  }, [hasGamesArcade, brand.slug]);

  useEffect(() => {
    if (!hasStudyLibrary) {
      setAcademyMaterials([]);
      return;
    }
    let active = true;
    fetch('/api/materials', { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.materials && Array.isArray(data.materials)) {
          setAcademyMaterials(data.materials as StudyMaterial[]);
        } else {
          setAcademyMaterials([]);
        }
      })
      .catch((err) => {
        if (!active) return;
        devWarn('Cloud materials fetch notice:', err);
        setAcademyMaterials([]);
      });
    return () => {
      active = false;
    };
  }, [hasStudyLibrary, brand.slug]);

  const handleCreateQuiz = async () => {
    if (!quizTitle.trim()) return;
    setQuizCreating(true);
    try {
      const res = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: quizTitle.trim(),
          url: quizUrl.trim() || 'https://gemini.google.com',
          batch: quizBatch,
          questions: quizQuestions,
        }),
      });
      if (res.status === 401) {
        setSessionExpiredError(true);
        alert(sessionExpiredMessage);
        return;
      }
      const data = await res.json();
      if (res.ok && data.quiz) {
        setQuizList((prev) => [data.quiz, ...prev]);
        setQuizTitle('');
        setQuizUrl('');
      } else {
        alert(data.error || 'Failed to save quiz to database');
      }
    } catch (err: any) {
      alert(err.message || 'Error creating quiz');
    } finally {
      setQuizCreating(false);
    }
  };

  const handleDeleteQuiz = async (id: string) => {
    try {
      await fetch(`/api/quizzes?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      setQuizList((prev) => prev.filter((q) => q.id !== id));
    } catch (err) {
      devWarn('Delete quiz notice:', err);
    }
  };

  const handleAssignHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hwTitle.trim()) return;
    setHwAssigning(true);
    setHwFeedback(null);

    try {
      const targetStudent =
        hwStudentTarget !== 'ALL'
          ? students.find(
              (s) =>
                (s.studentCode && s.studentCode.toUpperCase() === hwStudentTarget.toUpperCase()) ||
                s.id === hwStudentTarget
            )
          : undefined;

      const formattedDue = hwDueDate
        ? new Date(`${hwDueDate}T00:00:00`).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
        : 'Next Session';

      const availableStaticMaterials = canViewSharedEnglishPdfs ? STUDY_MATERIALS : [];
      const selectedMaterial = hwSelectedMaterialId
        ? academyMaterials.find((m) => m.id === hwSelectedMaterialId) ||
          availableStaticMaterials.find((m) => m.id === hwSelectedMaterialId)
        : undefined;
      const safeAttachmentUrl = selectedMaterial
        ? resolveSafePdfUrl(selectedMaterial.filePath, selectedMaterial.fileName)
        : '';

      const res = await fetch('/api/homework', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: hwTitle.trim(),
          description: hwDescription.trim(),
          batch: hwStudentTarget === 'ALL' ? hwBatch : targetStudent?.batch || hwBatch,
          studentCode: targetStudent?.studentCode || hwStudentTarget,
          studentName: targetStudent?.name,
          dueDate: formattedDue,
          ...(selectedMaterial && safeAttachmentUrl
            ? {
                attachmentUrl: safeAttachmentUrl,
                attachmentTitle: selectedMaterial.title.replace(/_/g, ' '),
                attachmentFileName: selectedMaterial.fileName,
                materialId: selectedMaterial.id,
              }
            : {}),
        }),
      });

      if (res.status === 401) {
        setSessionExpiredError(true);
        setHwFeedback({ text: sessionExpiredMessage, ok: false });
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.homework) {
        setCloudHomeworks(Array.isArray(data.homeworks) ? data.homeworks : [data.homework, ...cloudHomeworks]);
        addHomework({
          title: data.homework.title,
          batch: data.homework.batch,
          dueDate: data.homework.dueDate,
        });
        setHwTitle('');
        setHwDescription('');
        setHwStudentTarget('ALL');
        setHwSelectedMaterialId('');
        setHwFeedback({
          text: targetStudent
            ? `Homework assigned to ${targetStudent.name} (${targetStudent.studentCode || 'Student'}) — live on Student & Parent dashboards!`
            : `Homework published for ${hwBatch} — live on Student & Parent dashboards!`,
          ok: true,
        });
      } else {
        setHwFeedback({
          text: data.error || 'Could not assign homework. Please ensure you are logged in as Teacher.',
          ok: false,
        });
      }
    } catch {
      setHwFeedback({ text: 'Network error while assigning homework.', ok: false });
    } finally {
      setHwAssigning(false);
    }
  };

  const handleDeleteHomework = async (id: string) => {
    try {
      const res = await fetch(`/api/homework?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) {
        setCloudHomeworks((prev) => prev.filter((h) => h.id !== id));
      }
    } catch (err) {
      devWarn('Delete homework notice:', err);
    }
  };

  // HTML Game Uploader state
  const [gameFile, setGameFile] = useState<File | null>(null);
  const [gameTitle, setGameTitle] = useState('');
  const [gameCategory, setGameCategory] = useState<'Grammar' | 'Vocab' | 'Idioms' | 'Business' | 'Speaking' | 'Translation' | 'IELTS' | 'Fluency'>('Speaking');
  const [gameCefrLevel, setGameCefrLevel] = useState<'A1 Beginner' | 'A2 Elementary' | 'B1 Intermediate' | 'B2 Upper Intermediate' | 'C1 Advanced'>('B1 Intermediate');
  const [gameXpReward, setGameXpReward] = useState<number>(50);
  const [gameQuestionsCount, setGameQuestionsCount] = useState<number>(50);
  const [gameDescription, setGameDescription] = useState('');
  const [gameUploading, setGameUploading] = useState(false);
  const [gameUploadSuccess, setGameUploadSuccess] = useState(false);
  const [gameErrorMessage, setGameErrorMessage] = useState('');
  const [lastUploadedGame, setLastUploadedGame] = useState<any | null>(null);

  const handleGameFileSelect = (file: File) => {
    setGameFile(file);
    setGameUploadSuccess(false);
    setGameErrorMessage('');
    // Auto populate clean title from filename if empty
    if (!gameTitle.trim()) {
      const cleanName = file.name
        .replace(/\.[^/.]+$/, '')
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      setGameTitle(cleanName);
    }
  };

  // Replace Game State & Handlers
  const [replacingGame, setReplacingGame] = useState<any | null>(null);
  const [replaceGameFile, setReplaceGameFile] = useState<File | null>(null);
  const [replaceGameTitle, setReplaceGameTitle] = useState('');
  const [replaceGameCategory, setReplaceGameCategory] = useState<any>('Speaking');
  const [replaceGameCefrLevel, setReplaceGameCefrLevel] = useState<any>('B1 Intermediate');
  const [replaceGameXpReward, setReplaceGameXpReward] = useState<number>(50);
  const [replaceGameQuestionsCount, setReplaceGameQuestionsCount] = useState<number>(50);
  const [replaceGameDescription, setReplaceGameDescription] = useState('');
  const [replaceGameUploading, setReplaceGameUploading] = useState(false);
  const [replaceGameError, setReplaceGameError] = useState('');

  const openReplaceGameModal = (game: any) => {
    if (!canUploadHtmlGames) {
      toast.error('HTML Game Uploader is disabled for your center.');
      return;
    }
    setReplacingGame(game);
    setReplaceGameTitle(game.title);
    setReplaceGameCategory(game.category);
    setReplaceGameCefrLevel(game.cefrLevel);
    setReplaceGameXpReward(game.xpReward);
    setReplaceGameQuestionsCount(game.questionsCount);
    setReplaceGameDescription(game.description || '');
    setReplaceGameFile(null);
    setReplaceGameError('');
  };

  const handleDeleteGame = async (id: string, title?: string) => {
    if (!canUploadHtmlGames) {
      toast.error('HTML Game Uploader is disabled for your center.');
      return;
    }
    if (title && !window.confirm(`Are you sure you want to remove "${title}"?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/games?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || 'Could not delete game from server.');
        return;
      }
      setCloudGamesList((prev) => prev.filter((g) => g.id !== id));
      setCloudDeletedGameIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    } catch (e) {
      devWarn('Delete game notice:', e);
    }
  };

  const handleModalReplaceGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUploadHtmlGames) {
      toast.error('HTML Game Uploader is disabled for your center.');
      return;
    }
    if (!replacingGame) return;

    setReplaceGameUploading(true);
    setReplaceGameError('');

    try {
      const formData = new FormData();
      formData.append('id', replacingGame.id);
      formData.append('title', replaceGameTitle.trim() || replacingGame.title);
      formData.append('category', replaceGameCategory);
      formData.append('cefrLevel', replaceGameCefrLevel);
      formData.append('description', replaceGameDescription.trim());
      formData.append('questionsCount', String(replaceGameQuestionsCount));
      formData.append('xpReward', String(replaceGameXpReward));
      formData.append('fileUrl', replacingGame.filePath);
      if (replaceGameFile) {
        formData.append('file', replaceGameFile);
      }

      const res = await fetch('/api/games', {
        method: 'PUT',
        credentials: 'include',
        body: formData,
      });

      if (res.status === 401) {
        setSessionExpiredError(true);
        throw new Error(sessionExpiredMessage);
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.game) {
        throw new Error(data.error || 'Failed to update / replace game');
      }

      const updatedGame = data.game;

      setCloudGamesList((prev) => {
        const exists = prev.some((g) => g.id === replacingGame.id);
        return exists
          ? prev.map((g) => (g.id === replacingGame.id ? updatedGame : g))
          : [updatedGame, ...prev];
      });
      setReplacingGame(null);
    } catch (err: any) {
      setReplaceGameError(err.message || 'Failed to replace game');
    } finally {
      setReplaceGameUploading(false);
    }
  };

  // Replace Material State & Handlers
  const [replacingMaterial, setReplacingMaterial] = useState<any | null>(null);
  const [replaceMaterialFile, setReplaceMaterialFile] = useState<File | null>(null);
  const [replaceMaterialTitle, setReplaceMaterialTitle] = useState('');
  const [replaceMaterialLevel, setReplaceMaterialLevel] = useState('A1-A2');
  const [replaceMaterialCategory, setReplaceMaterialCategory] = useState('Speaking & Discussion');
  const [replaceMaterialDescription, setReplaceMaterialDescription] = useState('');
  const [replaceMaterialUploading, setReplaceMaterialUploading] = useState(false);
  const [replaceMaterialError, setReplaceMaterialError] = useState('');

  useModalEscape(
    Boolean(replacingGame || replacingMaterial || feeModalStudent),
    () => {
      if (replacingGame) setReplacingGame(null);
      else if (replacingMaterial) setReplacingMaterial(null);
      else if (feeModalStudent) setFeeModalStudent(null);
    }
  );

  const openReplaceMaterialModal = (mat: any) => {
    setReplacingMaterial(mat);
    setReplaceMaterialTitle(mat.title);
    setReplaceMaterialLevel(mat.level);
    setReplaceMaterialCategory(mat.category);
    setReplaceMaterialDescription(mat.description || '');
    setReplaceMaterialFile(null);
    setReplaceMaterialError('');
  };

  const handleDeleteMaterial = async (id: string, title?: string) => {
    if (title && !window.confirm(`Are you sure you want to remove "${title}"?`)) {
      return;
    }
    try {
      await fetch(`/api/materials?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
    } catch (e) {
      devWarn('Delete material notice:', e);
    }
    deleteMaterial(id);
    setAcademyMaterials((prev) => prev.filter((m) => m.id !== id));
  };

  const handleModalReplaceMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacingMaterial) return;

    setReplaceMaterialUploading(true);
    setReplaceMaterialError('');

    try {
      let publicUrl = replacingMaterial.filePath;
      let cleanName = replacingMaterial.fileName;

      if (replaceMaterialFile) {
        const formData = new FormData();
        formData.append('file', replaceMaterialFile);
        formData.append('title', replaceMaterialTitle.trim() || replacingMaterial.title);
        formData.append('level', replaceMaterialLevel);
        formData.append('category', replaceMaterialCategory);
        formData.append('description', replaceMaterialDescription.trim());

        const uploadRes = await fetch('/api/materials', {
          method: 'POST',
          credentials: 'include',
          body: formData,
        });

        if (uploadRes.status === 401) {
          setSessionExpiredError(true);
          throw new Error(sessionExpiredMessage);
        }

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
        title: replaceMaterialTitle.trim() || replacingMaterial.title,
        fileName: cleanName,
        fileUrl: publicUrl,
        level: replaceMaterialLevel,
        category: replaceMaterialCategory,
        description: replaceMaterialDescription.trim(),
      };

      const putRes = await fetch('/api/materials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(updatedPayload),
      });

      const putData = await putRes.json().catch(() => ({}));
      if (!putRes.ok) {
        throw new Error(putData.error || 'Failed to update PDF material');
      }

      const updatedMat = {
        id: replacingMaterial.id,
        title: replaceMaterialTitle.trim() || replacingMaterial.title,
        fileName: cleanName,
        filePath: publicUrl,
        level: replaceMaterialLevel,
        category: replaceMaterialCategory,
        description: replaceMaterialDescription.trim(),
        isCustom: true,
      };

      updateMaterial(replacingMaterial.id, updatedMat);
      setAcademyMaterials((prev) => {
        const exists = prev.some((m) => m.id === replacingMaterial.id);
        return exists
          ? prev.map((m) => (m.id === replacingMaterial.id ? updatedMat : m))
          : [updatedMat, ...prev];
      });
      setReplacingMaterial(null);
    } catch (err: any) {
      setReplaceMaterialError(err.message || 'Failed to replace PDF material');
    } finally {
      setReplaceMaterialUploading(false);
    }
  };

  const handleUploadGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUploadHtmlGames) {
      toast.error('HTML Game Uploader is disabled for your center.');
      return;
    }
    if (!gameFile) {
      setGameErrorMessage('Please select a standalone .html game file first.');
      return;
    }

    setGameUploading(true);
    setGameErrorMessage('');
    setGameUploadSuccess(false);

    try {
      const cleanTitle = gameTitle.trim() || gameFile.name.replace('.html', '').replace(/[-_]/g, ' ');

      const formData = new FormData();
      formData.append('file', gameFile);
      formData.append('title', cleanTitle);
      formData.append('category', gameCategory);
      formData.append('cefrLevel', gameCefrLevel);
      formData.append('xpReward', String(gameXpReward));
      formData.append('questionsCount', String(gameQuestionsCount));
      formData.append('description', gameDescription);

      const res = await fetch('/api/games', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      if (res.status === 401) {
        setSessionExpiredError(true);
        throw new Error(sessionExpiredMessage);
      }
      const resText = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(resText);
      } catch {
        if (!res.ok) {
          throw new Error(resText || 'Failed to upload HTML game');
        }
      }
      if (!res.ok || !data.game) {
        throw new Error(data.error || 'Failed to upload HTML game');
      }

      const savedGame = data.game;

      setCloudGamesList((prev) => [savedGame, ...prev.filter((g) => g.id !== savedGame.id)]);
      setLastUploadedGame(savedGame);
      setGameUploadSuccess(true);
      setGameFile(null);
      setGameTitle('');
      setGameDescription('');
    } catch (err: any) {
      setGameErrorMessage(err.message || 'Failed to process game upload.');
    } finally {
      setGameUploading(false);
    }
  };

  // PDF Uploader state
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfLevel, setPdfLevel] = useState('A1-A2');
  const [pdfCategory, setPdfCategory] = useState('Speaking & Discussion');
  const [pdfDescription, setPdfDescription] = useState('');
  const [pdfUploading, setPdfUploading] = useState(false);
  const [pdfUploadSuccess, setPdfUploadSuccess] = useState(false);
  const [pdfErrorMessage, setPdfErrorMessage] = useState('');

  const handleUploadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfFile) {
      setPdfErrorMessage('Please select a PDF file to upload.');
      return;
    }
    setPdfUploading(true);
    setPdfErrorMessage('');
    setPdfUploadSuccess(false);

    try {
      const timestamp = Date.now();
      const cleanName = pdfFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const cleanTitle = pdfTitle.trim() || pdfFile.name.replace(/\.[^/.]+$/, '');

      const formData = new FormData();
      formData.append('file', pdfFile);
      formData.append('title', cleanTitle);
      formData.append('level', pdfLevel);
      formData.append('category', pdfCategory);
      formData.append('description', pdfDescription);

      const res = await fetch('/api/materials', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      if (res.status === 401) {
        setSessionExpiredError(true);
        throw new Error(sessionExpiredMessage);
      }

      const resText = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(resText);
      } catch {
        if (!res.ok) {
          throw new Error(resText.includes('Request Entity Too Large') ? 'File size exceeds serverless limits.' : resText);
        }
      }

      if (!res.ok) {
        throw new Error(data.error || 'Upload failed');
      }

      const createdMaterial = data.material || {
        id: `mat-upload-${timestamp}`,
        title: cleanTitle,
        fileName: cleanName,
        filePath: '',
        level: pdfLevel,
        category: pdfCategory,
        description: pdfDescription,
        isCustom: true,
      };

      addMaterial(createdMaterial);
      setAcademyMaterials((prev) => [
        createdMaterial,
        ...prev.filter((m) => m.id !== createdMaterial.id),
      ]);
      setPdfUploadSuccess(true);
      setPdfFile(null);
      setPdfTitle('');
      setPdfDescription('');
    } catch (err: any) {
      setPdfErrorMessage(err.message || 'An error occurred during upload.');
    } finally {
      setPdfUploading(false);
    }
  };

  // Filter students
  const allBatchNames = React.useMemo(() => {
    const names = new Set<string>();
    batches.forEach((b) => {
      if (b.name?.trim()) names.add(b.name.trim());
    });
    students.forEach((s) => {
      if (s.batch?.trim()) names.add(s.batch.trim());
    });
    return Array.from(names);
  }, [batches, students]);

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBatchName.trim()) return;
    setCreatingBatch(true);
    try {
      const res = await fetch('/api/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: newBatchName.trim(),
          mode: newBatchMode,
          timing: newBatchTiming.trim() || undefined,
          level: newBatchLevel.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not create batch');
        return;
      }
      if (Array.isArray(data.batches)) {
        setBatches(data.batches);
      }
      if (data.batch?.name) {
        setNewStudentBatch(data.batch.name);
      }
      toast.success(`Batch "${newBatchName.trim()}" created`);
      setNewBatchName('');
      setNewBatchTiming('');
      setNewBatchLevel('');
    } catch {
      toast.error('Network error while creating batch');
    } finally {
      setCreatingBatch(false);
    }
  };

  const handleDeleteBatch = async (batchId: string, batchName: string) => {
    setDeletingBatchId(batchId);
    try {
      const res = await fetch(`/api/batches?id=${encodeURIComponent(batchId)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not delete batch');
        return;
      }
      if (Array.isArray(data.batches)) {
        setBatches(data.batches);
      }
      toast.success(`Removed batch "${batchName}"`);
    } catch {
      toast.error('Network error while deleting batch');
    } finally {
      setDeletingBatchId(null);
    }
  };

  const filteredStudents = students.filter((std) => {
    const matchesBatch = batchFilter === 'All Batches' || std.batch === batchFilter;
    const feeVal = std.feeStatus || 'Unpaid';
    const matchesFee = feeFilter === 'all' || feeVal === feeFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      std.name.toLowerCase().includes(q) ||
      (std.email && std.email.toLowerCase().includes(q)) ||
      std.batch.toLowerCase().includes(q);
    return matchesBatch && matchesFee && matchesSearch;
  });

  const totalCount = students.length;
  const avgAttendance =
    totalCount > 0
      ? Math.round(students.reduce((sum, s) => sum + (Number(s.attendance) || 0), 0) / totalCount)
      : 0;
  const paidCount = students.filter((s) => s.feeStatus === 'Paid').length;
  const pendingFeesCount = students.filter((s) => (s.feeStatus || 'Unpaid') !== 'Paid').length;

  const persistStudentToServer = async (student: {
    id: string;
    name: string;
    email?: string;
    phone?: string;
    batch: string;
    cefrLevel?: string;
    xp: number;
    attendance: number;
    testMarks: string;
    remarks: string;
    status?: 'Active' | 'Pending' | 'Approved';
    feeStatus?: 'Paid' | 'Unpaid' | 'Partial';
    feeHistory?: FeePaymentRecord[];
  }) => {
    const slug = student.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.') || 'student';
    const email = student.email?.trim().toLowerCase() || `${slug}.${student.id}@student.fuzion.com`;
    try {
      await fetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: student.id,
          name: student.name,
          email,
          mobile: student.phone,
          batch: student.batch,
          cefrLevel: student.cefrLevel || 'B1 Intermediate',
          xp: student.xp,
          attendanceRate: student.attendance,
          attendance: student.attendance,
          testMarks: student.testMarks,
          remarks: student.remarks,
          status: student.status || 'Active',
          feeStatus: student.feeStatus,
          feeHistory: student.feeHistory,
        }),
      });
    } catch (err) {
      devWarn('Remote student sync notice:', err);
    }
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudentName.trim()) return;

    const id = `std-${Date.now()}`;
    const name = newStudentName.trim();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '.') || 'student';
    const email = newStudentEmail.trim().toLowerCase() || `${slug}.${id}@student.fuzion.com`;
    const remarks = newStudentRemarks.trim() || 'Enrolled in Spoken English Program.';

    const newStudentData = {
      id,
      name,
      email,
      batch: newStudentBatch,
      attendance: 0,
      testMarks: '85/100',
      xp: 250,
      remarks,
      cefrLevel: 'B1 Intermediate',
      status: 'Active' as const,
    };

    addStudent(newStudentData);
    setNewStudentName('');
    setNewStudentEmail('');
    setNewStudentRemarks('');
    setIsAddingStudent(false);

    await persistStudentToServer(newStudentData);
  };

  const handleStartEdit = (std: StudentRecord) => {
    setEditingStudentId(std.id);
    setEditMarks(std.testMarks);
    setEditRemarks(std.remarks);
    setEditStatus(std.status || 'Active');
    setEditFeeStatus(std.feeStatus || 'Unpaid');
    setEditFeeHistory(Array.isArray(std.feeHistory) ? std.feeHistory : []);
  };

  const handleSaveEdit = async (id: string) => {
    const existing = students.find((s) => s.id === id);
    updateStudent(id, {
      testMarks: editMarks,
      remarks: editRemarks,
      status: editStatus,
      feeStatus: editFeeStatus,
      feeHistory: editFeeHistory,
    });
    setEditingStudentId(null);

    if (existing) {
      await persistStudentToServer({
        ...existing,
        testMarks: editMarks,
        remarks: editRemarks,
        status: editStatus,
        feeStatus: editFeeStatus,
        feeHistory: editFeeHistory,
      });
    }

    if (editFeeStatus === 'Paid' && existing) {
      const params = new URLSearchParams({ studentId: existing.id });
      if (existing.email) params.set('email', existing.email);
      fetch(`/api/fee-reminders?${params.toString()}`, {
        method: 'DELETE',
        credentials: 'include',
      }).catch(() => {});
      setFeeReminders((prev) =>
        prev.filter(
          (r) =>
            r.studentId !== existing.id &&
            (!existing.email ||
              r.studentEmail?.toLowerCase() !== existing.email.trim().toLowerCase())
        )
      );
    }
  };

  const handleSendFeeReminder = async (std: StudentRecord) => {
    setSendingReminderId(std.id);
    try {
      const res = await fetch('/api/fee-reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          studentId: std.id,
          studentName: std.name,
          studentEmail: std.email,
          batch: std.batch,
          feeStatus: std.feeStatus === 'Partial' ? 'Partial' : 'Unpaid',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not send fee reminder');
        return;
      }
      if (Array.isArray(data.reminders)) {
        setFeeReminders(data.reminders);
      }
      toast.success(`Fee reminder sent to ${std.name}`);
    } catch {
      toast.error('Network error while sending fee reminder');
    } finally {
      setSendingReminderId(null);
    }
  };

  const openFeeHistoryModal = (std: StudentRecord) => {
    setFeeModalStudent(std);
    setFeeDraftStatus(
      editingStudentId === std.id ? editFeeStatus : std.feeStatus || 'Unpaid'
    );
    setFeeDraftHistory(
      editingStudentId === std.id
        ? [...editFeeHistory]
        : Array.isArray(std.feeHistory)
        ? [...std.feeHistory]
        : []
    );
    setNewFeeTitle('');
    setNewFeeAmount('');
    setNewFeeMethod('UPI');
    setNewFeeEntryStatus('Paid');
  };

  const handleAddFeeEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFeeTitle.trim() || !newFeeAmount.trim()) return;
    const rawAmount = newFeeAmount.trim();
    const formattedAmount = rawAmount.startsWith('₹') ? rawAmount : `₹${rawAmount}`;
    const formattedDate = newFeeDate
      ? new Date(`${newFeeDate}T00:00:00`).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

    const entry: FeePaymentRecord = {
      id: `fee-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: newFeeTitle.trim(),
      amount: formattedAmount,
      date: formattedDate,
      method: newFeeMethod,
      status: newFeeEntryStatus,
    };

    const nextHistory = [entry, ...feeDraftHistory];
    setFeeDraftHistory(nextHistory);

    // Helpful automatic overall fee status suggestion
    const allPaid = nextHistory.length > 0 && nextHistory.every((item) => item.status === 'Paid');
    const anyPaid = nextHistory.some((item) => item.status === 'Paid');
    setFeeDraftStatus(allPaid ? 'Paid' : anyPaid ? 'Partial' : 'Unpaid');

    setNewFeeTitle('');
    setNewFeeAmount('');
  };

  const handleSaveFeeModal = async () => {
    if (!feeModalStudent) return;
    setSavingFeeModal(true);

    updateStudent(feeModalStudent.id, {
      feeStatus: feeDraftStatus,
      feeHistory: feeDraftHistory,
    });

    if (editingStudentId === feeModalStudent.id) {
      setEditFeeStatus(feeDraftStatus);
      setEditFeeHistory(feeDraftHistory);
    }

    try {
      await fetch('/api/students', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: feeModalStudent.id,
          email: feeModalStudent.email,
          feeStatus: feeDraftStatus,
          feeHistory: feeDraftHistory,
        }),
      });

      if (feeDraftStatus === 'Paid') {
        const params = new URLSearchParams({ studentId: feeModalStudent.id });
        if (feeModalStudent.email) params.set('email', feeModalStudent.email);
        fetch(`/api/fee-reminders?${params.toString()}`, {
          method: 'DELETE',
          credentials: 'include',
        }).catch(() => {});
        setFeeReminders((prev) =>
          prev.filter(
            (r) =>
              r.studentId !== feeModalStudent.id &&
              (!feeModalStudent.email ||
                r.studentEmail?.toLowerCase() !== feeModalStudent.email.trim().toLowerCase())
          )
        );
      }
    } catch (err) {
      devWarn('Fee update notice:', err);
    } finally {
      setSavingFeeModal(false);
      setFeeModalStudent(null);
    }
  };

  const handleMarkAttendance = async (std: StudentRecord, type: 'present' | 'absent' | 'late') => {
    setAttendanceMarked((prev) => ({ ...prev, [std.id]: type }));

    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          studentId: std.id,
          studentCode: std.studentCode,
          studentEmail: std.email,
          status: type,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.summary && typeof data.summary.attendanceRate === 'number') {
        const realRate = data.summary.attendanceRate;
        updateStudent(std.id, { attendance: realRate });
        await persistStudentToServer({
          ...std,
          attendance: realRate,
        });
      }
    } catch (err) {
      devWarn('Attendance mark notice:', err);
    }
  };

  const sanitizeCsvCell = (value: unknown): string => {
    const raw = String(value ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };

  const exportCSV = () => {
    const recordsToExport = filteredStudents;
    const headers = [
      'ID',
      'Name',
      'Email',
      'Batch',
      'Status',
      'Attendance',
      'Test Marks',
      'XP',
      'Fee Status',
      'Fee Receipts',
      'Remarks',
    ];
    const rows = recordsToExport.map((s) => {
      const receiptsSummary =
        (s.feeHistory || [])
          .map((f) => `${f.title}: ${f.amount} (${f.status}, ${f.date})`)
          .join(' | ') || 'None';

      return [
        sanitizeCsvCell(s.id),
        sanitizeCsvCell(s.name),
        sanitizeCsvCell(s.email || ''),
        sanitizeCsvCell(s.batch),
        sanitizeCsvCell(s.status || 'Active'),
        sanitizeCsvCell(`${s.attendance}%`),
        sanitizeCsvCell(s.testMarks),
        sanitizeCsvCell(s.xp),
        sanitizeCsvCell(s.feeStatus || 'Unpaid'),
        sanitizeCsvCell(receiptsSummary),
        sanitizeCsvCell(s.remarks),
      ];
    });
    const csvString =
      '\uFEFF' + [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'Fuzion_Academy_Student_Records.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* 1. Header Banner */}
      <div className="rounded-3xl fy-hero-accent p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-block px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-bold uppercase tracking-wider text-white/90">
              Faculty Control Panel
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {brand.name} Management Hub
            </h1>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
              Manage student records, mark attendance, create online quizzes, assign homework, collect fees, upload HTML games, and generate reports.
            </p>
          </div>

          {/* Quick Stat Counters Card */}
          <div
            className={`bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl py-4 px-3 sm:px-6 grid ${
              hasGamesArcade ? 'grid-cols-3' : 'grid-cols-2'
            } items-center divide-x divide-white/20 text-center w-full lg:w-auto lg:min-w-[320px] shrink-0 overflow-hidden`}
          >
            <div className="px-2 sm:px-4">
              <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                {studentsHydrated ? students.length : '...'}
              </div>
              <div className="text-[10px] sm:text-[11px] font-bold text-white/75 uppercase mt-0.5">Students</div>
            </div>
            <div className="px-2 sm:px-4">
              <div className="text-2xl sm:text-3xl font-black text-amber-300 tabular-nums">
                {allBatchNames.length}
              </div>
              <div className="text-[10px] sm:text-[11px] font-bold text-white/75 uppercase mt-0.5">Batches</div>
            </div>
            {hasGamesArcade && (
              <div className="px-2 sm:px-4">
                <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                  {canViewSharedEslGames ? '200+' : cloudGamesList.length}
                </div>
                <div className="text-[10px] sm:text-[11px] font-bold text-white/75 uppercase mt-0.5">Games</div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Sub-Navigation Tabs Bar */}
      <div
        className="rounded-2xl p-2 border shadow-2xs flex items-center gap-1 overflow-x-auto scrollbar-none"
        style={{
          backgroundColor: 'var(--fernly-surface, #FFFFFF)',
          borderColor: 'var(--fernly-border, #E3E7E4)',
        }}
      >
        {[
          { id: 'students', label: 'Students', icon: Users },
          { id: 'batches', label: `Batches (${allBatchNames.length})`, icon: Layers },
          { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
          { id: 'quizzes', label: 'Tests & Quizzes', icon: FileQuestion },
          { id: 'homework', label: 'Homework', icon: BookOpen },
          ...(canUploadHtmlGames
            ? [{ id: 'uploader', label: 'HTML Game Uploader', icon: Upload }]
            : []),
          ...(canUploadPdfs
            ? [{ id: 'pdf-uploader', label: 'PDF Study Uploader', icon: Upload }]
            : []),
          { id: 'reports', label: 'Reports & Export', icon: Download },
        ].map((tab) => {
          const TabIcon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'fy-btn-accent shadow-xs'
                  : 'hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              style={!isActive ? { color: 'var(--fernly-text-muted, #646D67)' } : undefined}
            >
              <TabIcon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Sub-Tab Content: Students Records Management */}
      {activeSubTab === 'students' && (
        <div
          className="rounded-3xl p-5 sm:p-7 border shadow-2xs space-y-5"
          style={{
            backgroundColor: 'var(--fernly-surface, #FFFFFF)',
            borderColor: 'var(--fernly-border, #E3E7E4)',
            color: 'var(--fernly-text, #131A15)',
          }}
        >
          {/* Header & Controls Bar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Student Records Management</h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                Manage student marks, attendance, fee receipts, and trainer remarks in real time.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                aria-label="Filter by batch"
                className="px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                  color: 'var(--fernly-text, #131A15)',
                }}
              >
                <option value="All Batches">All Batches</option>
                {allBatchNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setActiveSubTab('batches')}
                className="px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1 hover:opacity-85 transition-opacity cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                  color: 'var(--fernly-accent-text, #0F5132)',
                }}
                title="Create or manage batches"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Batch</span>
              </button>

              <select
                value={feeFilter}
                onChange={(e) =>
                  setFeeFilter(e.target.value as 'all' | 'Paid' | 'Partial' | 'Unpaid')
                }
                aria-label="Filter by fee status"
                className="px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                  color: 'var(--fernly-text, #131A15)',
                }}
              >
                <option value="all">All Fees</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Unpaid">Unpaid</option>
              </select>

              <div className="relative flex-1 sm:flex-none sm:w-52">
                <Search
                  className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                />
                <input
                  type="text"
                  placeholder="Search name or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>

              <button
                type="button"
                onClick={exportCSV}
                className="px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity hover:opacity-85 cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                }}
                title="Download student records CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAddingStudent(!isAddingStudent)}
                className="px-4 py-2 rounded-full text-white font-semibold text-xs shadow-xs inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity cursor-pointer"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                <Plus className="w-4 h-4" />
                <span>{isAddingStudent ? 'Close Form' : 'Add Student'}</span>
              </button>
            </div>
          </div>

          {/* 4 Quick Summary Strip Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Enrolled Students', value: totalCount, hint: `${filteredStudents.length} shown` },
              { label: 'Avg Attendance', value: `${avgAttendance}%`, hint: 'Across all batches' },
              { label: 'Fees Paid', value: paidCount, hint: 'Cleared full dues' },
              { label: 'Pending Fees', value: pendingFeesCount, hint: 'Unpaid or partial' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border px-4 py-3 flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                }}
              >
                <div>
                  <span
                    className="text-[11px] font-semibold block"
                    style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                  >
                    {item.label}
                  </span>
                  <span className="text-xl font-bold tabular-nums mt-0.5 block">{item.value}</span>
                </div>
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full hidden sm:inline-block"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                    color: 'var(--fernly-accent-text, #0F5132)',
                  }}
                >
                  {item.hint}
                </span>
              </div>
            ))}
          </div>

          {/* Add Student Form */}
          {isAddingStudent && (
            <form
              onSubmit={handleCreateStudent}
              className="p-5 rounded-2xl border space-y-4 animate-scale-in"
              style={{
                backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                borderColor: 'var(--fernly-border, #E3E7E4)',
              }}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-xs uppercase tracking-wider">Enroll New Student</h3>
                <button
                  type="button"
                  onClick={() => setIsAddingStudent(false)}
                  className="p-1 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
                  aria-label="Close add student form"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  placeholder="Full Name"
                  required
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  className="p-2.5 rounded-xl border text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                />
                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={newStudentEmail}
                  onChange={(e) => setNewStudentEmail(e.target.value)}
                  className="p-2.5 rounded-xl border text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                />
                <select
                  value={newStudentBatch}
                  onChange={(e) => setNewStudentBatch(e.target.value)}
                  className="p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                >
                  {allBatchNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Initial Teacher Remarks"
                  value={newStudentRemarks}
                  onChange={(e) => setNewStudentRemarks(e.target.value)}
                  className="p-2.5 rounded-xl border text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddingStudent(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer"
                  style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
                  style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                >
                  Save &amp; Enroll
                </button>
              </div>
            </form>
          )}

          {/* Student Records Table */}
          <div
            className="overflow-x-auto rounded-2xl border"
            style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
          >
            <table className="w-full text-left text-xs">
              <thead
                className="uppercase tracking-wider font-semibold border-b text-[11px]"
                style={{
                  backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                  color: 'var(--fernly-text-muted, #646D67)',
                }}
              >
                <tr>
                  <th className="py-3.5 px-4 whitespace-nowrap">Student</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Batch</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Attendance</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Test Marks</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">XP</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Time &amp; Activity</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Fees</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Fee Record &amp; Alert</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">WhatsApp (1-Tap)</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Certificate</th>
                  <th className="py-3.5 px-4 min-w-[230px]">Teacher Remarks</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y font-medium" style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}>
                {!studentsHydrated && filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="py-10 px-4 text-center" style={{ color: 'var(--fernly-text-muted)' }}>
                      <div className="inline-flex items-center gap-2 font-semibold">
                        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent, #0F5132)' }} />
                        <span>Loading live student records...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredStudents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={13}
                      className="py-10 px-4 text-center font-semibold"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      No matching student records found.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((std) => {
                    const isEditing = editingStudentId === std.id;
                    const isConfirmingDelete = confirmDeleteId === std.id;
                    const att = Math.min(100, Math.max(0, Number(std.attendance) || 0));
                    return (
                      <tr
                        key={std.id}
                        className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                        style={
                          isEditing
                            ? { backgroundColor: 'var(--accent-soft, rgba(15, 81, 50, 0.04))' }
                            : undefined
                        }
                      >
                        {/* Student Name + Email */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0"
                              style={{
                                backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                                color: 'var(--fernly-accent-text, #0F5132)',
                              }}
                            >
                              {std.name
                                .split(/\s+/)
                                .filter(Boolean)
                                .slice(0, 2)
                                .map((n) => n[0].toUpperCase())
                                .join('')}
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold block leading-tight">{std.name}</span>
                              {std.email && (
                                <span
                                  className="text-[11px] block truncate max-w-[160px]"
                                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                                >
                                  {std.email}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Batch */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className="px-2.5 py-1 rounded-full text-[11px] font-semibold border"
                            style={{
                              backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                              borderColor: 'var(--fernly-border, #E3E7E4)',
                            }}
                          >
                            {std.batch}
                          </span>
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isEditing ? (
                            <select
                              value={editStatus}
                              onChange={(e) =>
                                setEditStatus(e.target.value as 'Active' | 'Pending' | 'Approved')
                              }
                              className="px-2 py-1 border rounded-lg text-[11px] font-semibold focus:outline-none"
                              style={{
                                backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                                borderColor: 'var(--fernly-border, #E3E7E4)',
                              }}
                            >
                              <option value="Active">Active</option>
                              <option value="Approved">Approved</option>
                              <option value="Pending">Pending</option>
                            </select>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                (std.status || 'Active') === 'Pending'
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : (std.status || 'Active') === 'Approved'
                                    ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  (std.status || 'Active') === 'Pending'
                                    ? 'bg-amber-500'
                                    : (std.status || 'Active') === 'Approved'
                                      ? 'bg-sky-500'
                                      : 'bg-emerald-500'
                                }`}
                              />
                              {std.status || 'Active'}
                            </span>
                          )}
                        </td>

                        {/* Attendance with compact progress bar */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="w-20 space-y-1">
                            <span
                              className="font-bold tabular-nums block"
                              style={{ color: 'var(--fernly-accent-text, #0F5132)' }}
                            >
                              {att}%
                            </span>
                            <div
                              className="h-1.5 rounded-full overflow-hidden"
                              style={{ backgroundColor: 'var(--fernly-border, #E3E7E4)' }}
                            >
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${att}%`,
                                  backgroundColor: 'var(--accent, #0F5132)',
                                }}
                              />
                            </div>
                          </div>
                        </td>

                        {/* Test Marks */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editMarks}
                              onChange={(e) => setEditMarks(e.target.value)}
                              className="w-20 px-2 py-1 border rounded-lg text-xs font-semibold tabular-nums focus:outline-none"
                              style={{
                                backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                                borderColor: 'var(--fernly-border, #E3E7E4)',
                              }}
                            />
                          ) : (
                            <span className="font-bold tabular-nums">{std.testMarks}</span>
                          )}
                        </td>

                        {/* XP */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {(() => {
                            const act = findStudentActivity(std);
                            const earnedXp = act
                              ? typeof act.totalXpEarned === 'number'
                                ? Math.round(act.totalXpEarned)
                                : (act.gamesPlayedCount || 0) * 50 + (act.quizzesSolvedCount || 0) * 30
                              : 0;
                            return (
                              <span
                                className="font-bold tabular-nums"
                                style={{ color: 'var(--fernly-accent-text, #0F5132)' }}
                              >
                                {act ? earnedXp : std.xp ?? 0} XP
                              </span>
                            );
                          })()}
                        </td>

                        {/* Time & Activity (Time spent, Games played, Quizzes solved & score) */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {(() => {
                            const act = findStudentActivity(std);
                            return (
                              <div className="space-y-1 text-[11px] tabular-nums min-w-[140px]">
                                <div className="flex items-center gap-1 font-bold">
                                  <Clock className="w-3 h-3" style={{ color: 'var(--fernly-accent-text, #0F5132)' }} />
                                  <span>{formatActivityDuration(act?.totalTimeSeconds || 0)}</span>
                                  <span style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                                    ({formatActivityDuration(act?.todayTimeSeconds || 0)} today)
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px]" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                                  <span>{act?.gamesPlayedCount || 0} games</span>
                                  <span>•</span>
                                  <span>
                                    {act?.quizzesSolvedCount || 0} quizzes ({act?.avgQuizScorePct || 0}%)
                                  </span>
                                </div>
                              </div>
                            );
                          })()}
                        </td>

                        {/* Fees Status */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isEditing ? (
                            <select
                              value={editFeeStatus}
                              onChange={(e) =>
                                setEditFeeStatus(e.target.value as 'Paid' | 'Unpaid' | 'Partial')
                              }
                              className="px-2.5 py-1 border rounded-lg text-[11px] font-bold focus:outline-none"
                              style={{
                                backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                                borderColor: 'var(--fernly-border, #E3E7E4)',
                              }}
                            >
                              <option value="Paid">Paid</option>
                              <option value="Unpaid">Unpaid</option>
                              <option value="Partial">Partial</option>
                            </select>
                          ) : (
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                std.feeStatus === 'Paid'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : std.feeStatus === 'Partial'
                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {std.feeStatus || 'Unpaid'}
                            </span>
                          )}
                        </td>

                        {/* Separate Column: Fee Record & Payment Reminder */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {(() => {
                            const activeReminder = feeReminders.find(
                              (r) =>
                                r.studentId === std.id ||
                                (std.email &&
                                  r.studentEmail &&
                                  r.studentEmail.toLowerCase() === std.email.trim().toLowerCase())
                            );
                            const currentFeeStatus = isEditing
                              ? editFeeStatus
                              : std.feeStatus || 'Unpaid';
                            const currentReceiptCount = isEditing
                              ? editFeeHistory.length
                              : std.feeHistory?.length || 0;
                            const isSending = sendingReminderId === std.id;

                            return (
                              <div className="flex flex-col items-start gap-1.5 min-w-[155px]">
                                <button
                                  type="button"
                                  onClick={() => openFeeHistoryModal(std)}
                                  className="w-full px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors hover:opacity-85 cursor-pointer"
                                  style={{
                                    backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                                    borderColor: 'var(--fernly-border, #E3E7E4)',
                                    color: 'var(--fernly-accent-text, #0F5132)',
                                  }}
                                  title="Manage fee receipts & payment history"
                                >
                                  <Receipt className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {currentReceiptCount > 0
                                      ? `Receipts (${currentReceiptCount})`
                                      : '+ Add Fee Record'}
                                  </span>
                                </button>

                                {currentFeeStatus !== 'Paid' && (
                                  <button
                                    type="button"
                                    disabled={isSending}
                                    onClick={() => handleSendFeeReminder(std)}
                                    title={
                                      activeReminder
                                        ? `Last sent ${activeReminder.sentAt} — click to resend to student dashboard`
                                        : 'Send fee payment notification to student dashboard'
                                    }
                                    className={`w-full px-2.5 py-1 rounded-xl border text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-60 ${
                                      activeReminder
                                        ? 'bg-amber-500/12 border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20'
                                        : 'bg-rose-500/10 border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20'
                                    }`}
                                  >
                                    {isSending ? (
                                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                                    ) : (
                                      <BellRing className="w-3 h-3 shrink-0" />
                                    )}
                                    <span>
                                      {isSending
                                        ? 'Sending...'
                                        : activeReminder
                                          ? 'Sent • Resend Alert'
                                          : 'Send Fee Alert'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </td>

                        {/* 1-Tap WhatsApp Alerts & Progress Report */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {(() => {
                            const phone = resolveStudentPhone(std);
                            const act = findStudentActivity(std);
                            const currentFeeStatus = isEditing
                              ? editFeeStatus
                              : std.feeStatus || 'Unpaid';
                            const currentFeeHistory = isEditing ? editFeeHistory : std.feeHistory;
                            const pendingAmount = getPendingFeeAmount(currentFeeHistory);
                            const absentUrl = createAbsentAlertWhatsAppUrl({
                              phone,
                              studentName: std.name,
                              batch: std.batch,
                              academyName: brand.name,
                              academyLocation: brand.location,
                              academyHelpline: brand.helpline,
                            });
                            const reportUrl = createWeeklyProgressWhatsAppUrl({
                              phone,
                              studentName: std.name,
                              batch: std.batch,
                              attendancePct: att,
                              gamesPlayed: act?.gamesPlayedCount || 0,
                              quizAvgPct: act?.avgQuizScorePct || 0,
                              xp: std.xp,
                              academyName: brand.name,
                              academyLocation: brand.location,
                              academyHelpline: brand.helpline,
                            });
                            const feeUrl = createFeeReminderWhatsAppUrl({
                              phone,
                              studentName: std.name,
                              batch: std.batch,
                              feeStatus: currentFeeStatus,
                              pendingAmount,
                              academyName: brand.name,
                              academyLocation: brand.location,
                              academyHelpline: brand.helpline,
                            });
                            const missingPhoneTitle = 'No valid 10-digit Indian mobile number on file';

                            return (
                              <div className="flex flex-col gap-1 min-w-[168px]">
                                <div className="flex items-center gap-1">
                                  {absentUrl ? (
                                    <a
                                      href={absentUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title={`Send Absent Alert to ${std.name}'s parent on WhatsApp`}
                                      className="flex-1 px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors bg-rose-500/10 border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20"
                                    >
                                      <MessageCircle className="w-3 h-3 shrink-0" />
                                      <span>Absent</span>
                                    </a>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled
                                      title={missingPhoneTitle}
                                      className="flex-1 px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center justify-center gap-1 opacity-45 cursor-not-allowed"
                                      style={{
                                        borderColor: 'var(--fernly-border, #E3E7E4)',
                                        color: 'var(--fernly-text-muted, #646D67)',
                                      }}
                                    >
                                      <MessageCircle className="w-3 h-3 shrink-0" />
                                      <span>Absent</span>
                                    </button>
                                  )}

                                  {reportUrl ? (
                                    <a
                                      href={reportUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title={`Send Weekly Progress Report to ${std.name}'s parent on WhatsApp`}
                                      className="flex-1 px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors bg-[#25D366]/12 border-[#25D366]/35 text-emerald-700 dark:text-emerald-300 hover:bg-[#25D366]/22"
                                    >
                                      <MessageCircle className="w-3 h-3 shrink-0" />
                                      <span>Report</span>
                                    </a>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled
                                      title={missingPhoneTitle}
                                      className="flex-1 px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center justify-center gap-1 opacity-45 cursor-not-allowed"
                                      style={{
                                        borderColor: 'var(--fernly-border, #E3E7E4)',
                                        color: 'var(--fernly-text-muted, #646D67)',
                                      }}
                                    >
                                      <MessageCircle className="w-3 h-3 shrink-0" />
                                      <span>Report</span>
                                    </button>
                                  )}
                                </div>

                                {feeUrl ? (
                                  <a
                                    href={feeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`Send Fee Reminder to ${std.name}'s parent on WhatsApp`}
                                    className={`w-full px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                                      currentFeeStatus !== 'Paid'
                                        ? 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/22'
                                        : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/18'
                                    }`}
                                  >
                                    <MessageCircle className="w-3 h-3 shrink-0" />
                                    <span>
                                      {currentFeeStatus !== 'Paid' ? 'Fee Reminder' : 'Fee Message'}
                                    </span>
                                  </a>
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    title={missingPhoneTitle}
                                    className="w-full px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center justify-center gap-1 opacity-45 cursor-not-allowed"
                                    style={{
                                      borderColor: 'var(--fernly-border, #E3E7E4)',
                                      color: 'var(--fernly-text-muted, #646D67)',
                                    }}
                                  >
                                    <MessageCircle className="w-3 h-3 shrink-0" />
                                    <span>No phone on file</span>
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </td>

                        {/* Certificate Duration & Release Control */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {(() => {
                            const dur = std.courseDurationMonths ?? 3;
                            const released = Boolean(std.certificateReleased);
                            const certElig = computeCertificateEligibility({
                              enrolledAt: std.enrolledAt,
                              createdDate: std.createdDate,
                              courseDurationMonths: dur,
                              certificateReleased: released,
                            });
                            const busy = certUpdatingId === std.id;
                            return (
                              <div className="flex flex-col gap-1.5 min-w-[140px]">
                                <select
                                  aria-label={`Course duration for ${std.name}`}
                                  disabled={busy}
                                  value={dur}
                                  onChange={(e) =>
                                    handleUpdateStudentCertificate(std, {
                                      courseDurationMonths: Number(e.target.value) as CourseDurationMonths,
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg border text-[11px] font-semibold focus:outline-none cursor-pointer disabled:opacity-50"
                                  style={{
                                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                                    borderColor: 'var(--fernly-border, #E3E7E4)',
                                    color: 'var(--fernly-text, #131A15)',
                                  }}
                                >
                                  <option value={3}>3 Months</option>
                                  <option value={6}>6 Months</option>
                                  <option value={12}>12 Months</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleUpdateStudentCertificate(std, {
                                      certificateReleased: !released,
                                    })
                                  }
                                  title={
                                    released
                                      ? 'Revoke manual release and lock certificate'
                                      : 'Release certificate for immediate download'
                                  }
                                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-50 ${
                                    released
                                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                                      : certElig.isEligibleByDuration
                                      ? 'bg-sky-500/12 border-sky-500/35 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20'
                                      : 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                                  }`}
                                >
                                  {released ? (
                                    <>
                                      <Unlock className="w-3 h-3 shrink-0" />
                                      <span>Released (Lock)</span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="w-3 h-3 shrink-0" />
                                      <span>Release Cert</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            );
                          })()}
                        </td>

                        {/* Remarks */}
                        <td
                          className="py-3.5 px-4 text-[11px] leading-relaxed"
                          style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                        >
                          {isEditing ? (
                            <textarea
                              value={editRemarks}
                              onChange={(e) => setEditRemarks(e.target.value)}
                              rows={2}
                              className="w-full p-2 border rounded-xl text-xs focus:outline-none"
                              style={{
                                backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                                borderColor: 'var(--fernly-border, #E3E7E4)',
                                color: 'var(--fernly-text, #131A15)',
                              }}
                            />
                          ) : std.remarks ? (
                            <p className="line-clamp-2 max-w-[260px]" title={std.remarks}>
                              {std.remarks}
                            </p>
                          ) : (
                            <span className="italic opacity-60">No remarks yet</span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEdit(std.id)}
                                  className="px-2.5 py-1.5 rounded-xl text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer hover:opacity-95"
                                  style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                                >
                                  <Save className="w-3 h-3" />
                                  <span>Save</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingStudentId(null)}
                                  className="px-2.5 py-1.5 rounded-xl border font-semibold text-[11px] cursor-pointer"
                                  style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  handleStartEdit(std);
                                }}
                                className="px-2.5 py-1.5 rounded-xl border font-semibold text-[11px] inline-flex items-center gap-1 transition-colors hover:opacity-85 cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                                  borderColor: 'var(--fernly-border, #E3E7E4)',
                                }}
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                            )}

                            {isConfirmingDelete ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    handleDeleteStudent(std);
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer"
                                  style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(std.id)}
                                className="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                                title="Delete student record"
                                aria-label={`Delete ${std.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
        </div>
      )}

      {/* 3b. Sub-Tab: Batches Create & Management */}
      {activeSubTab === 'batches' && (
        <div
          className="rounded-3xl p-5 sm:p-7 border shadow-2xs space-y-6 animate-fade-in"
          style={{
            backgroundColor: 'var(--fernly-surface, #FFFFFF)',
            borderColor: 'var(--fernly-border, #E3E7E4)',
            color: 'var(--fernly-text, #131A15)',
          }}
        >
          <div>
            <h2 className="text-lg font-bold tracking-tight">Batch Creation &amp; Management</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
              Create new online, offline, or hybrid batches. New batches sync immediately across Teacher &amp; Admin portals.
            </p>
          </div>

          <form
            onSubmit={handleCreateBatch}
            className="p-5 rounded-2xl border space-y-4"
            style={{
              backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
              borderColor: 'var(--fernly-border, #E3E7E4)',
            }}
          >
            <h3 className="font-bold text-xs uppercase tracking-wider">Create New Batch</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Batch Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. C1-Morning or Spoken-Weekend"
                  value={newBatchName}
                  onChange={(e) => setNewBatchName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                />
              </div>

              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Class Mode
                </label>
                <select
                  value={newBatchMode}
                  onChange={(e) =>
                    setNewBatchMode(e.target.value as 'hybrid' | 'online' | 'offline')
                  }
                  className="w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                >
                  <option value="hybrid">Hybrid (Online + Offline)</option>
                  <option value="online">Online Batch</option>
                  <option value="offline">Offline Classroom</option>
                </select>
              </div>

              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Timing / Schedule
                </label>
                <input
                  type="text"
                  placeholder="e.g. Mon–Fri • 5:00 PM"
                  value={newBatchTiming}
                  onChange={(e) => setNewBatchTiming(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                />
              </div>

              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  CEFR / Course Level
                </label>
                <input
                  type="text"
                  placeholder="e.g. B1 Intermediate / IELTS"
                  value={newBatchLevel}
                  onChange={(e) => setNewBatchLevel(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingBatch || newBatchName.trim().length < 2}
                className="px-4 py-2 rounded-xl text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                {creatingBatch ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>{creatingBatch ? 'Creating Batch...' : 'Create Batch'}</span>
              </button>
            </div>
          </form>

          {/* Active Batches Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {batches.map((b) => {
              const batchStudents = students.filter(
                (s) => (s.batch || '').trim().toLowerCase() === b.name.trim().toLowerCase()
              );
              const avgAtt =
                batchStudents.length > 0
                  ? Math.round(
                      batchStudents.reduce((sum, s) => sum + (Number(s.attendance) || 0), 0) /
                        batchStudents.length
                    )
                  : 0;
              return (
                <div
                  key={b.id}
                  className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm truncate">{b.name}</span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase"
                          style={{
                            backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                            color: 'var(--fernly-accent-text, #0F5132)',
                          }}
                        >
                          {b.mode}
                        </span>
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                        {b.timing || 'Flexible schedule'}
                        {b.level ? ` • ${b.level}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={deletingBatchId === b.id}
                      onClick={() => handleDeleteBatch(b.id, b.name)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 disabled:opacity-50 cursor-pointer shrink-0"
                      title="Delete batch"
                      aria-label={`Delete ${b.name}`}
                    >
                      {deletingBatchId === b.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t text-xs tabular-nums" style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}>
                    <span className="font-semibold">
                      {batchStudents.length} {batchStudents.length === 1 ? 'student' : 'students'}
                    </span>
                    <span style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                      Avg Attendance: <strong style={{ color: 'var(--fernly-text, #131A15)' }}>{avgAtt}%</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Sub-Tab: Attendance Marker */}
      {activeSubTab === 'attendance' && (
        <div
          className="rounded-3xl p-5 sm:p-7 border shadow-2xs space-y-5 animate-fade-in"
          style={{
            backgroundColor: 'var(--fernly-surface, #FFFFFF)',
            borderColor: 'var(--fernly-border, #E3E7E4)',
            color: 'var(--fernly-text, #131A15)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Mark Daily Attendance</h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                Record today&apos;s session status across enrolled learners.
              </p>
            </div>
            <span
              className="text-xs font-bold px-3.5 py-1.5 rounded-full tabular-nums"
              style={{
                backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                color: 'var(--fernly-accent-text, #0F5132)',
              }}
            >
              Date: {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
          </div>

          <div className="space-y-2.5">
            {students.map((std) => (
              <div
                key={std.id}
                className="p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                      color: 'var(--fernly-accent-text, #0F5132)',
                    }}
                  >
                    {std.name.split(' ').filter(Boolean).slice(0, 2).map((n) => n[0].toUpperCase()).join('')}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-xs sm:text-sm truncate">{std.name}</h4>
                    <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                      {std.batch} • {std.attendance}% overall
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMarkAttendance(std, 'present')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      attendanceMarked[std.id] === 'present'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25'
                    }`}
                  >
                    Present
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkAttendance(std, 'absent')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      attendanceMarked[std.id] === 'absent'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25'
                    }`}
                  >
                    Absent
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkAttendance(std, 'late')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      attendanceMarked[std.id] === 'late'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                    }`}
                  >
                    Late
                  </button>
                  {attendanceMarked[std.id] === 'absent' && (() => {
                    const absentUrl = createAbsentAlertWhatsAppUrl({
                      phone: resolveStudentPhone(std),
                      studentName: std.name,
                      batch: std.batch,
                      academyName: brand.name,
                      academyLocation: brand.location,
                      academyHelpline: brand.helpline,
                    });
                    return absentUrl ? (
                      <a
                        href={absentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Send Absent Alert to ${std.name}'s parent on WhatsApp`}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 bg-[#25D366]/15 border border-[#25D366]/40 text-emerald-700 dark:text-emerald-300 hover:bg-[#25D366]/25 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>WA Alert</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        title="No valid 10-digit Indian mobile number on file"
                        className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border opacity-45 cursor-not-allowed"
                        style={{
                          borderColor: 'var(--fernly-border, #E3E7E4)',
                          color: 'var(--fernly-text-muted, #646D67)',
                        }}
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>No Phone</span>
                      </button>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Sub-Tab: Tests & Quizzes (With Google Gemini Quiz Link Embedder) */}
      {activeSubTab === 'quizzes' && (
        <div
          className="rounded-3xl p-5 sm:p-7 border shadow-2xs space-y-6 animate-fade-in"
          style={{
            backgroundColor: 'var(--fernly-surface, #FFFFFF)',
            borderColor: 'var(--fernly-border, #E3E7E4)',
            color: 'var(--fernly-text, #131A15)',
          }}
        >
          <div>
            <h2 className="text-lg font-bold tracking-tight">Publish Gemini Quiz Links</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
              Paste online quizzes generated via Google Gemini, Google Forms, or Quizizz to assign directly to student batches.
            </p>
          </div>

          {/* Form */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{
              backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
              borderColor: 'var(--fernly-border, #E3E7E4)',
            }}
          >
            <h3 className="font-bold text-xs uppercase tracking-wider">
              Create New Online Quiz (Cross-Device Synced)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Quiz Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Passive Voice Mastery"
                  value={quizTitle}
                  onChange={(e) => setQuizTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>
              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Quiz / Form Link
                </label>
                <input
                  type="url"
                  placeholder="https://forms.gle/... or Gemini"
                  value={quizUrl}
                  onChange={(e) => setQuizUrl(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>
              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Target Batch
                </label>
                <select
                  value={quizBatch}
                  onChange={(e) => setQuizBatch(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                >
                  <option value="All Batches">All Batches</option>
                  {allBatchNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Questions Count
                </label>
                <input
                  type="number"
                  min="5"
                  max="100"
                  placeholder="Questions count"
                  value={quizQuestions}
                  onChange={(e) => setQuizQuestions(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium tabular-nums focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCreateQuiz}
                disabled={quizCreating || !quizTitle.trim()}
                className="px-5 py-2.5 rounded-xl text-white font-bold text-xs shadow-xs inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-opacity"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                {quizCreating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{quizCreating ? 'Saving to Database...' : 'Save & Publish Quiz to All Devices'}</span>
              </button>
            </div>
          </div>

          {/* Quiz list */}
          <div className="space-y-3">
            {quizList.map((q) => (
              <div
                key={q.id}
                className="p-4 rounded-2xl border flex items-center justify-between gap-3 transition-colors"
                style={{
                  backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                }}
              >
                <div className="min-w-0">
                  <h4 className="font-bold text-xs sm:text-sm truncate">{q.title}</h4>
                  <a
                    href={
                      typeof q.url === 'string' && q.url.startsWith('https://') ? q.url : '#'
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] hover:underline inline-flex items-center gap-1 mt-0.5 font-semibold"
                    style={{ color: 'var(--fernly-accent-text, #0F5132)' }}
                  >
                    <span className="truncate max-w-[260px] sm:max-w-md">{q.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="px-2.5 py-1 rounded-full text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                      color: 'var(--fernly-accent-text, #0F5132)',
                    }}
                  >
                    {q.batch}
                  </span>
                  {q.isCustom && (
                    <button
                      type="button"
                      onClick={() => handleDeleteQuiz(q.id)}
                      className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      title="Delete Quiz"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5b. Sub-Tab: Homework Assignment Manager */}
      {activeSubTab === 'homework' && (
        <div
          className="rounded-3xl p-5 sm:p-7 border shadow-2xs space-y-6 animate-fade-in"
          style={{
            backgroundColor: 'var(--fernly-surface, #FFFFFF)',
            borderColor: 'var(--fernly-border, #E3E7E4)',
            color: 'var(--fernly-text, #131A15)',
          }}
        >
          <div>
            <h2 className="text-lg font-bold tracking-tight">Assign &amp; Track Student Homework</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
              Assignments published here appear instantly on your students&apos; dashboards and their parents&apos; supervision portals.
            </p>
          </div>

          <form
            onSubmit={handleAssignHomework}
            className="p-5 rounded-2xl border space-y-4"
            style={{
              backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
              borderColor: 'var(--fernly-border, #E3E7E4)',
            }}
          >
            <h3 className="font-bold text-xs uppercase tracking-wider">
              Create &amp; Assign New Homework
            </h3>

            {hwFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                  hwFeedback.ok
                    ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                    : 'bg-rose-500/12 border-rose-500/25 text-rose-600 dark:text-rose-400'
                }`}
              >
                {hwFeedback.ok ? (
                  <CheckCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{hwFeedback.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Homework Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Record 2-Minute Speech: Career Goals"
                  value={hwTitle}
                  onChange={(e) => setHwTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>

              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Assign To Student / Batch
                </label>
                <select
                  value={hwStudentTarget}
                  onChange={(e) => setHwStudentTarget(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                >
                  <option value="ALL">All Students in Selected Batch</option>
                  {students.map((s) => {
                    const targetVal = s.studentCode || s.id;
                    return (
                      <option key={s.id} value={targetVal}>
                        {s.name} ({s.studentCode || s.batch})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Batch {hwStudentTarget !== 'ALL' ? '(Auto-matched)' : '*'}
                </label>
                <select
                  value={hwBatch}
                  disabled={hwStudentTarget !== 'ALL'}
                  onChange={(e) => setHwBatch(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none disabled:opacity-55 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                >
                  <option value="All Batches">All Batches</option>
                  {allBatchNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Instructions / Details (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Use at least 5 business idioms and submit recording before next class."
                  value={hwDescription}
                  onChange={(e) => setHwDescription(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>

              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Due Date *
                </label>
                <input
                  type="date"
                  required
                  value={hwDueDate}
                  onChange={(e) => setHwDueDate(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>
            </div>

            <div>
              <label
                className="block text-[11px] font-bold mb-1"
                style={{ color: 'var(--fernly-text-muted, #646D67)' }}
              >
                Attach Study Material PDF (Optional)
              </label>
              <select
                value={hwSelectedMaterialId}
                onChange={(e) => setHwSelectedMaterialId(e.target.value)}
                className="w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                  color: 'var(--fernly-text, #131A15)',
                }}
              >
                <option value="">No PDF attachment</option>
                {academyMaterials.length > 0 && (
                  <optgroup label="Academy Uploaded PDFs">
                    {academyMaterials.map((mat) => (
                      <option key={mat.id} value={mat.id}>
                        {mat.title.replace(/_/g, ' ')} {mat.level ? `(${mat.level})` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
                {canViewSharedEnglishPdfs && (
                  <optgroup label="Shared English Library PDFs">
                    {STUDY_MATERIALS.map((mat) => (
                      <option key={mat.id} value={mat.id}>
                        {mat.title.replace(/_/g, ' ')} ({mat.level})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={hwAssigning || !hwTitle.trim()}
                className="px-5 py-2.5 rounded-xl text-white font-bold text-xs shadow-xs inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-opacity"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                {hwAssigning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BookOpen className="w-3.5 h-3.5" />
                )}
                <span>{hwAssigning ? 'Assigning Homework...' : 'Assign Homework to Students & Parents'}</span>
              </button>
            </div>
          </form>

          {/* Assigned Homework List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--fernly-text-muted, #646D67)' }}
              >
                Active Homework Assignments ({cloudHomeworks.length})
              </h3>
            </div>

            {cloudHomeworks.length === 0 ? (
              <div
                className="p-8 rounded-2xl border border-dashed text-center text-xs"
                style={{
                  backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                  color: 'var(--fernly-text-muted, #646D67)',
                }}
              >
                No homework assigned yet. Use the form above to assign practice tasks to a batch or specific student.
              </div>
            ) : (
              cloudHomeworks.map((hw) => {
                const completedCount = Array.isArray(hw.completedByCodes)
                  ? hw.completedByCodes.length
                  : 0;
                return (
                  <div
                    key={hw.id}
                    className="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                    style={{
                      backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                      borderColor: 'var(--fernly-border, #E3E7E4)',
                    }}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-xs sm:text-sm">{hw.title}</h4>
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                            color: 'var(--fernly-accent-text, #0F5132)',
                          }}
                        >
                          {hw.studentCode && hw.studentCode !== 'ALL'
                            ? `${hw.studentName || hw.studentCode} (${hw.studentCode})`
                            : hw.batch}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                          Due: {hw.dueDate}
                        </span>
                        {typeof hw.attachmentUrl === 'string' &&
                          (hw.attachmentUrl.startsWith('/api/pdf') ||
                            hw.attachmentUrl.startsWith('https://')) && (
                            <a
                              href={hw.attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 text-[10px] font-bold transition-colors"
                              title={hw.attachmentFileName || hw.attachmentTitle || 'Open attached PDF'}
                            >
                              <FileText className="w-3 h-3 shrink-0" />
                              <span className="max-w-[180px] truncate">
                                PDF: {(hw.attachmentTitle || hw.attachmentFileName || 'Worksheet').replace(/_/g, ' ')}
                              </span>
                            </a>
                          )}
                      </div>
                      {hw.description && (
                        <p className="text-xs" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                          {hw.description}
                        </p>
                      )}
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                        Completed by {completedCount} {completedCount === 1 ? 'student' : 'students'}
                        {completedCount > 0 && ` (${hw.completedByCodes.join(', ')})`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteHomework(hw.id)}
                      className="self-start sm:self-center px-3 py-1.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      title="Delete Homework"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 6. Sub-Tab: HTML Game Uploader */}
      {canUploadHtmlGames && activeSubTab === 'uploader' && (
        <div
          className="rounded-3xl p-5 sm:p-7 border shadow-2xs space-y-8 animate-fade-in"
          style={{
            backgroundColor: 'var(--fernly-surface, #FFFFFF)',
            borderColor: 'var(--fernly-border, #E3E7E4)',
            color: 'var(--fernly-text, #131A15)',
          }}
        >
          <div>
            <div className="flex items-center gap-2.5">
              <span
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                  color: 'var(--fernly-accent-text, #0F5132)',
                }}
              >
                <Gamepad2 className="w-5 h-5" />
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                {canViewSharedEslGames ? 'Upload New HTML ESL Game' : 'Upload Custom HTML Game'}
              </h2>
            </div>
            <p className="text-xs sm:text-sm mt-1.5" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
              {canViewSharedEslGames
                ? 'Upload standalone single-file HTML5 games (e.g. Speaking Arena, Vocabulary Duel). They are instantly sandboxed, awarded XP, and published directly to the 200+ Games Arcade!'
                : 'Upload standalone single-file HTML5 games strictly for your center. They are instantly sandboxed, awarded XP, and published directly to your Games Arcade.'}
            </p>
          </div>

          <form onSubmit={handleUploadGame} className="space-y-6">
            {/* File Dropzone */}
            <div
              className={`group border-2 border-dashed rounded-3xl p-7 sm:p-8 text-center transition-colors space-y-3 ${
                gameFile ? 'border-emerald-500/50 bg-emerald-500/10' : ''
              }`}
              style={
                !gameFile
                  ? {
                      backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                      borderColor: 'var(--fernly-border, #E3E7E4)',
                    }
                  : undefined
              }
            >
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto transition-transform duration-300 group-hover:-translate-y-1 ${
                  gameFile ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : ''
                }`}
                style={
                  !gameFile
                    ? {
                        backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                        color: 'var(--fernly-accent-text, #0F5132)',
                      }
                    : undefined
                }
              >
                {gameFile ? <CheckCircle className="w-7 h-7" /> : <Upload className="w-7 h-7" />}
              </div>

              <div>
                <p className="text-sm font-bold">
                  {gameFile
                    ? `Selected: ${gameFile.name} (${Math.round(gameFile.size / 1024)} KB)`
                    : 'Drag and drop your standalone .html game here'}
                </p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                  Accepts single-file HTML5 games (.html, .htm) with embedded CSS &amp; JavaScript
                </p>
              </div>

              <div className="inline-flex flex-wrap items-center justify-center gap-3 pt-1">
                <label className="fy-file-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer select-none">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{gameFile ? 'Change HTML File' : 'Choose File'}</span>
                  <input
                    type="file"
                    accept=".html,.htm"
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        handleGameFileSelect(e.target.files[0]);
                      }
                    }}
                  />
                </label>
                <span className="text-xs font-medium" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                  {gameFile ? gameFile.name : 'No file chosen'}
                </span>
              </div>
            </div>

            {/* Form Fields Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Game Title */}
              <div className="md:col-span-2 lg:col-span-1">
                <label
                  className="block text-xs font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Game Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Speaking Arena - Spoken English Battle"
                  required
                  value={gameTitle}
                  onChange={(e) => setGameTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>

              {/* Category */}
              <div>
                <label
                  className="block text-xs font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Arcade Category
                </label>
                <select
                  value={gameCategory}
                  onChange={(e) => setGameCategory(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                >
                  <option value="Speaking">Speaking &amp; Roleplay</option>
                  <option value="Grammar">Grammar &amp; Structure</option>
                  <option value="Vocab">Vocabulary &amp; Words</option>
                  <option value="Idioms">Idioms &amp; Phrases</option>
                  <option value="Business">Business English</option>
                  <option value="Fluency">Fluency Sprint</option>
                  <option value="IELTS">IELTS &amp; Exams</option>
                  <option value="Translation">Hindi-to-English Translation</option>
                </select>
              </div>

              {/* CEFR Level */}
              <div>
                <label
                  className="block text-xs font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  CEFR Difficulty Level
                </label>
                <select
                  value={gameCefrLevel}
                  onChange={(e) => setGameCefrLevel(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                >
                  <option value="A1 Beginner">A1 Beginner</option>
                  <option value="A2 Elementary">A2 Elementary</option>
                  <option value="B1 Intermediate">B1 Intermediate</option>
                  <option value="B2 Upper Intermediate">B2 Upper Intermediate</option>
                  <option value="C1 Advanced">C1 Advanced</option>
                </select>
              </div>

              {/* XP Reward */}
              <div>
                <label
                  className="block text-xs font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  XP Reward on Completion
                </label>
                <select
                  value={gameXpReward}
                  onChange={(e) => setGameXpReward(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                >
                  <option value={25}>+25 XP (Quick Practice)</option>
                  <option value={50}>+50 XP (Standard Game)</option>
                  <option value={75}>+75 XP (Challenging)</option>
                  <option value={100}>+100 XP (Mastery Challenge)</option>
                </select>
              </div>

              {/* Questions / Rounds */}
              <div>
                <label
                  className="block text-xs font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Questions / Rounds Count
                </label>
                <input
                  type="number"
                  min="5"
                  max="200"
                  value={gameQuestionsCount}
                  onChange={(e) => setGameQuestionsCount(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium tabular-nums focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>

              {/* Description */}
              <div className="md:col-span-2 lg:col-span-3">
                <label
                  className="block text-xs font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Game Description &amp; Instructions
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Practice impromptu speaking rounds with conversational AI prompts, timed responses, and fluency scoring."
                  value={gameDescription}
                  onChange={(e) => setGameDescription(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>
            </div>

            {/* Error Message */}
            {gameErrorMessage && (
              <div className="p-4 bg-rose-500/12 border border-rose-500/25 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-rose-600 dark:text-rose-400 text-xs font-bold">
                <div className="flex items-center gap-3">
                  <XCircle className="w-5 h-5 flex-shrink-0" />
                  <span>{gameErrorMessage}</span>
                </div>
                {(sessionExpiredError ||
                  gameErrorMessage.toLowerCase().includes('session expired') ||
                  gameErrorMessage.toLowerCase().includes('authentication required')) && (
                  <button
                    type="button"
                    onClick={redirectToPortalLogin}
                    className="px-4 py-2 rounded-xl text-white text-xs font-bold hover:opacity-95 transition-opacity cursor-pointer"
                    style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                  >
                    Sign In Again
                  </button>
                )}
              </div>
            )}

            {/* Success Message Card with Action Buttons */}
            {gameUploadSuccess && lastUploadedGame && (
              <div className="p-5 bg-emerald-500/12 border border-emerald-500/25 rounded-2xl space-y-3">
                <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  <CheckCircle className="w-5 h-5 flex-shrink-0" />
                  <span>
                    Game &ldquo;{lastUploadedGame.title}&rdquo; is now published and live in your{' '}
                    {canViewSharedEslGames ? '200+ Games Arcade' : 'Games Arcade'}!
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => openGame(lastUploadedGame)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play &amp; Test Game Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('games')}
                    className="px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all hover:opacity-85 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                      borderColor: 'var(--fernly-border, #E3E7E4)',
                      color: 'var(--fernly-accent-text, #0F5132)',
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{canViewSharedEslGames ? 'View in 200+ Games Hub' : 'View in Games Arcade'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={gameUploading || !gameFile}
                className="px-6 py-3 rounded-2xl font-bold text-xs sm:text-sm text-white flex items-center gap-2 shadow-xs hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-opacity"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                {gameUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Publishing to Arcade...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>
                      {canViewSharedEslGames
                        ? 'Upload & Publish Game to 200+ Games Arcade'
                        : 'Upload & Publish Game to Games Arcade'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Manage All Games Catalog (Server-Scoped Center Games + Optional Built-in Shared ESL Games) */}
          {(() => {
            const uniqueOverrides = Array.from(new Map(cloudGamesList.map((g) => [g.id, g])).values());
            const overrideIds = new Set(uniqueOverrides.map((g) => g.id));
            const allManagedGames = [
              ...uniqueOverrides,
              ...(canViewSharedEslGames ? GAMES_CATALOG.filter((g) => !overrideIds.has(g.id)) : []),
            ].filter((g) => !cloudDeletedGameIds.includes(g.id));

            const filteredManagedGames = allManagedGames.filter((g) => {
              const matchesCat =
                gameManageCategory === 'All Categories' ||
                gameManageCategory === 'All Categories (200+)' ||
                g.category === gameManageCategory;
              const matchesSearch =
                !gameManageSearch.trim() ||
                g.title.toLowerCase().includes(gameManageSearch.toLowerCase()) ||
                (g.description || '').toLowerCase().includes(gameManageSearch.toLowerCase());
              return matchesCat && matchesSearch;
            });

            return (
              <div
                className="pt-6 border-t space-y-4"
                style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                      <Gamepad2
                        className="w-4 h-4"
                        style={{ color: 'var(--fernly-accent-text, #0F5132)' }}
                      />
                      <span>Manage All Games ({filteredManagedGames.length})</span>
                    </h3>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                      Edit details, replace the HTML game file, or delete any game across all student accounts.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={gameManageCategory}
                      onChange={(e) => setGameManageCategory(e.target.value)}
                      className="px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                      style={{
                        backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                        borderColor: 'var(--fernly-border, #E3E7E4)',
                        color: 'var(--fernly-text, #131A15)',
                      }}
                    >
                      {GAME_CATEGORIES.map((cat) => {
                        const isAll = cat === 'All Categories (200+)';
                        const val = isAll && !canViewSharedEslGames ? 'All Categories' : cat;
                        const label = isAll && !canViewSharedEslGames ? 'All Categories' : cat;
                        return (
                          <option key={cat} value={val}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                    <div className="relative">
                      <Search
                        className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                        style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                      />
                      <input
                        type="text"
                        placeholder="Search all games..."
                        value={gameManageSearch}
                        onChange={(e) => setGameManageSearch(e.target.value)}
                        className="pl-8 pr-3 py-2 rounded-xl border text-xs focus:outline-none"
                        style={{
                          backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                          borderColor: 'var(--fernly-border, #E3E7E4)',
                          color: 'var(--fernly-text, #131A15)',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {filteredManagedGames.length === 0 ? (
                  <div
                    className="p-8 text-center rounded-2xl border"
                    style={{
                      backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                      borderColor: 'var(--fernly-border, #E3E7E4)',
                    }}
                  >
                    <p className="text-xs font-medium" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                      No games found matching your filter.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredManagedGames.map((game) => (
                      <div
                        key={game.id}
                        className="p-4 rounded-2xl border shadow-2xs transition-all flex flex-col justify-between"
                        style={{
                          backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                          borderColor: 'var(--fernly-border, #E3E7E4)',
                        }}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                                  color: 'var(--fernly-accent-text, #0F5132)',
                                }}
                              >
                                {game.category}
                              </span>
                              {game.isCustom && (
                                <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                  Custom / Updated
                                </span>
                              )}
                            </div>
                            <span
                              className="text-[10px] font-bold"
                              style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                            >
                              {game.cefrLevel}
                            </span>
                          </div>
                          <h4 className="font-bold text-sm line-clamp-1">{game.title}</h4>
                          <p
                            className="text-xs mt-1 line-clamp-2"
                            style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                          >
                            {game.description}
                          </p>
                          <div
                            className="flex items-center gap-2 mt-3 text-[11px] font-semibold tabular-nums"
                            style={{ color: 'var(--fernly-accent-text, #0F5132)' }}
                          >
                            <Award className="w-3.5 h-3.5" />
                            <span>+{game.xpReward} XP Reward</span>
                            <span className="opacity-40">•</span>
                            <span>{game.questionsCount} Questions</span>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-2 mt-4 pt-3 border-t"
                          style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
                        >
                          <button
                            type="button"
                            onClick={() => openGame(game)}
                            className="flex-1 py-2 px-3 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-95 transition-opacity cursor-pointer"
                            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Play Game</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openReplaceGameModal(game)}
                            className="py-2 px-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                            title="Edit details or replace HTML file"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Edit / Replace</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGame(game.id, game.title)}
                            className="p-2 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25 transition-colors cursor-pointer"
                            title="Delete Game"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* 7. Sub-Tab: PDF Study Material Uploader */}
      {canUploadPdfs && activeSubTab === 'pdf-uploader' && (
        <div
          className="rounded-3xl p-5 sm:p-7 border shadow-2xs space-y-6 animate-fade-in"
          style={{
            backgroundColor: 'var(--fernly-surface, #FFFFFF)',
            borderColor: 'var(--fernly-border, #E3E7E4)',
            color: 'var(--fernly-text, #131A15)',
          }}
        >
          <div>
            <div className="flex items-center gap-2.5">
              <span
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                  color: 'var(--fernly-accent-text, #0F5132)',
                }}
              >
                <BookOpen className="w-5 h-5" />
              </span>
              <h2 className="text-lg font-bold tracking-tight">Upload PDF Study Material from Computer</h2>
            </div>
            <p className="text-xs mt-1.5" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
              Select or drag &amp; drop any PDF worksheet, discussion card, or grammar guide from your device. It will be stored in the academy library and made immediately accessible to students.
            </p>
          </div>

          <form onSubmit={handleUploadPdf} className="space-y-5">
            {/* File Dropzone */}
            <div
              className={`group border-2 border-dashed rounded-3xl p-7 sm:p-8 text-center transition-colors space-y-3 ${
                pdfFile ? 'border-emerald-500/50 bg-emerald-500/10' : ''
              }`}
              style={
                !pdfFile
                  ? {
                      backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                      borderColor: 'var(--fernly-border, #E3E7E4)',
                    }
                  : undefined
              }
            >
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto transition-transform duration-300 group-hover:-translate-y-1 ${
                  pdfFile ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : ''
                }`}
                style={
                  !pdfFile
                    ? {
                        backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                        color: 'var(--fernly-accent-text, #0F5132)',
                      }
                    : undefined
                }
              >
                {pdfFile ? <CheckCircle className="w-7 h-7" /> : <Upload className="w-7 h-7" />}
              </div>
              <div>
                <p className="text-sm font-bold">
                  {pdfFile
                    ? `Selected: ${pdfFile.name} (${Math.round(pdfFile.size / 1024)} KB)`
                    : 'Choose a PDF file from your computer'}
                </p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                  Accepts standard .pdf worksheets and e-books
                </p>
              </div>

              <div className="inline-flex flex-wrap items-center justify-center gap-3 pt-1">
                <label className="fy-file-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer select-none">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{pdfFile ? 'Change PDF File' : 'Choose File'}</span>
                  <input
                    type="file"
                    accept=".pdf"
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        const f = e.target.files[0];
                        setPdfFile(f);
                        if (!pdfTitle) {
                          setPdfTitle(f.name.replace(/\.[^/.]+$/, ''));
                        }
                      }
                    }}
                  />
                </label>
                <span className="text-xs font-medium" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                  {pdfFile ? pdfFile.name : 'No file chosen'}
                </span>
              </div>
            </div>

            {/* Metadata Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  className="block text-xs font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Document Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. B1 Modal Verbs Dialogue Cards"
                  required
                  value={pdfTitle}
                  onChange={(e) => setPdfTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                />
              </div>

              <div>
                <label
                  className="block text-xs font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  CEFR Level
                </label>
                <select
                  value={pdfLevel}
                  onChange={(e) => setPdfLevel(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                >
                  <option value="A1-A2">A1-A2 Elementary</option>
                  <option value="B1-B2">B1-B2 Intermediate</option>
                  <option value="C1 Advanced">C1 Advanced</option>
                </select>
              </div>

              <div>
                <label
                  className="block text-xs font-bold mb-1"
                  style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                >
                  Resource Category
                </label>
                <select
                  value={pdfCategory}
                  onChange={(e) => setPdfCategory(e.target.value)}
                  className="w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                    color: 'var(--fernly-text, #131A15)',
                  }}
                >
                  <option value="Speaking & Discussion">Speaking &amp; Discussion</option>
                  <option value="Grammar Practice">Grammar Practice</option>
                  <option value="Debates & Discussions">Debates &amp; Discussions</option>
                  <option value="Pronunciation & Phonetics">Pronunciation &amp; Phonetics</option>
                  <option value="ESL Games & Activities">ESL Games &amp; Activities</option>
                </select>
              </div>
            </div>

            <div>
              <label
                className="block text-xs font-bold mb-1"
                style={{ color: 'var(--fernly-text-muted, #646D67)' }}
              >
                Description / Student Instructions
              </label>
              <textarea
                rows={2}
                placeholder="Brief instructions on how students should use this worksheet (e.g. Complete in pairs during evening speaking session)..."
                value={pdfDescription}
                onChange={(e) => setPdfDescription(e.target.value)}
                className="w-full p-2.5 rounded-xl border text-xs font-medium focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                  color: 'var(--fernly-text, #131A15)',
                }}
              />
            </div>

            {/* Error & Success Messages */}
            {pdfErrorMessage && (
              <div className="p-3 bg-rose-500/12 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-bold rounded-xl flex flex-wrap items-center justify-between gap-3">
                <span>{pdfErrorMessage}</span>
                {(sessionExpiredError ||
                  pdfErrorMessage.toLowerCase().includes('session expired') ||
                  pdfErrorMessage.toLowerCase().includes('authentication required')) && (
                  <button
                    type="button"
                    onClick={redirectToPortalLogin}
                    className="px-3.5 py-1.5 rounded-xl text-white text-xs font-bold hover:opacity-95 transition-opacity cursor-pointer"
                    style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                  >
                    Sign In Again
                  </button>
                )}
              </div>
            )}

            {pdfUploadSuccess && (
              <div className="p-4 bg-emerald-500/12 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs font-bold animate-fade-in">
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-5 h-5 shrink-0" />
                  <span>PDF uploaded successfully and added to the Study Materials library!</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('materials')}
                  className="px-3.5 py-1.5 text-white rounded-xl hover:opacity-95 shadow-xs cursor-pointer"
                  style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                >
                  View in Library &rarr;
                </button>
              </div>
            )}

            {/* Submit Button */}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={pdfUploading || !pdfFile}
                className="px-6 py-2.5 rounded-xl font-bold text-xs text-white shadow-xs hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-opacity flex items-center gap-2"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                <Upload className="w-4 h-4" />
                <span>{pdfUploading ? 'Uploading to Server...' : 'Upload & Publish PDF'}</span>
              </button>
            </div>
          </form>

          {/* Recently Uploaded PDF Materials Table (strictly academy-scoped) */}
          {academyMaterials.length > 0 && (
            <div
              className="pt-6 border-t space-y-3"
              style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
            >
              <h3
                className="font-bold text-xs uppercase tracking-wider"
                style={{ color: 'var(--fernly-text-muted, #646D67)' }}
              >
                Your Recently Uploaded PDFs ({academyMaterials.length})
              </h3>

              <div className="space-y-2">
                {academyMaterials.map((mat) => (
                  <div
                    key={mat.id}
                    className="p-3.5 border rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    style={{
                      backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                      borderColor: 'var(--fernly-border, #E3E7E4)',
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-lg shrink-0">📄</span>
                      <div className="min-w-0">
                        <h4 className="font-bold truncate">{mat.title}</h4>
                        <div
                          className="flex items-center gap-2 text-[10px] mt-0.5"
                          style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                        >
                          <span
                            className="px-2 py-0.5 rounded-full font-semibold"
                            style={{
                              backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                              color: 'var(--fernly-accent-text, #0F5132)',
                            }}
                          >
                            {mat.level}
                          </span>
                          <span>&bull;</span>
                          <span>{mat.category}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={mat.filePath && (mat.filePath.startsWith('http') || mat.filePath.startsWith('/api/pdf')) ? mat.filePath : `/api/pdf?file=${encodeURIComponent(mat.fileName)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl font-bold text-[11px] hover:opacity-85 transition-opacity"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                          color: 'var(--fernly-accent-text, #0F5132)',
                        }}
                      >
                        Preview
                      </a>
                      <button
                        type="button"
                        onClick={() => openReplaceMaterialModal(mat)}
                        className="px-2.5 py-1.5 bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 rounded-xl font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        title="Replace this PDF or update details"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Replace</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMaterial(mat.id, mat.title)}
                        className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-xl cursor-pointer"
                        title="Delete Material"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 8. Sub-Tab: Reports & Export */}
      {activeSubTab === 'reports' && (
        <div
          className="rounded-3xl p-5 sm:p-7 border shadow-2xs space-y-6 animate-fade-in"
          style={{
            backgroundColor: 'var(--fernly-surface, #FFFFFF)',
            borderColor: 'var(--fernly-border, #E3E7E4)',
            color: 'var(--fernly-text, #131A15)',
          }}
        >
          <div>
            <h2 className="text-lg font-bold tracking-tight">Reports &amp; Data Export</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
              Download comprehensive attendance, marks, fee status, and XP logs for institutional records.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              className="p-5 rounded-2xl border flex flex-col justify-between gap-4"
              style={{
                backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                borderColor: 'var(--fernly-border, #E3E7E4)',
              }}
            >
              <div>
                <h3 className="font-bold text-sm">Export Student Roster (CSV)</h3>
                <p className="text-xs mt-1" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                  Full list with current attendance, test scores, fee status, XP, and faculty feedback.
                </p>
              </div>
              <button
                type="button"
                onClick={exportCSV}
                className="px-4 py-2.5 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CSV File</span>
              </button>
            </div>

            <div
              className="p-5 rounded-2xl border flex flex-col justify-between gap-4"
              style={{
                backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                borderColor: 'var(--fernly-border, #E3E7E4)',
              }}
            >
              <div>
                <h3 className="font-bold text-sm">Print Attendance Sheet</h3>
                <p className="text-xs mt-1" style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
                  Ready-to-print monthly attendance ledger for classroom signature.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 hover:opacity-85 transition-opacity cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                  color: 'var(--fernly-text, #131A15)',
                }}
              >
                <span>Print Attendance Sheet</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Replace Activity / Game Modal */}
      {canUploadHtmlGames && replacingGame && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setReplacingGame(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
        >
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-6 sm:p-8 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <RefreshCw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-gray-900">
                    Replace Activity / Game
                  </h3>
                  <p className="text-xs text-gray-500">
                    Upload a new standalone .html game file or edit settings.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReplacingGame(null)}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleModalReplaceGame} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Replacement .html Game File (Optional)
                </label>
                <div className="border-2 border-dashed border-gray-200 hover:border-amber-400 rounded-2xl p-4 text-center transition-colors">
                  <input
                    type="file"
                    accept=".html,.htm"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) setReplaceGameFile(file);
                    }}
                    className="hidden"
                    id="faculty-replace-game-input"
                  />
                  <label htmlFor="faculty-replace-game-input" className="cursor-pointer block">
                    <Upload className="w-6 h-6 text-amber-500 mx-auto mb-1.5" />
                    <span className="text-xs font-bold text-gray-800 block">
                      {replaceGameFile ? replaceGameFile.name : 'Click to select new .html game'}
                    </span>
                    <span className="text-[11px] text-gray-400 block mt-0.5">
                      {replaceGameFile
                        ? `${(replaceGameFile.size / 1024).toFixed(1)} KB selected`
                        : 'Leave empty to keep existing HTML file'}
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Activity Title</label>
                <input
                  type="text"
                  value={replaceGameTitle}
                  onChange={(e) => setReplaceGameTitle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Category</label>
                  <select
                    value={replaceGameCategory}
                    onChange={(e) => setReplaceGameCategory(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  >
                    <option value="Grammar">Grammar</option>
                    <option value="Vocab">Vocab</option>
                    <option value="Idioms">Idioms</option>
                    <option value="Business">Business</option>
                    <option value="Speaking">Speaking</option>
                    <option value="Translation">Translation</option>
                    <option value="IELTS">IELTS</option>
                    <option value="Fluency">Fluency</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">CEFR Level</label>
                  <select
                    value={replaceGameCefrLevel}
                    onChange={(e) => setReplaceGameCefrLevel(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  >
                    <option value="A1 Beginner">A1 Beginner</option>
                    <option value="A2 Elementary">A2 Elementary</option>
                    <option value="B1 Intermediate">B1 Intermediate</option>
                    <option value="B2 Upper Intermediate">B2 Upper Intermediate</option>
                    <option value="C1 Advanced">C1 Advanced</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">XP Reward</label>
                  <input
                    type="number"
                    value={replaceGameXpReward}
                    onChange={(e) => setReplaceGameXpReward(parseInt(e.target.value, 10) || 50)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Questions Count</label>
                  <input
                    type="number"
                    value={replaceGameQuestionsCount}
                    onChange={(e) => setReplaceGameQuestionsCount(parseInt(e.target.value, 10) || 50)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Description</label>
                <textarea
                  value={replaceGameDescription}
                  onChange={(e) => setReplaceGameDescription(e.target.value)}
                  rows={2}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              {replaceGameError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl">
                  {replaceGameError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReplacingGame(null)}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={replaceGameUploading}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 flex items-center gap-2"
                >
                  {replaceGameUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>Save &amp; Replace Activity</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Replace PDF Material Modal */}
      {replacingMaterial && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setReplacingMaterial(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
        >
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <RefreshCw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-gray-900">
                    Replace PDF Study Material
                  </h3>
                  <p className="text-xs text-gray-500">
                    Upload a replacement .pdf file or update document title/level.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReplacingMaterial(null)}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleModalReplaceMaterial} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Replacement PDF File (Optional)
                </label>
                <div className="border-2 border-dashed border-gray-200 hover:border-amber-400 rounded-2xl p-4 text-center transition-colors">
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) setReplaceMaterialFile(file);
                    }}
                    className="hidden"
                    id="faculty-replace-pdf-input"
                  />
                  <label htmlFor="faculty-replace-pdf-input" className="cursor-pointer block">
                    <Upload className="w-6 h-6 text-amber-500 mx-auto mb-1.5" />
                    <span className="text-xs font-bold text-gray-800 block">
                      {replaceMaterialFile ? replaceMaterialFile.name : 'Click to select new .pdf file'}
                    </span>
                    <span className="text-[11px] text-gray-400 block mt-0.5">
                      {replaceMaterialFile
                        ? `${(replaceMaterialFile.size / (1024 * 1024)).toFixed(2)} MB selected`
                        : 'Leave empty to keep existing PDF file'}
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Document Title</label>
                <input
                  type="text"
                  value={replaceMaterialTitle}
                  onChange={(e) => setReplaceMaterialTitle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">CEFR Level</label>
                  <select
                    value={replaceMaterialLevel}
                    onChange={(e) => setReplaceMaterialLevel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  >
                    <option value="A1-A2">A1-A2 Elementary</option>
                    <option value="B1-B2">B1-B2 Intermediate</option>
                    <option value="C1 Advanced">C1 Advanced</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Category</label>
                  <select
                    value={replaceMaterialCategory}
                    onChange={(e) => setReplaceMaterialCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  >
                    <option value="Speaking & Discussion">Speaking & Discussion</option>
                    <option value="Grammar Practice">Grammar Practice</option>
                    <option value="Debates & Discussions">Debates & Discussions</option>
                    <option value="Pronunciation & Phonetics">Pronunciation & Phonetics</option>
                    <option value="ESL Games & Activities">ESL Games & Activities</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Description</label>
                <textarea
                  value={replaceMaterialDescription}
                  onChange={(e) => setReplaceMaterialDescription(e.target.value)}
                  rows={2}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              {replaceMaterialError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl">
                  {replaceMaterialError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReplacingMaterial(null)}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={replaceMaterialUploading}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 flex items-center gap-2"
                >
                  {replaceMaterialUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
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
        </div>
      )}

      {/* Manage Student Fee Status & Payment History Modal */}
      {feeModalStudent && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setFeeModalStudent(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
        >
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-gray-900">
                    Fee Status &amp; Payment History
                  </h3>
                  <p className="text-xs text-gray-500">
                    {feeModalStudent.name}{' '}
                    {feeModalStudent.studentCode ? `(${feeModalStudent.studentCode})` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFeeModalStudent(null)}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Overall Status Control */}
            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-gray-800">Overall Fee Status</p>
                <p className="text-[11px] text-gray-500">
                  Visible immediately on both Student Profile and Parent Portal.
                </p>
              </div>
              <select
                value={feeDraftStatus}
                onChange={(e) =>
                  setFeeDraftStatus(e.target.value as 'Paid' | 'Unpaid' | 'Partial')
                }
                className="px-3 py-2 rounded-xl border border-indigo-200 text-xs font-bold bg-white"
              >
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Unpaid">Unpaid</option>
              </select>
            </div>

            {/* Add Installment / Payment Form */}
            <form
              onSubmit={handleAddFeeEntry}
              className="p-4 bg-indigo-50/70 rounded-2xl border border-indigo-200 space-y-3"
            >
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-950">
                Add Fee Installment / Payment Entry
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Title (e.g. Monthly Tuition - Dec 2026)"
                  value={newFeeTitle}
                  onChange={(e) => setNewFeeTitle(e.target.value)}
                  className="p-2 rounded-xl border border-indigo-200 text-xs bg-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Amount (e.g. 3500)"
                  value={newFeeAmount}
                  onChange={(e) => setNewFeeAmount(e.target.value)}
                  className="p-2 rounded-xl border border-indigo-200 text-xs bg-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newFeeEntryStatus}
                    onChange={(e) => setNewFeeEntryStatus(e.target.value as 'Paid' | 'Unpaid')}
                    className="p-2 rounded-xl border border-indigo-200 text-xs bg-white font-semibold"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Unpaid">Unpaid</option>
                  </select>
                  <select
                    value={newFeeMethod}
                    onChange={(e) => setNewFeeMethod(e.target.value)}
                    className="p-2 rounded-xl border border-indigo-200 text-xs bg-white font-semibold"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Due">Due</option>
                  </select>
                </div>
                <input
                  type="date"
                  value={newFeeDate}
                  onChange={(e) => setNewFeeDate(e.target.value)}
                  className="p-2 rounded-xl border border-indigo-200 text-xs bg-white"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Entry to History</span>
              </button>
            </form>

            {/* Existing History Entries */}
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-gray-500">
                Payment History Entries ({feeDraftHistory.length})
              </p>
              {feeDraftHistory.length === 0 ? (
                <p className="text-xs text-gray-500 p-4 rounded-xl border border-dashed text-center">
                  No fee payment entries recorded yet.
                </p>
              ) : (
                feeDraftHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 bg-gray-50 border border-gray-200 rounded-2xl flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-gray-900">{item.title}</p>
                      <p className="text-[11px] text-gray-500">
                        {item.status === 'Paid' ? 'Paid on' : 'Due'} {item.date}
                        {item.method ? ` • ${item.method}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const updated = feeDraftHistory.map((row) =>
                            row.id === item.id
                              ? { ...row, status: (row.status === 'Paid' ? 'Unpaid' : 'Paid') as 'Paid' | 'Unpaid' }
                              : row
                          );
                          setFeeDraftHistory(updated);
                        }}
                        className={`font-black px-2.5 py-1 rounded-lg text-[11px] ${
                          item.status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                        title="Click to toggle Paid / Unpaid"
                      >
                        {item.amount} ({item.status})
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFeeDraftHistory(feeDraftHistory.filter((row) => row.id !== item.id))
                        }
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                        title="Delete entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setFeeModalStudent(null)}
                className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingFeeModal}
                onClick={handleSaveFeeModal}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
              >
                {savingFeeModal ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{savingFeeModal ? 'Saving...' : 'Save Fee Status & History'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
