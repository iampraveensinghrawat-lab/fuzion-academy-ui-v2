'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { Check, Copy, Download, Maximize2, Minimize2, Smartphone } from 'lucide-react';
import { useTenantBranding } from '@/lib/useTenantBranding';

export const ACADEMY_UPI_ID = (process.env.NEXT_PUBLIC_ACADEMY_UPI_ID || 'praveenthedaddy@ybl').trim();
export const ACADEMY_UPI_PAYEE = 'Praveen Singh Rawat';
export const ACADEMY_UPI_QR_PATH = '/upi-qr.jpg';

export interface AcademyUpiPaymentCardProps {
  studentName?: string;
  studentCode?: string;
  feeStatus?: 'Paid' | 'Unpaid' | 'Partial';
  compact?: boolean;
}

export default function AcademyUpiPaymentCard({
  studentName,
  studentCode,
  feeStatus,
  compact = false,
}: AcademyUpiPaymentCardProps) {
  const brand = useTenantBranding();
  const [copied, setCopied] = useState(false);
  const [qrExpanded, setQrExpanded] = useState(false);

  const activeUpiId = brand.upiId || '';
  const activePayee = brand.upiPayee || brand.name;
  const activeQrUrl = brand.upiQrUrl || '';
  const isPaid = feeStatus === 'Paid';

  const upiHref = useMemo(() => {
    if (!activeUpiId) return '';
    const params = new URLSearchParams();
    params.set('pa', activeUpiId);
    params.set('pn', activePayee);
    const noteParts = ['Fee'];
    if (studentCode) noteParts.push(studentCode);
    else if (studentName) noteParts.push(studentName);
    params.set('tn', noteParts.join(' ').slice(0, 50));
    params.set('cu', 'INR');
    return `upi://pay?${params.toString()}`;
  }, [activeUpiId, activePayee, studentCode, studentName]);

  const handleCopy = () => {
    if (!activeUpiId) return;
    navigator.clipboard
      ?.writeText(activeUpiId)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };

  if (!activeUpiId) return null;

  return (
    <div
      className={`rounded-2xl border ${compact ? 'p-4' : 'p-4 sm:p-5'} flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5`}
      style={{
        backgroundColor: 'var(--fernly-canvas)',
        borderColor: 'var(--fernly-border)',
      }}
    >
      {activeQrUrl && (
        <button
          type="button"
          onClick={() => setQrExpanded((prev) => !prev)}
          aria-label={qrExpanded ? 'Shrink UPI QR code' : 'Enlarge UPI QR code to scan'}
          title={qrExpanded ? 'Click to shrink QR' : 'Click to enlarge QR for scanning'}
          className="group relative self-start sm:self-center shrink-0 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs cursor-pointer transition-all hover:shadow-sm"
        >
          <Image
            src={activeQrUrl}
            alt={`${brand.name} UPI QR Code`}
            width={qrExpanded ? 260 : 128}
            height={qrExpanded ? 310 : 148}
            unoptimized
            className={`object-contain rounded-xl transition-all ${
              qrExpanded
                ? 'w-60 h-72 sm:w-64 sm:h-80'
                : compact
                ? 'w-24 h-28 sm:w-28 sm:h-32'
                : 'w-28 h-32 sm:w-32 sm:h-36'
            }`}
          />
          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs opacity-90 group-hover:opacity-100">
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

      <div className="min-w-0 flex-1 space-y-2 text-xs">
        <div className="space-y-1">
          <p className="font-bold text-sm sm:text-base" style={{ color: 'var(--fernly-text)' }}>
            {isPaid
              ? 'Academy Official UPI & PhonePe QR'
              : 'Pay Tuition Fees via PhonePe / UPI'}
          </p>
          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
            Payee Name:{' '}
            <span className="font-bold" style={{ color: 'var(--fernly-text)' }}>
              {activePayee}
            </span>
          </p>
          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
            UPI ID:{' '}
            <span className="font-mono font-bold break-all" style={{ color: 'var(--fernly-text)' }}>
              {activeUpiId}
            </span>
          </p>
        </div>

        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--fernly-text-muted)' }}>
          {isPaid
            ? 'Official PhonePe / UPI payment details for future tuition renewals.'
            : `Scan with PhonePe, Google Pay, or Paytm. Include ${
                studentCode
                  ? `student code ${studentCode}`
                  : studentName
                  ? `student name ${studentName}`
                  : 'the student name'
              } in the payment note${brand.helpline ? ` and share confirmation on ${brand.helpline}` : ''}.`}
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            {copied ? (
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download QR</span>
            </a>
          )}

          {!isPaid && upiHref && (
            <a
              href={upiHref}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold fy-btn-accent"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Open UPI App</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
