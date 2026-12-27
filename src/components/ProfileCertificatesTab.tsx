'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore, FeePaymentRecord } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding } from '@/lib/useTenantBranding';
import {
  buildCertificateId,
  computeCertificateEligibility,
  CourseDurationMonths,
} from '@/lib/certificateUtils';
import ProfilePhotoPicker from '@/components/ProfilePhotoPicker';
import GoogleBusinessCard from '@/components/GoogleBusinessCard';
import FeeReceiptModal from '@/components/FeeReceiptModal';
import AcademyUpiPaymentCard from '@/components/AcademyUpiPaymentCard';
import {
  Download,
  Eye,
  Receipt,
  Edit3,
  Copy,
  Lock,
  CheckCircle2,
} from 'lucide-react';

export default function ProfileCertificatesTab() {
  const {
    studentName,
    studentBatch,
    studentCefr,
    studentAttendance,
    setCertificateModalOpen,
  } = useAppStore();
  const { currentUser } = useAuthStore();
  const brand = useTenantBranding();

  const displayName = currentUser?.name || studentName;
  const displayBatch = currentUser?.batch || studentBatch;

  const [isEditingContact, setIsEditingContact] = useState(false);
  const [phone, setPhone] = useState(currentUser?.mobile || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [feeStatus, setFeeStatus] = useState<'Paid' | 'Unpaid' | 'Partial'>('Unpaid');
  const [feeHistory, setFeeHistory] = useState<FeePaymentRecord[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<FeePaymentRecord | null>(null);
  const [liveAttendance, setLiveAttendance] = useState<number>(
    currentUser?.attendanceRate ?? studentAttendance
  );
  const [liveCefr, setLiveCefr] = useState<string>(currentUser?.cefrLevel || studentCefr);
  const [courseDurationMonths, setCourseDurationMonths] = useState<CourseDurationMonths>(
    currentUser?.courseDurationMonths ?? 3
  );
  const [enrolledAt, setEnrolledAt] = useState<string | undefined>(currentUser?.enrolledAt);
  const [certificateReleased, setCertificateReleased] = useState<boolean>(
    Boolean(currentUser?.certificateReleased)
  );
  const [certificateReleasedAt, setCertificateReleasedAt] = useState<string | undefined>(
    currentUser?.certificateReleasedAt
  );
  const [certificateReleasedBy, setCertificateReleasedBy] = useState<string | undefined>(
    currentUser?.certificateReleasedBy
  );

  useEffect(() => {
    if (currentUser?.mobile) setPhone(currentUser.mobile);
    if (currentUser?.email) setEmail(currentUser.email);
    if (currentUser?.cefrLevel) setLiveCefr(currentUser.cefrLevel);
    if (typeof currentUser?.attendanceRate === 'number') {
      setLiveAttendance(currentUser.attendanceRate);
    }
    if (currentUser?.courseDurationMonths) {
      setCourseDurationMonths(currentUser.courseDurationMonths);
    }
    if (currentUser?.enrolledAt) setEnrolledAt(currentUser.enrolledAt);
    if (typeof currentUser?.certificateReleased === 'boolean') {
      setCertificateReleased(currentUser.certificateReleased);
    }
    if (currentUser?.certificateReleasedAt) {
      setCertificateReleasedAt(currentUser.certificateReleasedAt);
    }
    if (currentUser?.certificateReleasedBy) {
      setCertificateReleasedBy(currentUser.certificateReleasedBy);
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser?.email && !currentUser?.studentCode) return;
    let active = true;

    const loadProfileFees = () => {
      fetch(`/api/students?t=${Date.now()}`, { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data || !Array.isArray(data.students)) return;
          const matched = data.students.find(
            (s: any) =>
              (currentUser?.studentCode &&
                s.studentCode?.toUpperCase() === currentUser.studentCode.toUpperCase()) ||
              (currentUser?.email && s.email?.toLowerCase() === currentUser.email.toLowerCase()) ||
              s.id === currentUser?.id
          );
          if (matched) {
            if (
              matched.feeStatus === 'Paid' ||
              matched.feeStatus === 'Partial' ||
              matched.feeStatus === 'Unpaid'
            ) {
              setFeeStatus(matched.feeStatus);
            }
            if (Array.isArray(matched.feeHistory)) {
              setFeeHistory(matched.feeHistory);
            }
            if (typeof matched.attendanceRate === 'number') {
              setLiveAttendance(matched.attendanceRate);
            }
            if (matched.cefrLevel) {
              setLiveCefr(matched.cefrLevel);
            }
            if (
              matched.courseDurationMonths === 3 ||
              matched.courseDurationMonths === 6 ||
              matched.courseDurationMonths === 12
            ) {
              setCourseDurationMonths(matched.courseDurationMonths);
            }
            if (typeof matched.enrolledAt === 'string' && matched.enrolledAt) {
              setEnrolledAt(matched.enrolledAt);
            }
            if (typeof matched.certificateReleased === 'boolean') {
              setCertificateReleased(matched.certificateReleased);
            }
            if (typeof matched.certificateReleasedAt === 'string') {
              setCertificateReleasedAt(matched.certificateReleasedAt);
            }
            if (typeof matched.certificateReleasedBy === 'string') {
              setCertificateReleasedBy(matched.certificateReleasedBy);
            }
          }
        })
        .catch(() => {});
    };

    loadProfileFees();
    const onFocus = () => loadProfileFees();
    window.addEventListener('focus', onFocus);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') loadProfileFees();
    }, 60000);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      clearInterval(interval);
    };
  }, [currentUser?.id, currentUser?.email, currentUser?.studentCode]);

  const eligibility = useMemo(
    () =>
      computeCertificateEligibility({
        enrolledAt,
        createdDate: currentUser?.createdDate,
        courseDurationMonths,
        certificateReleased,
        certificateReleasedAt,
        certificateReleasedBy,
      }),
    [
      enrolledAt,
      currentUser?.createdDate,
      courseDurationMonths,
      certificateReleased,
      certificateReleasedAt,
      certificateReleasedBy,
    ]
  );

  const certificateId = useMemo(
    () =>
      buildCertificateId({
        academyName: brand.name,
        studentCode: currentUser?.studentCode,
        studentId: currentUser?.id,
        enrolledAt,
        createdDate: currentUser?.createdDate,
      }),
    [brand.name, currentUser?.studentCode, currentUser?.id, enrolledAt, currentUser?.createdDate]
  );

  const handleToggleContactEdit = async () => {
    if (isEditingContact && currentUser) {
      await fetch('/api/students', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: currentUser.id,
          email: currentUser.email,
          mobile: phone,
        }),
      }).catch(() => {});
    }
    setIsEditingContact(!isEditingContact);
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Student Profile Card (5 Cols) */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs text-center">
          {/* Avatar Icon & Photo Upload */}
          <div className="flex flex-col items-center justify-center mb-4">
            <ProfilePhotoPicker name={displayName} size="lg" showButton />
          </div>

          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            {displayName}
          </h2>
          <p className="text-xs font-semibold fy-text-accent mt-1">
            Batch: {displayBatch}
            {brand.location ? ` (${brand.location})` : ''}
          </p>

          <div className="w-full h-px bg-slate-100 my-6" />

          {/* Details Table */}
          <div className="space-y-3.5 text-xs text-left">
            {(currentUser?.role === 'student' || currentUser?.studentCode) && (
              <div className="flex items-center justify-between">
                <span className="text-gray-500 font-medium">Student Code:</span>
                <button
                  type="button"
                  onClick={() => {
                    if (currentUser?.studentCode) {
                      navigator.clipboard?.writeText(currentUser.studentCode).catch(() => {});
                    }
                  }}
                  title="Copy Student Code"
                  className="inline-flex items-center gap-1.5 font-extrabold px-2.5 py-0.5 rounded-full fy-badge-accent border cursor-pointer"
                >
                  <span>{currentUser?.studentCode || 'Assigning...'}</span>
                  {currentUser?.studentCode && <Copy className="w-3 h-3" />}
                </button>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-gray-500 font-medium">Admission Date:</span>
              <span className="font-bold text-gray-800">
                {currentUser?.createdDate || 'Active Member'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-gray-500 font-medium">Course Duration:</span>
              <span className="font-bold text-gray-800">
                {eligibility.durationMonths} Months
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-gray-500 font-medium">CEFR Level:</span>
              <span className="font-bold text-emerald-600">{liveCefr}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-gray-500 font-medium">Attendance Rate:</span>
              <span className="font-bold text-gray-900">{liveAttendance}%</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-gray-500 font-medium">Fee Status:</span>
              <span
                className={`font-bold px-2.5 py-0.5 rounded-full ${
                  feeStatus === 'Paid'
                    ? 'text-emerald-700 bg-emerald-50'
                    : feeStatus === 'Partial'
                    ? 'text-amber-700 bg-amber-50'
                    : 'text-rose-700 bg-rose-50'
                }`}
              >
                {feeStatus}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-gray-500 font-medium">Contact Phone:</span>
              <span className="font-semibold text-gray-700">{phone || 'Not provided'}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-gray-500 font-medium">Email Address:</span>
              <span className="font-semibold text-gray-700">{email}</span>
            </div>
          </div>

          {/* Edit Contact Info button */}
          <div className="mt-8">
            <button
              onClick={handleToggleContactEdit}
              className="w-full py-2.5 px-4 rounded-xl fy-btn-accent text-xs font-bold shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditingContact ? 'Save Contact Info' : 'Edit Contact Info'}</span>
            </button>
          </div>

          {isEditingContact && (
            <div className="mt-4 p-4 fy-badge-accent rounded-2xl border text-left space-y-3 animate-fade-in text-xs">
              <div>
                <label className="font-bold fy-text-accent block mb-1">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white text-xs"
                />
              </div>
              <div>
                <label className="font-bold text-[#064E3B] block mb-1">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Earned Certificates & Fee History (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Earned Certificates Box */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-amber-500 text-lg">🌟</span>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  Earned Certificates
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setCertificateModalOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Official Certificate</span>
              </button>
            </div>

            {/* Certificate Entry */}
            <div className="bg-amber-50/40 border border-amber-200/80 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-sm text-slate-900">
                    Spoken English &amp; Fluency Course Completion
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      eligibility.isDownloadUnlocked
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {eligibility.isDownloadUnlocked ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Unlocked</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        <span>Preview Only</span>
                      </>
                    )}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Issued by {brand.name}
                  {brand.location ? `, ${brand.location}` : ''} &bull; ID: {certificateId}
                </p>
                <p className="text-[11px] text-slate-500">
                  {eligibility.isDownloadUnlocked
                    ? `${eligibility.durationMonths}-Month Course Milestone completed — ready to download & share.`
                    : `${eligibility.durationMonths}-Month Course Track • Unlocks ${eligibility.unlockDateFormatted} or on Teacher/Admin release.`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setCertificateModalOpen(true)}
                className={`px-4 py-2 font-bold text-xs rounded-xl shadow-xs whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                  eligibility.isDownloadUnlocked
                    ? 'fy-btn-accent'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                }`}
              >
                {eligibility.isDownloadUnlocked ? (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Preview (Locked)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 1.5 Google Review CTA (renders only when configured for active academy) */}
          {(brand.googleReviewUrl || brand.googleBusinessUrl) && (
            <GoogleBusinessCard variant="review-cta" />
          )}

          {/* 2. Fee Payment History Box */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base sm:text-lg font-black text-gray-900">
                  Fee Payment History
                </h2>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  feeStatus === 'Paid'
                    ? 'bg-emerald-100 text-emerald-700'
                    : feeStatus === 'Partial'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                Status: {feeStatus}
              </span>
            </div>

            <AcademyUpiPaymentCard
              studentName={displayName}
              studentCode={currentUser?.studentCode}
              feeStatus={feeStatus}
            />

            <div className="space-y-3">
              {feeHistory.length === 0 ? (
                <div className="p-4 bg-gray-50/80 border border-dashed border-gray-200 rounded-2xl text-xs text-gray-500 text-center">
                  No fee payment entries updated yet. Please contact {brand.name} faculty
                  {brand.helpline ? ` or helpline ${brand.helpline}` : ''} for receipts.
                </div>
              ) : (
                feeHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 bg-gray-50/80 border border-gray-100 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <h4 className="font-bold text-xs sm:text-sm text-gray-900">
                        {item.title}
                      </h4>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {item.status === 'Paid' ? 'Paid on' : 'Due'} {item.date}
                        {item.method ? ` • ${item.method}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span
                        className={`font-black text-xs sm:text-sm px-2.5 py-1 rounded-lg tabular-nums ${
                          item.status === 'Paid'
                            ? 'text-emerald-700 bg-emerald-50'
                            : 'text-rose-700 bg-rose-50'
                        }`}
                      >
                        {item.amount} ({item.status})
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedReceipt(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold fy-btn-soft border border-transparent cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Receipt PDF</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <FeeReceiptModal
        isOpen={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
        receipt={selectedReceipt}
        student={{
          name: displayName,
          studentCode: currentUser?.studentCode,
          batch: displayBatch,
          email: email || currentUser?.email,
          mobile: phone || currentUser?.mobile,
        }}
        overallFeeStatus={feeStatus}
      />
    </div>
  );
}
