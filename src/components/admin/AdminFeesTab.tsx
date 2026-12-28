'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  IndianRupee,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import AdminPaymentSettingsCard from '@/components/admin/AdminPaymentSettingsCard';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { downloadFeeReceiptPdf } from '@/lib/feeReceiptPdf';
import type {
  FeeInvoiceRecord,
  FeePaymentMethod,
  FeePaymentSubmissionRecord,
} from '@/lib/feeStore';

interface AdminFeesTabProps {
  students: Array<{
    id: string;
    name: string;
    email?: string;
    mobile?: string;
    phone?: string;
    studentCode?: string;
    batch?: string;
  }>;
  batches: Array<{ id: string; name: string }>;
  onDataChanged?: () => void;
}

export default function AdminFeesTab({ students, batches, onDataChanged }: AdminFeesTabProps) {
  const brand = useTenantBranding();
  const [invoices, setInvoices] = useState<FeeInvoiceRecord[]>([]);
  const [payments, setPayments] = useState<FeePaymentSubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create Invoice form
  const [invStudentId, setInvStudentId] = useState('ALL_BATCH');
  const [invBatch, setInvBatch] = useState('All Batches');
  const [invTitle, setInvTitle] = useState('');
  const [invAmount, setInvAmount] = useState('');
  const [invDueDate, setInvDueDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [creatingInv, setCreatingInv] = useState(false);

  // Direct Offline/Cash Payment form
  const [directStudentId, setDirectStudentId] = useState('');
  const [directTitle, setDirectTitle] = useState('Tuition Fee Payment');
  const [directAmount, setDirectAmount] = useState('');
  const [directMethod, setDirectMethod] = useState<FeePaymentMethod>('Cash');
  const [directUtr, setDirectUtr] = useState('');
  const [recordingDirect, setRecordingDirect] = useState(false);

  const loadAll = useCallback(async () => {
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
      // keep existing state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const metrics = useMemo(() => {
    const verified = payments.filter((p) => p.status === 'verified');
    const pending = payments.filter((p) => p.status === 'pending_verification');
    const totalCollected = verified.reduce((sum, p) => sum + (Number(p.amountInr) || 0), 0);
    const totalPending = invoices
      .filter((i) => i.status !== 'paid' && i.status !== 'cancelled')
      .reduce((sum, i) => sum + Math.max(0, Number(i.amountInr) - Number(i.paidAmountInr)), 0);
    return {
      totalCollected,
      totalPending,
      pendingCount: pending.length,
      verifiedCount: verified.length,
    };
  }, [invoices, payments]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingInv(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/fees/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          studentId: invStudentId,
          batch: invStudentId === 'ALL_BATCH' ? invBatch : undefined,
          title: invTitle.trim(),
          amountInr: Number(invAmount),
          dueDate: invDueDate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Failed to create invoice.' });
        return;
      }
      setInvTitle('');
      setInvAmount('');
      setFeedback({
        type: 'ok',
        text: `Generated ${data.count || 1} fee invoice${(data.count || 1) > 1 ? 's' : ''}.`,
      });
      await loadAll();
      onDataChanged?.();
    } catch {
      setFeedback({ type: 'err', text: 'Network error while creating invoice.' });
    } finally {
      setCreatingInv(false);
    }
  };

  const handleRecordDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directStudentId) return;
    setRecordingDirect(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/fees/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          studentId: directStudentId,
          title: directTitle.trim() || 'Tuition Fee Payment',
          amountInr: Number(directAmount),
          method: directMethod,
          utrReference: directUtr.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Failed to record payment.' });
        return;
      }
      setDirectAmount('');
      setDirectUtr('');
      setFeedback({
        type: 'ok',
        text: `Payment recorded & receipt ${data.payment?.receiptNumber || ''} generated.`,
      });
      await loadAll();
      onDataChanged?.();
    } catch {
      setFeedback({ type: 'err', text: 'Network error while recording payment.' });
    } finally {
      setRecordingDirect(false);
    }
  };

  const handleVerify = async (paymentId: string, action: 'approve' | 'reject') => {
    setActionId(paymentId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/fees/payments/${encodeURIComponent(paymentId)}/verify`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || `Failed to ${action} payment.` });
        return;
      }
      setFeedback({
        type: 'ok',
        text:
          action === 'approve'
            ? `Payment verified! Receipt ${data.receiptNumber || ''} issued.`
            : 'Payment submission rejected and invoice reopened.',
      });
      await loadAll();
      onDataChanged?.();
    } catch {
      setFeedback({ type: 'err', text: 'Network error while updating payment.' });
    } finally {
      setActionId(null);
    }
  };

  const handleDeleteInvoice = async (invoiceId: string) => {
    setActionId(invoiceId);
    try {
      const res = await fetch(`/api/fees/invoices?id=${encodeURIComponent(invoiceId)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) {
        setInvoices((prev) => prev.filter((i) => i.id !== invoiceId));
      }
    } finally {
      setActionId(null);
    }
  };

  const handleDownloadPdf = async (p: FeePaymentSubmissionRecord) => {
    const matchedStudent = students.find(
      (s) => s.id === p.studentId || (p.studentCode && s.studentCode === p.studentCode)
    );
    const linkedInvoice = p.invoiceId ? invoices.find((i) => i.id === p.invoiceId) : null;
    await downloadFeeReceiptPdf({
      receiptNumber: p.receiptNumber || p.id.slice(0, 8).toUpperCase(),
      title: linkedInvoice?.title || p.note || 'Tuition Fee Payment',
      amountDisplay: `₹${Number(p.amountInr).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
      date: new Date(p.verifiedAt || p.createdAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      method: p.method,
      utrReference: p.utrReference,
      status: p.status === 'verified' ? 'Paid' : p.status,
      studentName: p.studentName,
      studentCode: p.studentCode || matchedStudent?.studentCode,
      batch: matchedStudent?.batch,
      studentEmail: matchedStudent?.email,
      studentMobile: matchedStudent?.mobile || matchedStudent?.phone,
      academyName: brand.name,
      academyTagline: brand.tagline,
      academyLocation: brand.location,
      academyHelpline: brand.helpline,
      founderName: brand.founderName,
      primaryHex: brand.primaryHex,
      logoUrl: brand.logoUrl,
    });
  };

  const pendingPayments = payments.filter((p) => p.status === 'pending_verification');
  const verifiedPayments = payments.filter((p) => p.status === 'verified');

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          {
            label: 'Total Collected',
            value: `₹${metrics.totalCollected.toLocaleString('en-IN')}`,
            sub: `${metrics.verifiedCount} verified receipts`,
          },
          {
            label: 'Pending Invoices',
            value: `₹${metrics.totalPending.toLocaleString('en-IN')}`,
            sub: `${invoices.filter((i) => i.status !== 'paid').length} open invoices`,
          },
          {
            label: 'Awaiting Verification',
            value: String(metrics.pendingCount),
            sub: 'UTR proofs to review',
          },
          {
            label: 'Auto-Receipts Issued',
            value: String(metrics.verifiedCount),
            sub: 'Sequential PDF receipts',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <p className="text-[11px] font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
              {card.label}
            </p>
            <p className="text-xl font-extrabold mt-1 tabular-nums">{card.value}</p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
              {card.sub}
            </p>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Center UPI & QR Setup */}
      <AdminPaymentSettingsCard />

      {/* Pending UTR Verification Queue */}
      <div
        className="rounded-3xl border overflow-hidden shadow-2xs"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div
          className="p-5 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--fernly-border)' }}
        >
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500" />
            <h2 className="font-bold text-base">UPI Payment Verification Queue</h2>
            {pendingPayments.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300">
                {pendingPayments.length} Pending
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--fernly-border)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {pendingPayments.length === 0 ? (
          <div className="p-8 text-center text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
            No pending UPI payment proofs waiting for review.
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
            {pendingPayments.map((p) => (
              <div
                key={p.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm">{p.studentName}</span>
                    {p.studentCode && (
                      <span
                        className="px-2 py-0.5 rounded-full font-mono text-[10px] font-bold"
                        style={{
                          backgroundColor: 'var(--fernly-accent-soft)',
                          color: 'var(--fernly-accent-text)',
                        }}
                      >
                        {p.studentCode}
                      </span>
                    )}
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                      ₹{Number(p.amountInr).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p style={{ color: 'var(--fernly-text-muted)' }}>
                    UTR / Ref:{' '}
                    <span className="font-mono font-bold" style={{ color: 'var(--fernly-text)' }}>
                      {p.utrReference || '—'}
                    </span>{' '}
                    • Submitted by {p.submittedBy || 'Portal'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={actionId === p.id}
                    onClick={() => handleVerify(p.id, 'approve')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  >
                    {actionId === p.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Approve &amp; Issue Receipt</span>
                  </button>
                  <button
                    type="button"
                    disabled={actionId === p.id}
                    onClick={() => handleVerify(p.id, 'reject')}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Invoice + Record Offline Payment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleCreateInvoice}
          className="lg:col-span-6 rounded-3xl border p-5 space-y-3.5 text-xs shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
            <h3 className="font-bold text-sm">Generate Fee Invoice</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-semibold block mb-1">Student / Scope</label>
              <select
                value={invStudentId}
                onChange={(e) => setInvStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <option value="ALL_BATCH">Entire Batch / All Students</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.studentCode ? `(${s.studentCode})` : ''}
                  </option>
                ))}
              </select>
            </div>
            {invStudentId === 'ALL_BATCH' && (
              <div>
                <label className="font-semibold block mb-1">Target Batch</label>
                <select
                  value={invBatch}
                  onChange={(e) => setInvBatch(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <option value="All Batches">All Students</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div>
            <label className="font-semibold block mb-1">Fee Title</label>
            <input
              type="text"
              required
              value={invTitle}
              onChange={(e) => setInvTitle(e.target.value)}
              placeholder="e.g. Monthly Tuition Fee — January 2027"
              className="w-full px-3 py-2 rounded-xl border focus:outline-none"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold block mb-1">Amount (₹)</label>
              <input
                type="number"
                required
                min={1}
                step="1"
                value={invAmount}
                onChange={(e) => setInvAmount(e.target.value)}
                placeholder="2500"
                className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              />
            </div>
            <div>
              <label className="font-semibold block mb-1">Due Date</label>
              <input
                type="date"
                required
                value={invDueDate}
                onChange={(e) => setInvDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={creatingInv}
            className="w-full py-2.5 rounded-xl text-white font-bold cursor-pointer hover:opacity-95 disabled:opacity-60"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            {creatingInv ? 'Creating...' : 'Create Invoice(s)'}
          </button>
        </form>

        <form
          onSubmit={handleRecordDirect}
          className="lg:col-span-6 rounded-3xl border p-5 space-y-3.5 text-xs shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex items-center gap-2">
            <IndianRupee className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
            <h3 className="font-bold text-sm">Record Direct Payment &amp; Auto-Receipt</h3>
          </div>
          <div>
            <label className="font-semibold block mb-1">Select Student</label>
            <select
              required
              value={directStudentId}
              onChange={(e) => setDirectStudentId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border focus:outline-none"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <option value="">Choose a student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.studentCode ? `(${s.studentCode})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold block mb-1">Amount Received (₹)</label>
              <input
                type="number"
                required
                min={1}
                value={directAmount}
                onChange={(e) => setDirectAmount(e.target.value)}
                placeholder="2500"
                className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              />
            </div>
            <div>
              <label className="font-semibold block mb-1">Mode</label>
              <select
                value={directMethod}
                onChange={(e) => setDirectMethod(e.target.value as FeePaymentMethod)}
                className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold block mb-1">Description</label>
              <input
                type="text"
                value={directTitle}
                onChange={(e) => setDirectTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              />
            </div>
            <div>
              <label className="font-semibold block mb-1">UTR / Ref (Optional)</label>
              <input
                type="text"
                value={directUtr}
                onChange={(e) => setDirectUtr(e.target.value.toUpperCase())}
                placeholder="12-digit UTR"
                className="w-full px-3 py-2 rounded-xl border font-mono focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={recordingDirect}
            className="w-full py-2.5 rounded-xl text-white font-bold cursor-pointer hover:opacity-95 disabled:opacity-60"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            {recordingDirect ? 'Issuing Receipt...' : 'Record Paid & Issue Receipt'}
          </button>
        </form>
      </div>

      {/* Verified Auto-Receipts Ledger */}
      <div
        className="rounded-3xl border overflow-hidden shadow-2xs"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div
          className="p-5 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--fernly-border)' }}
        >
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5" style={{ color: 'var(--fernly-accent-text)' }} />
            <h2 className="font-bold text-base">Issued Fee Receipts ({verifiedPayments.length})</h2>
          </div>
        </div>
        {verifiedPayments.length === 0 ? (
          <div className="p-8 text-center text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
            No verified receipts issued yet.
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
            {verifiedPayments.slice(0, 25).map((p) => (
              <div
                key={p.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold" style={{ color: 'var(--fernly-accent-text)' }}>
                      {p.receiptNumber}
                    </span>
                    <span className="font-bold">{p.studentName}</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                      ₹{Number(p.amountInr).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                    {p.method}
                    {p.utrReference ? ` • UTR ${p.utrReference}` : ''} • Verified{' '}
                    {new Date(p.verifiedAt || p.createdAt).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(p)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Open Invoices List */}
      {invoices.length > 0 && (
        <div
          className="rounded-3xl border overflow-hidden shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="p-5 border-b" style={{ borderColor: 'var(--fernly-border)' }}>
            <h2 className="font-bold text-base">All Generated Invoices ({invoices.length})</h2>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
            {invoices.slice(0, 25).map((inv) => (
              <div
                key={inv.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-bold">
                    {inv.studentName} — {inv.title}
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    ₹{Number(inv.amountInr).toLocaleString('en-IN')} • Due {inv.dueDate} • Status:{' '}
                    <span className="font-bold uppercase">{inv.status.replace('_', ' ')}</span>
                  </p>
                </div>
                {inv.status !== 'paid' && (
                  <button
                    type="button"
                    disabled={actionId === inv.id}
                    onClick={() => handleDeleteInvoice(inv.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/10 text-rose-500 text-[11px] font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
