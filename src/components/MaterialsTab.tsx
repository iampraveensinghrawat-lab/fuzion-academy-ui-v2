'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { STUDY_MATERIALS, StudyMaterial } from '@/lib/materialsData';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { useModalEscape } from '@/lib/useModalEscape';
import { devWarn } from '@/lib/devLog';
import { FileText, Download, Eye, Search, Filter, X, Upload, CheckCircle, ExternalLink, Trash2, RefreshCw, Loader2, Lock, LogIn } from 'lucide-react';

export default function MaterialsTab() {
  const { customMaterials, addMaterial, deleteMaterial, updateMaterial, deletedMaterialIds } = useAppStore();
  const { currentUser } = useAuthStore();
  const brand = useTenantBranding();
  const isSignedIn = Boolean(currentUser);
  const activeRole = currentUser?.role;
  const isStaff = activeRole === 'teacher' || activeRole === 'admin';
  const [cloudMaterials, setCloudMaterials] = useState<StudyMaterial[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedLevel, setSelectedLevel] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingMaterial, setViewingMaterial] = useState<StudyMaterial | null>(null);

  // Replace PDF Modal State
  const [replacingMaterial, setReplacingMaterial] = useState<StudyMaterial | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceTitle, setReplaceTitle] = useState('');
  const [replaceLevel, setReplaceLevel] = useState('A1-A2');
  const [replaceCategory, setReplaceCategory] = useState('Speaking & Discussion');
  const [replaceDescription, setReplaceDescription] = useState('');
  const [replaceUploading, setReplaceUploading] = useState(false);
  const [replaceError, setReplaceError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isSignedIn) {
      setCloudMaterials([]);
      return;
    }
    // Fetch live custom study materials from Supabase cloud database
    fetch('/api/materials', { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.materials && Array.isArray(data.materials)) {
          setCloudMaterials(data.materials);
        }
      })
      .catch((err) => devWarn('Cloud materials fetch notice:', err));
  }, [isSignedIn]);

  // Quick Inline Upload Modal State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  useModalEscape(
    Boolean(viewingMaterial || replacingMaterial || isUploadModalOpen),
    () => {
      if (viewingMaterial) setViewingMaterial(null);
      else if (replacingMaterial) setReplacingMaterial(null);
      else if (isUploadModalOpen) setIsUploadModalOpen(false);
    }
  );

  // Lock background page scroll while any PDF modal is open
  useEffect(() => {
    if (!viewingMaterial && !replacingMaterial && !isUploadModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [viewingMaterial, replacingMaterial, isUploadModalOpen]);
  const [modalFile, setModalFile] = useState<File | null>(null);
  const [modalTitle, setModalTitle] = useState('');
  const [modalLevel, setModalLevel] = useState('A1-A2');
  const [modalCategory, setModalCategory] = useState('Speaking & Discussion');
  const [modalDescription, setModalDescription] = useState('');
  const [modalUploading, setModalUploading] = useState(false);
  const [modalSuccess, setModalSuccess] = useState(false);
  const [modalError, setModalError] = useState('');

  const categories = [
    'All',
    'Speaking & Discussion',
    'Grammar Practice',
    'Debates & Discussions',
    'Pronunciation & Phonetics',
    'ESL Games & Activities',
  ];

  const levels = ['All', 'A1-A2', 'B1-B2', 'C1 Advanced'];

  // Combine cloud materials, local custom materials, and initial static catalog
  const mergedCustom = [...cloudMaterials, ...(customMaterials || [])];
  const uniqueCustom = Array.from(new Map(mergedCustom.map((m) => [m.id, m])).values());
  const customIds = new Set(uniqueCustom.map((m) => m.id));
  const combinedMaterials: (StudyMaterial & { isCustom?: boolean })[] = [
    ...uniqueCustom.map((m) => ({ ...m, isCustom: true })),
    ...STUDY_MATERIALS.filter((m) => !customIds.has(m.id)),
  ].filter((m) => !(deletedMaterialIds || []).includes(m.id));

  const filteredMaterials = combinedMaterials.filter((mat) => {
    const matchesCat = selectedCategory === 'All' || mat.category === selectedCategory;
    const matchesLvl = selectedLevel === 'All' || mat.level === selectedLevel;
    const matchesSearch =
      mat.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      mat.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesLvl && matchesSearch;
  });

  const openReplaceModal = (mat: StudyMaterial) => {
    setReplacingMaterial(mat);
    setReplaceTitle(mat.title);
    setReplaceLevel(mat.level);
    setReplaceCategory(mat.category);
    setReplaceDescription(mat.description || '');
    setReplaceFile(null);
    setReplaceError('');
  };

  const handleDeleteMaterial = async (id: string, title: string) => {
    if (!window.confirm(`Are you sure you want to remove "${title}" from the materials library?`)) {
      return;
    }
    setDeletingId(id);
    try {
      await fetch(`/api/materials?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
    } catch (err: any) {
      devWarn('Delete material API notice:', err);
    } finally {
      deleteMaterial(id);
      setCloudMaterials((prev) => prev.filter((m) => m.id !== id));
      if (viewingMaterial?.id === id) {
        setViewingMaterial(null);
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

      if (replaceFile) {
        const formData = new FormData();
        formData.append('file', replaceFile);
        formData.append('title', replaceTitle.trim() || replacingMaterial.title);
        formData.append('level', replaceLevel);
        formData.append('category', replaceCategory);
        formData.append('description', replaceDescription.trim());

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
      };

      updateMaterial(replacingMaterial.id, updatedMaterial);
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
    } catch (err: any) {
      setReplaceError(err.message || 'Failed to replace PDF material');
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

    try {
      const timestamp = Date.now();
      const cleanName = modalFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const cleanTitle = modalTitle.trim() || modalFile.name.replace(/\.[^/.]+$/, '');
      const publicUrl = '';

      const formData = new FormData();
      formData.append('file', modalFile);
      formData.append('title', cleanTitle);
      formData.append('level', modalLevel);
      formData.append('category', modalCategory);
      formData.append('description', modalDescription);

      const res = await fetch('/api/materials', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      let data: any = {};
      const resText = await res.text();
      try {
        data = JSON.parse(resText);
      } catch {
        if (!res.ok) {
          throw new Error(resText.includes('Request Entity Too Large') ? 'File size exceeds serverless limits. Please ensure Supabase storage is active.' : resText);
        }
      }

      if (!res.ok) {
        throw new Error(data.error || 'Failed to save PDF material');
      }

      const createdMaterial = data.material || {
        id: `mat-upload-${timestamp}`,
        title: cleanTitle,
        fileName: cleanName,
        filePath: publicUrl,
        level: modalLevel,
        category: modalCategory,
        description: modalDescription,
        isCustom: true,
      };

      addMaterial(createdMaterial);
      setCloudMaterials((prev) => [createdMaterial, ...prev]);
      setModalSuccess(true);
      setTimeout(() => {
        setIsUploadModalOpen(false);
        setModalSuccess(false);
        setModalFile(null);
        setModalTitle('');
        setModalDescription('');
      }, 1500);
    } catch (err: any) {
      setModalError(err.message || 'Upload error');
    } finally {
      setModalUploading(false);
    }
  };

  // Always route PDF views/downloads through /api/pdf so auth & sandbox CSP headers apply
  const getPdfUrl = (filePath: string, fileName: string, isDownload = false) => {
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
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* 1. Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold fy-text-accent tracking-tight">
                {brand.name} Study Materials &amp; E-Books
              </h1>
              <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full fy-badge-accent border text-[10px] font-bold uppercase">
                120+ PDF Resources
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Curated worksheets, debate prompts, speaking cards, and phonetics drills for offline revision.
            </p>
          </div>

          {/* Search bar & Upload Action */}
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search PDF worksheets..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-[#059669]"
              />
            </div>

            {isStaff && (
              <button
                onClick={() => setIsUploadModalOpen(true)}
                className="px-3.5 py-2 fy-btn-accent rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload PDF</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-slate-100">
          <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Level:
          </span>
          {levels.map((lvl) => (
            <button
              key={lvl}
              onClick={() => setSelectedLevel(lvl)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                selectedLevel === lvl
                  ? 'fy-btn-accent shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {lvl}
            </button>
          ))}

          <span className="text-xs font-bold text-slate-500 ml-4 mr-1">Category:</span>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                selectedCategory === cat
                  ? 'fy-btn-accent shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Grid of PDF Material Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredMaterials.map((mat) => (
          <div
            key={mat.id}
            className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-emerald-300 hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                    {mat.category}
                  </span>
                  {mat.isCustom && (
                    <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669]">
                      Uploaded
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold fy-badge-accent px-2 py-0.5 rounded-full">
                  {mat.level}
                </span>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 border border-rose-100">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-sm text-slate-900 break-words line-clamp-2">{mat.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 break-words line-clamp-2 leading-relaxed">
                    {mat.description}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                onClick={() => setViewingMaterial(mat)}
                className="flex-1 py-2 px-3 fy-btn-soft font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview PDF</span>
              </button>

              {isSignedIn ? (
                <a
                  href={getPdfUrl(mat.filePath, mat.fileName, true)}
                  download={mat.fileName}
                  className="py-2 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-colors"
                  title="Download PDF"
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setViewingMaterial(mat)}
                  className="py-2 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-colors"
                  title="Sign in to download PDF"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Teacher Management: Replace & Delete */}
              {isStaff && (
                <>
                  <button
                    onClick={() => openReplaceModal(mat)}
                    className="py-2 px-2.5 bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-colors"
                    title="Replace with another PDF or update details"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Replace</span>
                  </button>

                  <button
                    onClick={() => handleDeleteMaterial(mat.id, mat.title)}
                    disabled={deletingId === mat.id}
                    className="py-2 px-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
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
          </div>
        ))}
      </div>

      {/* 3. In-Browser PDF Preview Modal (portaled above shell header & sidebar) */}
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
            aria-label={viewingMaterial.title.replace(/_/g, ' ')}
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
                  <span className="font-bold text-sm truncate">
                    {viewingMaterial.title.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {isSignedIn && (
                    <>
                      <a
                        href={getPdfUrl(viewingMaterial.filePath, viewingMaterial.fileName, false)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-opacity hover:opacity-80 whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                        title="Open in Full Browser Tab"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Open in Tab</span>
                      </a>

                      <a
                        href={getPdfUrl(viewingMaterial.filePath, viewingMaterial.fileName, true)}
                        download={viewingMaterial.fileName}
                        className="px-3 py-1.5 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm transition-opacity hover:opacity-95 whitespace-nowrap"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Download</span>
                      </a>
                    </>
                  )}

                  {isStaff && (
                    <>
                      <button
                        onClick={() => openReplaceModal(viewingMaterial)}
                        className="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Replace this PDF"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Replace</span>
                      </button>
                      <button
                        onClick={() => handleDeleteMaterial(viewingMaterial.id, viewingMaterial.title)}
                        disabled={deletingId === viewingMaterial.id}
                        className="px-3 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                        title="Delete this PDF"
                      >
                        {deletingId === viewingMaterial.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    </>
                  )}

                  <button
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

              <div className="flex-1 w-full bg-slate-900 relative flex flex-col min-h-0">
                {!isSignedIn ? (
                  <div className="flex-1 flex items-center justify-center p-6 sm:p-10 bg-gradient-to-br from-slate-900 via-[#0f1f18] to-slate-900">
                    <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-8 text-center shadow-2xl border border-slate-200 space-y-5">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center mx-auto">
                        <Lock className="w-7 h-7" />
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                          Sign in to preview &amp; download this PDF
                        </h3>
                        <div className="inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                          <span className="max-w-[200px] truncate">{viewingMaterial.title.replace(/_/g, ' ')}</span>
                          <span>&bull;</span>
                          <span>{viewingMaterial.level}</span>
                          <span>&bull;</span>
                          <span>{viewingMaterial.category}</span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed pt-1">
                          Study Library PDFs and worksheets are exclusively available to signed-in {brand.name} students, teachers, and parents.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
                        <Link
                          href="/auth/student/login"
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
                        >
                          <LogIn className="w-4 h-4" />
                          <span>Student Login</span>
                        </Link>
                        <Link
                          href="/auth"
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold transition-colors"
                        >
                          <span>All Portals (Teacher / Parent / Admin)</span>
                        </Link>
                      </div>

                      <button
                        type="button"
                        onClick={() => setViewingMaterial(null)}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-700 transition-colors"
                      >
                        Maybe Later
                      </button>
                    </div>
                  </div>
                ) : (
                  <iframe
                    src={(() => {
                      const base = getPdfUrl(viewingMaterial.filePath, viewingMaterial.fileName, false);
                      return base.includes('#') ? base : `${base}#view=FitH&navpanes=0`;
                    })()}
                    title={viewingMaterial.title.replace(/_/g, ' ')}
                    referrerPolicy="no-referrer"
                    className="w-full h-full border-0 flex-1 bg-white"
                  />
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 4. Upload PDF Modal (Faculty / Admin only) */}
      {typeof document !== 'undefined' &&
        isStaff &&
        isUploadModalOpen &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsUploadModalOpen(false);
            }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
          >
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-sm">
                  📄
                </span>
                <h3 className="font-extrabold text-base text-gray-900">
                  Upload PDF Material from Computer
                </h3>
              </div>
              <button
                onClick={() => setIsUploadModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleModalUpload} className="space-y-4">
              <div className="border-2 border-dashed border-emerald-300 rounded-2xl p-6 text-center bg-emerald-50/40">
                <Upload className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                <p className="text-xs font-bold text-gray-800">
                  {modalFile ? modalFile.name : 'Choose a .pdf worksheet from your computer'}
                </p>
                <input
                  type="file"
                  accept=".pdf"
                  required
                  className="mt-3 text-xs text-emerald-900 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-700 file:text-white hover:file:bg-emerald-800 cursor-pointer"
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
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Document Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. A1 Past Tense Dialogue Cards"
                  required
                  value={modalTitle}
                  onChange={(e) => setModalTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    CEFR Level
                  </label>
                  <select
                    value={modalLevel}
                    onChange={(e) => setModalLevel(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 text-xs bg-white font-medium"
                  >
                    <option value="A1-A2">A1-A2 Elementary</option>
                    <option value="B1-B2">B1-B2 Intermediate</option>
                    <option value="C1 Advanced">C1 Advanced</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Category
                  </label>
                  <select
                    value={modalCategory}
                    onChange={(e) => setModalCategory(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 text-xs bg-white font-medium"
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
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Brief Description
                </label>
                <input
                  type="text"
                  placeholder="e.g. Classroom activity practicing past tense..."
                  value={modalDescription}
                  onChange={(e) => setModalDescription(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-200 text-xs bg-white font-medium"
                />
              </div>

              {modalError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
                  {modalError}
                </div>
              )}

              {modalSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>PDF uploaded and published to library!</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalUploading || !modalFile}
                  className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md flex items-center gap-2 ${
                    modalUploading || !modalFile
                      ? 'bg-gray-400 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span>{modalUploading ? 'Uploading...' : 'Publish PDF'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
          document.body
        )}
      {/* 5. Replace PDF Material Modal */}
      {typeof document !== 'undefined' &&
        replacingMaterial &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setReplacingMaterial(null);
            }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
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
                    Update metadata or upload a new PDF file to replace the current one.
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

            <form onSubmit={handleModalReplace} className="space-y-4">
              {/* Optional Replacement File */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Choose Replacement PDF (Optional)
                </label>
                <div className="border-2 border-dashed border-gray-200 hover:border-amber-400 rounded-2xl p-4 text-center transition-colors">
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
                    <span className="text-xs font-bold text-gray-800 block">
                      {replaceFile ? replaceFile.name : 'Click to select new replacement .pdf'}
                    </span>
                    <span className="text-[11px] text-gray-400 block mt-0.5">
                      {replaceFile
                        ? `${(replaceFile.size / (1024 * 1024)).toFixed(2)} MB selected`
                        : 'Leave blank to keep existing file and only update title/level'}
                    </span>
                  </label>
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Document Title
                </label>
                <input
                  type="text"
                  value={replaceTitle}
                  onChange={(e) => setReplaceTitle(e.target.value)}
                  placeholder="e.g. B2 Phrasal Verbs in Action"
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  required
                />
              </div>

              {/* Level & Category */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">CEFR Level</label>
                  <select
                    value={replaceLevel}
                    onChange={(e) => setReplaceLevel(e.target.value)}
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
                    value={replaceCategory}
                    onChange={(e) => setReplaceCategory(e.target.value)}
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

              {/* Description */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Brief Description
                </label>
                <textarea
                  value={replaceDescription}
                  onChange={(e) => setReplaceDescription(e.target.value)}
                  placeholder="Summary of topics covered..."
                  rows={2}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              {replaceError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl">
                  {replaceError}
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
                  disabled={replaceUploading}
                  className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md flex items-center gap-2 ${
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
    </div>
  );
}
