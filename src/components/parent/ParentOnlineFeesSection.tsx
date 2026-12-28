'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Receipt,
  Send,
  Smartphone,
  X,
} from 'lucide-react';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { buildUpiPaymentUri, type FeeInvoiceRecord, type FeePaymentSubmissionRecord } from '@/lib/feeStore';
import { downloadFeeReceiptPdf } from '@/lib/feeReceiptPdf';

interface ParentOnlineFeesSectionProps {
  studentId?: string;
  studentName?: string;
  studentCode?: string;
  batch?: string;
}

export default function ParentOnlineFeesSection({
  studentId,
  studentName,
  studentCode,
  batch,
}: ParentOnlineFeesSectionProps) {
  const brand = useTenantBranding();
  const [invoices, setInvoices] = useState<FeeInvoiceRecord[]>([]);
  const [payments, setPayments] = useState<FeePaymentSubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [submitModalInvoice, setSubmitModalInvoice] = useState<FeeInvoiceRecord | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const ts = Date.now();
      const [invRes, payRes] = await Promise.all([
        fetch(`/api/fees/invoices?t=${ts}`, { cache: 'no-store', credentials: 'include' }),
        fetch(`/api/fees/payments?t=${ts}`, { cache: 'no-store', credentials: 'include' }),
      ]);
      if (invRes.ok) {
        const d = await invRes.json();
        if (Array.isArray(d.invoices)) setInvoices(d.invoices);
      }
      if (payRes.ok) {
        const d = await payRes.json();
        if (Array.isArray(d.payments)) setPayments(d.payments);
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!brand.features.feeCollection) return;
    loadData();
  }, [brand.features.feeCollection, loadData]);

  if (!brand.features.feeCollection) return null;

  const childInvoices = invoices.filter((inv) => {
    if (!studentId && !studentCode) return true;
    return (
      (studentId && inv.studentId === studentId) ||
      (studentCode && inv.studentCode?.toUpperCase() === studentCode.toUpperCase())
    );
  });

  const childPayments = payments.filter((p) => {
    if (!studentId && !studentCode) return true;
    return (
      (studentId && p.studentId === studentId) ||
      (studentCode && p.studentCode?.toUpperCase() === studentCode.toUpperCase())
    );
  });

  if (!loading && childInvoices.length === 0 && childPayments.length === 0) {
    return null;
  }

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitModalInvoice) return;
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const remaining = Math.max(
        1,
        Number(submitModalInvoice.amountInr) - Number(submitModalInvoice.paidAmountInr || 0)
      );
      const res = await fetch('/api/fees/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          invoiceId: submitModalInvoice.id,
          studentId: submitModalInvoice.studentId,
          amountInr: remaining,
          method: 'UPI',
          utrReference: utrInput.trim(),
          note: noteInput.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to submit payment proof.');
        return;
      }
      setSubmitModalInvoice(null);
      setUtrInput('');
      setNoteInput('');
      setSuccessMsg('Payment UTR submitted! Your academy admin will verify and issue your PDF receipt.');
      await loadData();
    } catch {
      setErrorMsg('Network error while submitting UTR.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async (p: FeePaymentSubmissionRecord) => {
    const linkedInv = p.invoiceId ? invoices.find((i) => i.id === p.invoiceId) : null;
    await downloadFeeReceiptPdf({
      receiptNumber: p.receiptNumber || p.id.slice(0, 8).toUpperCase(),
      title: linkedInv?.title || p.note || 'Tuition Fee Payment',
      amountDisplay: `₹${Number(p.amountInr).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
      date: new Date(p.verifiedAt || p.createdAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      method: p.method,
      utrReference: p.utrReference,
      status: p.status === 'verified' ? 'Paid' : p.status,
      studentName: p.studentName || studentName || 'Student',
      studentCode: p.studentCode || studentCode,
      batch,
      academyName: brand.name,
      academyTagline: brand.tagline,
      academyLocation: brand.location,
      academyHelpline: brand.helpline,
      founderName: brand.founderName,
      primaryHex: brand.primaryHex,
      logoUrl: brand.logoUrl,
    });
  };

  return (
    <div className="space-y-4">
      {successMsg && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {successMsg}
        </div>
      )}

      {childInvoices.length > 0 && (
        <div
          className="rounded-3xl border overflow-hidden shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div
            className="p-4 sm:p-5 border-b flex items-center justify-between"
            style={{ borderColor: 'var(--fernly-border)' }}
          >
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
              <h3 className="font-bold text-sm">Fee Invoices &amp; Online UPI Payment</h3>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
              {childInvoices.length} invoice{childInvoices.length > 1 ? 's' : ''}
            </span>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
            {childInvoices.map((inv) => {
              const remaining = Math.max(0, Number(inv.amountInr) - Number(inv.paidAmountInr || 0));
              const upiHref =
                brand.upiId && remaining > 0
                  ? buildUpiPaymentUri({
                      upiId: brand.upiId,
                      payeeName: brand.upiPayee || brand.name,
                      amountInr: remaining,
                      note: `${inv.studentCode || inv.studentName} ${inv.title}`,
                      currency: brand.currency || 'INR',
                    })
                  : '';

              return (
                <div
                  key={inv.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm">{inv.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          inv.status === 'paid'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : inv.status === 'pending_verification'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {inv.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p style={{ color: 'var(--fernly-text-muted)' }}>
                      Amount: <strong style={{ color: 'var(--fernly-text)' }}>₹{Number(inv.amountInr).toLocaleString('en-IN')}</strong> • Due: {inv.dueDate}
                    </p>
                  </div>

                  {inv.status !== 'paid' && inv.status !== 'pending_verification' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {upiHref && (
                        <a
                          href={upiHref}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold hover:opacity-90"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>Pay ₹{remaining.toLocaleString('en-IN')} via UPI</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitModalInvoice(inv);
                          setErrorMsg('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-white cursor-pointer hover:opacity-95"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>I Have Paid — Submit UTR</span>
                      </button>
                    </div>
                  )}

                  {inv.status === 'pending_verification' && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                      <Clock className="w-3.5 h-3.5" />
                      Awaiting Admin Verification
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {childPayments.some((p) => p.status === 'verified') && (
        <div
          className="rounded-3xl border overflow-hidden shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="p-4 sm:p-5 border-b flex items-center gap-2" style={{ borderColor: 'var(--fernly-border)' }}>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <h3 className="font-bold text-sm">Verified Auto-Receipts (PDF)</h3>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
            {childPayments
              .filter((p) => p.status === 'verified')
              .map((p) => (
                <div
                  key={p.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold" style={{ color: 'var(--fernly-accent-text)' }}>
                        {p.receiptNumber}
                      </span>
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        ₹{Number(p.amountInr).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                      {p.method}
                      {p.utrReference ? ` • UTR ${p.utrReference}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(p)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-white cursor-pointer hover:opacity-95"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Submit UTR Modal (portaled to body above sticky header/sidebar) */}
      {submitModalInvoice &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[999] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSubmitModalInvoice(null);
            }}
          >
          <form
            onSubmit={handleSubmitUtr}
            className="w-full max-w-md rounded-3xl border p-5 sm:p-6 space-y-4 shadow-xl"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Submit UPI Payment Proof</h3>
              <button
                type="button"
                onClick={() => setSubmitModalInvoice(null)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
              Invoice: <strong>{submitModalInvoice.title}</strong> (₹
              {Math.max(
                0,
                Number(submitModalInvoice.amountInr) - Number(submitModalInvoice.paidAmountInr || 0)
              ).toLocaleString('en-IN')}
              )
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">
                  12-Digit UPI UTR / Transaction Reference ID *
                </label>
                <input
                  type="text"
                  required
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value.toUpperCase())}
                  placeholder="e.g. 436218945012"
                  className="w-full px-3.5 py-2.5 rounded-xl border font-mono uppercase focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Optional Note</label>
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="e.g. Paid via PhonePe"
                  className="w-full px-3.5 py-2.5 rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                />
              </div>
            </div>
            {errorMsg && <p className="text-xs font-semibold text-rose-500">{errorMsg}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl text-white font-bold text-xs cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
              style={{ backgroundColor: 'var(--fernly-accent)' }}
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? 'Submitting...' : 'Submit for Verification'}</span>
            </button>
          </form>
        </div>,
          document.body
        )}
    </div>
  );
}
