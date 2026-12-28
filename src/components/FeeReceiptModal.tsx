'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import {
  X,
  Printer,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  MapPin,
  Phone,
  Copy,
  Check,
  Download,
  Smartphone,
  Receipt,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { getAcademyInitials, useTenantBranding } from '@/lib/useTenantBranding';
import { getAcademyCodePrefix } from '@/lib/academyUserIds';
import { downloadFeeReceiptPdf } from '@/lib/feeReceiptPdf';
import { FeePaymentRecord } from '@/lib/store';
import { useModalEscape } from '@/lib/useModalEscape';

export type FeeReceiptStatus = FeePaymentRecord['status'] | 'Partial' | 'Due' | 'Pending';

export interface FeeReceiptRecord {
  id: string;
  title: string;
  amount: string;
  date: string;
  method?: string;
  status: FeeReceiptStatus;
  receiptNumber?: string;
}

export interface FeeReceiptStudentInfo {
  name: string;
  studentCode?: string;
  batch?: string;
  email?: string;
  mobile?: string;
}

export interface FeeReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  receipt: FeeReceiptRecord | null;
  student: FeeReceiptStudentInfo;
  overallFeeStatus?: 'Paid' | 'Unpaid' | 'Partial';
}

export function formatReceiptNumber(
  record: FeeReceiptRecord,
  studentCode?: string,
  academyName?: string
): string {
  if (record.receiptNumber?.trim()) {
    return record.receiptNumber.trim().toUpperCase();
  }
  const prefix = getAcademyCodePrefix(academyName || 'Academy');
  const cleanId = (record.id || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = (cleanId.slice(-6) || '000001').padStart(4, '0');
  const codePart = studentCode
    ? studentCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-4)
    : prefix;
  return `${prefix}-RCP-${codePart}-${suffix}`;
}

function parseNumericAmount(amount: string): number | null {
  const cleaned = amount.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
  if (!cleaned) return null;
  const value = Number(cleaned[0]);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

function formatDisplayAmount(amount: string): string {
  const trimmed = amount.trim();
  if (!trimmed) return '—';
  if (/^[₹$€£]|^rs\.?\s|^inr\s/i.test(trimmed)) return trimmed;
  const numeric = parseNumericAmount(trimmed);
  if (numeric !== null && /^\d[\d,]*(?:\.\d{1,2})?$/.test(trimmed)) {
    return `₹${numeric.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }
  return trimmed;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitWords(n: number): string {
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one ? `${TENS[ten]} ${ONES[one]}` : TENS[ten];
}

function amountToIndianWords(amount: string): string | null {
  const numeric = parseNumericAmount(amount);
  if (numeric === null) return null;
  const whole = Math.floor(numeric);
  if (whole <= 0 || whole > 99999999) return null;

  const parts: string[] = [];
  let rem = whole;

  const crore = Math.floor(rem / 10000000);
  if (crore > 0) {
    parts.push(`${twoDigitWords(crore)} Crore`);
    rem %= 10000000;
  }

  const lakh = Math.floor(rem / 100000);
  if (lakh > 0) {
    parts.push(`${twoDigitWords(lakh)} Lakh`);
    rem %= 100000;
  }

  const thousand = Math.floor(rem / 1000);
  if (thousand > 0) {
    parts.push(`${twoDigitWords(thousand)} Thousand`);
    rem %= 1000;
  }

  const hundred = Math.floor(rem / 100);
  if (hundred > 0) {
    parts.push(`${ONES[hundred]} Hundred`);
    rem %= 100;
  }

  if (rem > 0) {
    parts.push(twoDigitWords(rem));
  }

  return `Rupees ${parts.join(' ')} Only`;
}

function getStatusMeta(status: FeeReceiptStatus) {
  if (status === 'Paid') {
    return {
      label: 'Paid',
      pillClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
      printBg: '#ECFDF5',
      printText: '#047857',
      printBorder: '#A7F3D0',
      Icon: CheckCircle2,
    };
  }
  if (status === 'Partial') {
    return {
      label: 'Partial',
      pillClass:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
      printBg: '#FFFBEB',
      printText: '#B45309',
      printBorder: '#FDE68A',
      Icon: Clock,
    };
  }
  return {
    label: status === 'Unpaid' ? 'Due / Pending' : status,
    pillClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    printBg: '#FFF1F2',
    printText: '#BE123C',
    printBorder: '#FECDD3',
    Icon: AlertCircle,
  };
}

export default function FeeReceiptModal({
  isOpen,
  onClose,
  receipt,
  student,
  overallFeeStatus,
}: FeeReceiptModalProps) {
  const [upiCopied, setUpiCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const brand = useTenantBranding();
  const activeUpiId = brand.upiId || '';
  const activePayee = brand.upiPayee || brand.name;
  const activeQrUrl = brand.upiQrUrl || '';
  const [qrExpanded, setQrExpanded] = useState(false);

  useModalEscape(isOpen, onClose);

  useEffect(() => {
    setUpiCopied(false);
    setQrExpanded(false);
  }, [receipt?.id, isOpen]);

  const receiptNumber = useMemo(
    () => (receipt ? formatReceiptNumber(receipt, student.studentCode, brand.name) : ''),
    [receipt, student.studentCode, brand.name]
  );

  const upiHref = useMemo(() => {
    if (!activeUpiId || !receipt) return '';
    const params = new URLSearchParams();
    params.set('pa', activeUpiId);
    params.set('pn', activePayee);
    params.set('tn', `${receiptNumber} ${receipt.title}`.slice(0, 50));
    params.set('cu', 'INR');
    const numeric = parseNumericAmount(receipt.amount);
    if (numeric !== null) {
      params.set('am', numeric.toFixed(2).replace(/\.00$/, ''));
    }
    return `upi://pay?${params.toString()}`;
  }, [activeUpiId, activePayee, receipt, receiptNumber]);

  const amountWords = useMemo(
    () => (receipt ? amountToIndianWords(receipt.amount) : null),
    [receipt]
  );

  if (!isOpen || !receipt || typeof document === 'undefined') return null;

  const statusMeta = getStatusMeta(receipt.status);
  const StatusIcon = statusMeta.Icon;
  const displayAmount = formatDisplayAmount(receipt.amount);
  const isPaid = receipt.status === 'Paid';

  const handleCopyUpi = () => {
    if (!activeUpiId) return;
    navigator.clipboard
      ?.writeText(activeUpiId)
      .then(() => {
        setUpiCopied(true);
        window.setTimeout(() => setUpiCopied(false), 2000);
      })
      .catch(() => {});
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadFeeReceiptPdf({
        receiptNumber,
        title: receipt.title,
        amountDisplay: displayAmount,
        amountWords,
        date: receipt.date,
        method: receipt.method || 'UPI',
        status: statusMeta.label,
        studentName: student.name,
        studentCode: student.studentCode,
        batch: student.batch,
        studentEmail: student.email,
        studentMobile: student.mobile,
        academyName: brand.name,
        academyTagline: brand.tagline,
        academyLocation: brand.location,
        academyHelpline: brand.helpline,
        founderName: brand.founderName,
        primaryHex: brand.primaryHex,
        logoUrl: brand.logoUrl,
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const modalContent = (
    <div
      id="fee-receipt-modal-portal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fee-receipt-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6 animate-fade-in"
    >
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          body > *:not(#fee-receipt-modal-portal) {
            display: none !important;
          }
          #fee-receipt-modal-portal {
            position: static !important;
            inset: auto !important;
            display: block !important;
            background: #ffffff !important;
            backdrop-filter: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            height: auto !important;
            overflow: visible !important;
          }
          #fee-receipt-modal-card {
            max-width: none !important;
            max-height: none !important;
            width: 100% !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          #fee-receipt-paper {
            background: #ffffff !important;
            color: #111827 !important;
            border: 1px solid #d1d5db !important;
            border-radius: 12px !important;
            box-shadow: none !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #fee-receipt-paper .fr-print-header {
            background: linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #082F1E) 100%) !important;
            color: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #fee-receipt-paper .fr-print-muted {
            color: #4b5563 !important;
          }
          #fee-receipt-paper .fr-print-surface {
            background: #f9fafb !important;
            border-color: #e5e7eb !important;
            color: #111827 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #fee-receipt-paper .fr-print-table-head {
            background: #f3f4f6 !important;
            color: #374151 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #fee-receipt-paper .fr-print-status {
            background: ${statusMeta.printBg} !important;
            color: ${statusMeta.printText} !important;
            border-color: ${statusMeta.printBorder} !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #fee-receipt-paper .fr-print-dark {
            color: #111827 !important;
          }
          #fee-receipt-paper .fr-print-qr {
            width: 96px !important;
            height: 112px !important;
            display: block !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #fee-receipt-modal-portal .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div
        id="fee-receipt-modal-card"
        className="w-full max-w-2xl max-h-[94vh] overflow-y-auto rounded-3xl border shadow-2xl flex flex-col"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        {/* Top Modal Controls Bar */}
        <div
          className="no-print sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--fernly-accent-soft)',
                color: 'var(--fernly-accent-text)',
              }}
            >
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="fee-receipt-modal-title" className="text-sm font-extrabold truncate">
                Official Fee Receipt
              </h2>
              <p className="text-[11px] font-mono truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                {receiptNumber}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold fy-btn-accent shadow-xs cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloadingPdf ? 'Generating...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-bold cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close fee receipt modal"
              className="p-2 rounded-full border transition-opacity hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text-muted)',
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-4 sm:p-6">
          <article
            id="fee-receipt-paper"
            className="rounded-2xl border overflow-hidden shadow-xs"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            {/* Branded Academy Header */}
            <header
              className="fr-print-header p-5 sm:p-7 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{
                background:
                  'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #082F1E) 100%)',
              }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                {brand.logoUrl ? (
                  <img
                    src={brand.logoUrl}
                    alt={`${brand.name} logo`}
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 border-white/30 bg-white shrink-0"
                  />
                ) : (
                  <span
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 border-white/30 text-white font-extrabold text-sm flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
                  >
                    {getAcademyInitials(brand.name)}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/75">
                    Official Fee Receipt
                  </p>
                  <h1 className="text-lg sm:text-xl font-extrabold tracking-tight leading-tight">
                    {brand.name}
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-white/85 mt-1">
                    {brand.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 shrink-0" />
                        {brand.location}
                      </span>
                    )}
                    {brand.helpline && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 shrink-0" />
                        {brand.helpline}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="sm:text-right shrink-0 space-y-1.5">
                <span
                  className={`fr-print-status inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${statusMeta.pillClass}`}
                >
                  <StatusIcon className="w-3.5 h-3.5" />
                  {statusMeta.label}
                </span>
                <p className="text-[11px] font-mono text-white/90 block">#{receiptNumber}</p>
              </div>
            </header>

            {/* Student & Receipt Metadata */}
            <div className="p-5 sm:p-7 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div
                  className="fr-print-surface rounded-2xl border p-4 space-y-1.5 text-xs"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <p
                    className="fr-print-muted text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    Billed To (Student)
                  </p>
                  <p className="fr-print-dark text-sm font-extrabold">{student.name}</p>
                  <div className="fr-print-muted space-y-0.5 text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    {student.studentCode && (
                      <p>
                        Student Code:{' '}
                        <span className="fr-print-dark font-mono font-bold" style={{ color: 'var(--fernly-text)' }}>
                          {student.studentCode}
                        </span>
                      </p>
                    )}
                    {student.batch && (
                      <p>
                        Batch:{' '}
                        <span className="fr-print-dark font-semibold" style={{ color: 'var(--fernly-text)' }}>
                          {student.batch}
                        </span>
                      </p>
                    )}
                    {student.mobile && <p>Mobile: {student.mobile}</p>}
                    {student.email && <p className="break-all">Email: {student.email}</p>}
                  </div>
                </div>

                <div
                  className="fr-print-surface rounded-2xl border p-4 space-y-2 text-xs"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <p
                    className="fr-print-muted text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    Receipt Summary
                  </p>
                  <div className="space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="fr-print-muted" style={{ color: 'var(--fernly-text-muted)' }}>
                        Receipt #
                      </span>
                      <span className="fr-print-dark font-mono font-bold">{receiptNumber}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="fr-print-muted" style={{ color: 'var(--fernly-text-muted)' }}>
                        {isPaid ? 'Payment Date' : 'Due Date'}
                      </span>
                      <span className="fr-print-dark font-semibold">{receipt.date || '—'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="fr-print-muted" style={{ color: 'var(--fernly-text-muted)' }}>
                        Payment Method
                      </span>
                      <span className="fr-print-dark font-semibold">
                        {receipt.method || (isPaid ? 'Recorded by Academy' : 'Pending')}
                      </span>
                    </div>
                    {overallFeeStatus && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="fr-print-muted" style={{ color: 'var(--fernly-text-muted)' }}>
                          Account Status
                        </span>
                        <span className="fr-print-dark font-semibold">{overallFeeStatus}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Line Item Table */}
              <div
                className="rounded-2xl border overflow-hidden"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr
                      className="fr-print-table-head text-[10px] font-bold uppercase tracking-wider border-b"
                      style={{
                        backgroundColor: 'var(--fernly-surface-muted)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text-muted)',
                      }}
                    >
                      <th className="py-3 px-4">Fee Description</th>
                      <th className="py-3 px-4 hidden sm:table-cell">Date</th>
                      <th className="py-3 px-4 hidden sm:table-cell">Method</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-4 px-4 align-top">
                        <p className="fr-print-dark font-bold text-sm">{receipt.title}</p>
                        <p className="fr-print-muted text-[11px] mt-0.5 sm:hidden">
                          {isPaid ? 'Paid on' : 'Due'} {receipt.date || '—'}
                          {receipt.method ? ` • ${receipt.method}` : ''}
                        </p>
                      </td>
                      <td
                        className="fr-print-muted py-4 px-4 align-top hidden sm:table-cell whitespace-nowrap"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {receipt.date || '—'}
                      </td>
                      <td
                        className="fr-print-muted py-4 px-4 align-top hidden sm:table-cell whitespace-nowrap"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {receipt.method || (isPaid ? 'Recorded' : '—')}
                      </td>
                      <td className="fr-print-dark py-4 px-4 align-top text-right font-extrabold text-sm tabular-nums whitespace-nowrap">
                        {displayAmount}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div
                  className="fr-print-surface border-t py-3.5 px-4 flex items-center justify-between gap-4"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div className="text-xs font-bold min-w-0">
                    <span className="fr-print-dark">
                      {isPaid ? 'Total Amount Received' : 'Total Amount Due'}
                    </span>
                    {amountWords && (
                      <span
                        className="fr-print-muted block text-[11px] font-normal italic mt-0.5"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {amountWords}
                      </span>
                    )}
                  </div>
                  <div className="fr-print-dark text-right text-lg font-extrabold tabular-nums whitespace-nowrap shrink-0">
                    {displayAmount}
                  </div>
                </div>
              </div>

              {/* Academy UPI Payment Block with PhonePe QR */}
              {activeUpiId && (
                <div
                  className="fr-print-surface rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
                    {activeQrUrl && (
                      <button
                        type="button"
                        onClick={() => setQrExpanded((prev) => !prev)}
                        aria-label={qrExpanded ? 'Shrink UPI QR code' : 'Enlarge UPI QR code to scan'}
                        title={qrExpanded ? 'Click to shrink QR' : 'Click to enlarge QR for scanning'}
                        className="group relative self-start sm:self-center shrink-0 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs cursor-pointer transition-all hover:shadow-sm"
                      >
                        <Image
                          src={activeQrUrl}
                          alt={`${brand.name} UPI QR Code`}
                          width={qrExpanded ? 260 : 112}
                          height={qrExpanded ? 310 : 128}
                          unoptimized
                          className={`fr-print-qr object-contain rounded-lg transition-all ${
                            qrExpanded
                              ? 'w-60 h-72 sm:w-64 sm:h-80'
                              : 'w-24 h-28 sm:w-28 sm:h-32'
                          }`}
                        />
                        <span className="no-print absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs opacity-90 group-hover:opacity-100">
                          {qrExpanded ? (
                            <>
                              <Minimize2 className="w-2.5 h-2.5" />
                              <span>Shrink</span>
                            </>
                          ) : (
                            <>
                              <Maximize2 className="w-2.5 h-2.5" />
                              <span>Zoom</span>
                            </>
                          )}
                        </span>
                      </button>
                    )}

                    <div className="min-w-0 text-xs space-y-1">
                      <p className="fr-print-dark font-bold text-sm">
                        {isPaid
                          ? 'Academy Official UPI Reference'
                          : 'Scan & Pay via PhonePe / UPI'}
                      </p>
                      <p
                        className="fr-print-muted text-[11px]"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        Payee:{' '}
                        <span className="fr-print-dark font-semibold" style={{ color: 'var(--fernly-text)' }}>
                          {activePayee}
                        </span>
                      </p>
                      <p
                        className="fr-print-muted text-[11px]"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        UPI ID:{' '}
                        <span className="fr-print-dark font-mono font-bold break-all" style={{ color: 'var(--fernly-text)' }}>
                          {activeUpiId}
                        </span>
                      </p>
                      {!isPaid ? (
                        <p
                          className="fr-print-muted text-[10px] leading-relaxed"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          Scan the QR using PhonePe, Google Pay, or Paytm. Include receipt #{receiptNumber} in your payment note{brand.helpline ? ` and share confirmation on ${brand.helpline}` : ''}.
                        </p>
                      ) : (
                        <p
                          className="fr-print-muted text-[10px]"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          Verified PhonePe / UPI account for future fee payments.
                        </p>
                      )}

                      <div className="no-print flex flex-wrap items-center gap-2 pt-1.5">
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold hover:opacity-85 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--fernly-surface)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          {upiCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy UPI ID</span>
                            </>
                          )}
                        </button>
                        {activeQrUrl && (
                          <a
                            href={activeQrUrl}
                            download={`${brand.slug}-UPI-QR.jpg`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold hover:opacity-85 cursor-pointer"
                            style={{
                              backgroundColor: 'var(--fernly-surface)',
                              borderColor: 'var(--fernly-border)',
                            }}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download QR</span>
                          </a>
                        )}
                        {!isPaid && upiHref && (
                          <a
                            href={upiHref}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold fy-btn-accent"
                          >
                            <Smartphone className="w-3.5 h-3.5" />
                            <span>Open UPI App</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Verification Footer & Signatory */}
              <div
                className="pt-4 border-t flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-xs"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-bold text-[11px]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      {isPaid
                        ? 'Verified Academy Receipt Record'
                        : 'Pending Fee Payment Advice'}
                    </span>
                  </div>
                  <p
                    className="fr-print-muted text-[10px] leading-relaxed max-w-sm"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    This is a computer-generated receipt issued by {brand.name}
                    {brand.helpline ? `. For queries, contact our helpline at ${brand.helpline}.` : '.'}
                  </p>
                </div>

                <div className="sm:text-right shrink-0">
                  <p className="fr-print-dark font-serif italic text-sm font-semibold">
                    {brand.founderName || brand.name}
                  </p>
                  <div
                    className="w-36 h-px sm:ml-auto my-1"
                    style={{ backgroundColor: 'var(--fernly-border)' }}
                  />
                  <p className="fr-print-dark font-bold text-[11px]">Authorized Signatory</p>
                  <p
                    className="fr-print-muted text-[10px]"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    {brand.founderName ? `Director • ${brand.name}` : brand.name}
                  </p>
                </div>
              </div>
            </div>
          </article>

          {/* Bottom hint (hidden in print) */}
          <p
            className="no-print text-[11px] text-center mt-3"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            Tip: In the print dialog, select &ldquo;Save as PDF&rdquo; as the destination to download a clean PDF copy.
          </p>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
