'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore, StudentRecord } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useModalEscape } from '@/lib/useModalEscape';
import { getAcademyInitials, useTenantBranding } from '@/lib/useTenantBranding';
import {
  buildCertificateId,
  computeCertificateEligibility,
} from '@/lib/certificateUtils';
import ShareAchievementModal from '@/components/ShareAchievementModal';
import { X, Printer, Award, CheckCircle, Share2, Lock, CalendarClock } from 'lucide-react';

interface CertificateModalProps {
  recipientName?: string;
  recipientCefr?: string;
  studentRecord?: Partial<StudentRecord>;
}

export default function CertificateModal({
  recipientName,
  recipientCefr,
  studentRecord,
}: CertificateModalProps) {
  const { certificateModalOpen, setCertificateModalOpen, studentName, studentCefr, students } =
    useAppStore();
  const { currentUser } = useAuthStore();
  const brand = useTenantBranding();

  const [shareOpen, setShareOpen] = useState(false);
  const [liveStudent, setLiveStudent] = useState<Partial<StudentRecord> | null>(null);

  const closeCertificate = () => {
    setShareOpen(false);
    setCertificateModalOpen(false);
  };

  useEffect(() => {
    if (!certificateModalOpen) return;
    if (studentRecord) {
      setLiveStudent(studentRecord);
      return;
    }

    let active = true;
    fetch(`/api/students?t=${Date.now()}`, { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.students)) return;
        const list = data.students as Partial<StudentRecord>[];
        let matched: Partial<StudentRecord> | undefined;
        if (recipientName) {
          matched = list.find(
            (s) => s.name?.trim().toLowerCase() === recipientName.trim().toLowerCase()
          );
        }
        if (!matched && currentUser) {
          matched = list.find(
            (s) =>
              (currentUser.studentCode &&
                s.studentCode?.toUpperCase() === currentUser.studentCode.toUpperCase()) ||
              (currentUser.email && s.email?.toLowerCase() === currentUser.email.toLowerCase()) ||
              s.id === currentUser.id
          );
        }
        if (!matched && list.length === 1) {
          matched = list[0];
        }
        if (matched) setLiveStudent(matched);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [certificateModalOpen, studentRecord, recipientName, currentUser]);

  const storeStudent = useMemo(() => {
    if (studentRecord) return studentRecord;
    if (recipientName) {
      const byName = students.find(
        (s) => s.name.trim().toLowerCase() === recipientName.trim().toLowerCase()
      );
      if (byName) return byName;
    }
    if (!currentUser) return undefined;
    return students.find(
      (s) =>
        (currentUser.studentCode &&
          s.studentCode?.toUpperCase() === currentUser.studentCode.toUpperCase()) ||
        (currentUser.email && s.email?.toLowerCase() === currentUser.email.toLowerCase()) ||
        s.id === currentUser.id
    );
  }, [studentRecord, recipientName, students, currentUser]);

  const effectiveStudent = liveStudent || storeStudent;

  const displayName =
    recipientName ||
    effectiveStudent?.name ||
    (currentUser?.role === 'parent' ? studentName : currentUser?.name || studentName);
  const displayCefr =
    recipientCefr || effectiveStudent?.cefrLevel || currentUser?.cefrLevel || studentCefr;

  const eligibility = useMemo(
    () =>
      computeCertificateEligibility({
        enrolledAt: effectiveStudent?.enrolledAt ?? currentUser?.enrolledAt,
        createdDate: effectiveStudent?.createdDate ?? currentUser?.createdDate,
        courseDurationMonths:
          effectiveStudent?.courseDurationMonths ?? currentUser?.courseDurationMonths ?? 3,
        certificateReleased:
          effectiveStudent?.certificateReleased ?? currentUser?.certificateReleased ?? false,
        certificateReleasedAt:
          effectiveStudent?.certificateReleasedAt ?? currentUser?.certificateReleasedAt,
        certificateReleasedBy:
          effectiveStudent?.certificateReleasedBy ?? currentUser?.certificateReleasedBy,
      }),
    [effectiveStudent, currentUser]
  );

  const certificateId = useMemo(
    () =>
      buildCertificateId({
        academyName: brand.name,
        studentCode: effectiveStudent?.studentCode ?? currentUser?.studentCode,
        studentId: effectiveStudent?.id ?? currentUser?.id,
        enrolledAt: effectiveStudent?.enrolledAt ?? currentUser?.enrolledAt,
        createdDate: effectiveStudent?.createdDate ?? currentUser?.createdDate,
      }),
    [brand.name, effectiveStudent, currentUser]
  );

  const academyInitials = getAcademyInitials(brand.name);
  const primaryHex = brand.primaryHex || '#0F5132';
  const secondaryHex = brand.secondaryHex || '#082F1E';
  const directorName = brand.founderName?.trim() || 'Academy Director';
  const lockTooltip = `Locked until ${eligibility.unlockDateFormatted} (${eligibility.durationMonths}-Month milestone) or Teacher/Admin release`;

  useModalEscape(certificateModalOpen && !shareOpen, closeCertificate);

  if (!certificateModalOpen) return null;

  return (
    <>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) closeCertificate();
        }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in"
      >
        <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[95vh] overflow-y-auto flex flex-col">
          {/* Controls Bar */}
          <div className="p-4 bg-gray-100 border-b flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2 min-w-0">
              <Award className="w-5 h-5 shrink-0" style={{ color: primaryHex }} />
              <span className="font-bold text-gray-800 text-sm truncate">
                Official {brand.name} Verified Certificate
              </span>
              {!eligibility.isDownloadUnlocked && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-extrabold uppercase tracking-wide shrink-0">
                  <Lock className="w-3 h-3" />
                  <span>Preview Mode — Locked</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!eligibility.isDownloadUnlocked}
                title={eligibility.isDownloadUnlocked ? 'Share Certificate Card' : lockTooltip}
                onClick={() => {
                  if (eligibility.isDownloadUnlocked) setShareOpen(true);
                }}
                style={
                  eligibility.isDownloadUnlocked
                    ? { backgroundColor: primaryHex }
                    : undefined
                }
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-colors ${
                  eligibility.isDownloadUnlocked
                    ? 'text-white hover:opacity-90 cursor-pointer'
                    : 'bg-gray-200 text-gray-500 cursor-not-allowed'
                }`}
              >
                {eligibility.isDownloadUnlocked ? (
                  <Share2 className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                <span>Share Card</span>
              </button>
              <button
                type="button"
                disabled={!eligibility.isDownloadUnlocked}
                title={eligibility.isDownloadUnlocked ? 'Print / Save as PDF' : lockTooltip}
                onClick={() => {
                  if (eligibility.isDownloadUnlocked) window.print();
                }}
                style={
                  eligibility.isDownloadUnlocked
                    ? { backgroundColor: secondaryHex }
                    : undefined
                }
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-colors ${
                  eligibility.isDownloadUnlocked
                    ? 'text-white hover:opacity-90 cursor-pointer'
                    : 'bg-gray-200 text-gray-500 cursor-not-allowed'
                }`}
              >
                {eligibility.isDownloadUnlocked ? (
                  <Printer className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                <span>Print / Save as PDF</span>
              </button>
              <button
                type="button"
                onClick={closeCertificate}
                className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-500 cursor-pointer"
                aria-label="Close Certificate"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Preview Lock Banner */}
          {!eligibility.isDownloadUnlocked && (
            <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 no-print">
              <div className="flex items-start sm:items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                <p className="font-medium">
                  <strong className="font-bold">PREVIEW MODE — LOCKED:</strong>{' '}
                  Download &amp; Share unlock automatically on{' '}
                  <strong className="font-bold">{eligibility.unlockDateFormatted}</strong>{' '}
                  ({eligibility.durationMonths}-Month course completion milestone) or when your
                  Teacher / Admin releases your certificate early.
                </p>
              </div>
            </div>
          )}

          {/* Certificate Canvas */}
          <div className="p-8 sm:p-12 bg-gradient-to-br from-amber-50/40 via-white to-slate-50/40 flex items-center justify-center">
            <div
              className="w-full border-8 border-double p-8 sm:p-10 bg-white relative shadow-lg rounded-lg text-center overflow-hidden"
              style={{ borderColor: `${primaryHex}4D` }}
            >
              {/* Subtle Preview Watermark when locked */}
              {!eligibility.isDownloadUnlocked && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-0 flex items-center justify-center"
                >
                  <span className="text-3xl sm:text-5xl font-black uppercase tracking-[0.25em] text-amber-500/15 -rotate-12 border-4 border-amber-500/15 px-6 py-3 rounded-xl">
                    Preview Only
                  </span>
                </div>
              )}

              {/* Top Emblem */}
              <div className="flex justify-center mb-4 relative z-10">
                {brand.logoUrl ? (
                  <img
                    src={brand.logoUrl}
                    alt={brand.name}
                    className="w-16 h-16 rounded-full object-cover shadow-md border-2 bg-white"
                    style={{ borderColor: primaryHex }}
                  />
                ) : (
                  <div
                    className="w-16 h-16 rounded-full flex items-center justify-center text-white shadow-md text-2xl font-black"
                    style={{ backgroundColor: primaryHex }}
                  >
                    {academyInitials}
                  </div>
                )}
              </div>

              <h1
                className="text-2xl sm:text-4xl font-extrabold tracking-wide uppercase font-serif relative z-10"
                style={{ color: secondaryHex }}
              >
                {brand.name}
              </h1>
              <p
                className="text-xs uppercase tracking-widest font-semibold mt-1 relative z-10"
                style={{ color: primaryHex }}
              >
                {brand.tagline}
              </p>
              {brand.location && (
                <p className="text-[11px] text-gray-500 mt-0.5 relative z-10">{brand.location}</p>
              )}

              <div
                className="w-24 h-0.5 mx-auto my-6 relative z-10"
                style={{
                  background: `linear-gradient(90deg, transparent, ${primaryHex}, transparent)`,
                }}
              />

              <p className="text-xs sm:text-sm italic text-gray-600 font-serif relative z-10">
                This is to officially certify that
              </p>

              <h2
                className="text-2xl sm:text-4xl font-bold text-gray-900 my-3 font-serif underline decoration-wavy relative z-10"
                style={{ textDecorationColor: `${primaryHex}80` }}
              >
                {displayName}
              </h2>

              <p className="text-xs sm:text-sm text-gray-700 max-w-xl mx-auto leading-relaxed relative z-10">
                has successfully completed the comprehensive{' '}
                <span className="font-bold" style={{ color: secondaryHex }}>
                  {eligibility.durationMonths}-Month
                </span>{' '}
                training program in{' '}
                <span className="font-bold" style={{ color: secondaryHex }}>
                  Spoken English, Fluency &amp; Professional Soft Skills
                </span>{' '}
                achieving proficiency standard{' '}
                <span className="font-bold" style={{ color: primaryHex }}>
                  ({displayCefr})
                </span>{' '}
                with <span className="font-semibold text-emerald-600">Grade: Distinction</span>.
              </p>

              <div className="mt-10 pt-8 border-t border-gray-200 flex flex-wrap items-end justify-between text-left text-xs text-gray-600 gap-4 relative z-10">
                <div>
                  <p className="font-bold text-gray-900">Certificate ID: {certificateId}</p>
                  <p className="text-[11px] text-gray-500">
                    {eligibility.isDownloadUnlocked
                      ? `Issued: ${eligibility.issuedDateLabel}`
                      : `Target Unlock: ${eligibility.unlockDateFormatted}`}
                  </p>
                  <div
                    className={`flex items-center gap-1 text-[10px] mt-1 font-semibold ${
                      eligibility.isDownloadUnlocked ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  >
                    {eligibility.isDownloadUnlocked ? (
                      <>
                        <CheckCircle className="w-3 h-3" />
                        <span>Authenticated &amp; Verified</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        <span>Preview Only — Pending Completion</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <div
                    className="text-sm font-script font-serif italic mb-1"
                    style={{ color: secondaryHex }}
                  >
                    {directorName}
                  </div>
                  <div className="w-36 h-0.5 bg-gray-400 ml-auto mb-1" />
                  <p className="font-bold text-gray-800">Owner &amp; Master Trainer</p>
                  <p className="text-[10px] text-gray-500">{brand.name}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <ShareAchievementModal
        isOpen={certificateModalOpen && shareOpen && eligibility.isDownloadUnlocked}
        onClose={() => setShareOpen(false)}
        variant="certificate"
        badgeLabel="Certificate Earned"
        studentName={displayName}
        cefrLevel={displayCefr}
        certificateTitle="Spoken English, Fluency & Professional Soft Skills"
        certificateId={certificateId}
        issuedDate={eligibility.issuedDateLabel}
        gradeLabel="Grade: Distinction"
      />
    </>
  );
}
