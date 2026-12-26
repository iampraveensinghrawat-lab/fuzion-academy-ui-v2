'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import {
  Check,
  CreditCard,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { AcademyRecord } from '@/lib/academiesStore';
import type {
  PaymentBillingCycle,
  PlatformSettingsRecord,
  SubscriptionPaymentRecord,
  SubscriptionPlanRecord,
} from '@/lib/saasPlatformStore';

interface PlansBillingPanelProps {
  academies: AcademyRecord[];
  plans: SubscriptionPlanRecord[];
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string) => void;
}

interface PlanFormState {
  id?: string;
  code: string;
  name: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  maxStudents: number;
  maxTeachers: number;
  isActive: boolean;
}

const EMPTY_PLAN_FORM: PlanFormState = {
  code: '',
  name: '',
  monthlyPriceInr: 1999,
  yearlyPriceInr: 19990,
  maxStudents: 200,
  maxTeachers: 10,
  isActive: true,
};

export default function PlansBillingPanel({
  academies,
  plans,
  onRefreshAll,
  onToast,
}: PlansBillingPanelProps) {
  const [settings, setSettings] = useState<PlatformSettingsRecord | null>(null);
  const [payments, setPayments] = useState<SubscriptionPaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [planForm, setPlanForm] = useState<PlanFormState | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);

  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);

  const [payAcademyId, setPayAcademyId] = useState('');
  const [payCycle, setPayCycle] = useState<PaymentBillingCycle>('monthly');
  const [payAmount, setPayAmount] = useState('2999');
  const [payUtr, setPayUtr] = useState('');
  const [recordingPay, setRecordingPay] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settingsRes, paymentsRes] = await Promise.all([
        fetch(`/api/super-admin/platform-settings?t=${Date.now()}`, {
          credentials: 'include',
          cache: 'no-store',
        }),
        fetch(`/api/super-admin/payments?t=${Date.now()}`, {
          credentials: 'include',
          cache: 'no-store',
        }),
      ]);
      const settingsData = await settingsRes.json().catch(() => null);
      const paymentsData = await paymentsRes.json().catch(() => null);
      if (settingsRes.ok && settingsData?.settings) {
        setSettings(settingsData.settings);
      }
      if (paymentsRes.ok && Array.isArray(paymentsData?.payments)) {
        setPayments(paymentsData.payments);
      }
    } catch {
      setError('Failed to load billing settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!payAcademyId && academies.length > 0) {
      setPayAcademyId(academies[0].id);
    }
  }, [academies, payAcademyId]);

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planForm) return;
    setSavingPlan(true);
    setError(null);
    try {
      const isEditing = Boolean(planForm.id);
      const res = await fetch('/api/super-admin/plans', {
        method: isEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(planForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not save subscription plan.');
        return;
      }
      setPlanForm(null);
      await onRefreshAll();
      onToast(isEditing ? `Updated ${planForm.name}` : `Created plan ${planForm.name}`);
    } catch {
      setError('Network error saving plan.');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleDeletePlan = async (plan: SubscriptionPlanRecord) => {
    setError(null);
    try {
      const res = await fetch(
        `/api/super-admin/plans?id=${encodeURIComponent(plan.id)}`,
        { method: 'DELETE', credentials: 'include' }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not delete plan.');
        return;
      }
      await onRefreshAll();
      onToast(`Deleted plan ${plan.name}`);
    } catch {
      setError('Network error deleting plan.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    setError(null);
    try {
      const res = await fetch('/api/super-admin/platform-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(settings),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Failed to save platform settings.');
        return;
      }
      if (data?.settings) setSettings(data.settings);
      onToast('Saved Platform Billing UPI & Broadcast settings');
    } catch {
      setError('Network error saving settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleQrUpload = async (file: File | null) => {
    if (!file || !settings) return;
    setUploadingQr(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/super-admin/upload-qr', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        setError(data?.error || 'QR upload failed.');
        return;
      }
      setSettings((prev) => (prev ? { ...prev, billingUpiQrUrl: data.url } : prev));
      onToast('Uploaded new Platform QR — click Save Settings to apply.');
    } catch {
      setError('Network error uploading QR.');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payAcademyId) return;
    setRecordingPay(true);
    setError(null);
    try {
      const res = await fetch('/api/super-admin/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          academyId: payAcademyId,
          amountInr: Number(payAmount) || 0,
          billingCycle: payCycle,
          upiReference: payUtr.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not record payment.');
        return;
      }
      setPayUtr('');
      await Promise.all([loadData(), onRefreshAll()]);
      onToast('Payment recorded & subscription extended!');
    } catch {
      setError('Network error recording payment.');
    } finally {
      setRecordingPay(false);
    }
  };

  const academyNameById = new Map(academies.map((a) => [a.id, a.name]));

  if (loading && !settings) {
    return (
      <div
        className="rounded-3xl border p-12 text-center"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
          color: 'var(--fernly-text-muted)',
        }}
      >
        <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
        Loading plans &amp; billing settings...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200 px-4 py-3 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* 1. Subscription Plans */}
      <section
        className="rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xs"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              className="text-base font-extrabold flex items-center gap-2"
              style={{ color: 'var(--fernly-text)' }}
            >
              <CreditCard className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
              Subscription Plans &amp; Quotas
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
              Define monthly/yearly INR pricing and hard Student &amp; Teacher limits per tier.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPlanForm({ ...EMPTY_PLAN_FORM })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer hover:opacity-95"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Plan</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-sm font-extrabold"
                    style={{ color: 'var(--fernly-text)' }}
                  >
                    {plan.name}
                  </span>
                  <span
                    className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    {plan.code}
                  </span>
                </div>
                <p
                  className="text-2xl font-extrabold tabular-nums"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  ₹{plan.monthlyPriceInr.toLocaleString('en-IN')}
                  <span
                    className="text-xs font-semibold"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    /mo
                  </span>
                </p>
                <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                  Yearly: ₹{plan.yearlyPriceInr.toLocaleString('en-IN')}/yr
                </p>
                <div
                  className="pt-2 border-t flex items-center gap-3 text-[11px] font-semibold"
                  style={{ borderColor: 'var(--fernly-border)', color: 'var(--fernly-text)' }}
                >
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3" style={{ color: 'var(--fernly-text-muted)' }} />
                    {plan.maxStudents} stu
                  </span>
                  <span>&bull;</span>
                  <span>{plan.maxTeachers} teachers</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setPlanForm({
                      id: plan.id,
                      code: plan.code,
                      name: plan.name,
                      monthlyPriceInr: plan.monthlyPriceInr,
                      yearlyPriceInr: plan.yearlyPriceInr,
                      maxStudents: plan.maxStudents,
                      maxTeachers: plan.maxTeachers,
                      isActive: plan.isActive,
                    })
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
                {plan.code !== 'flagship' && (
                  <button
                    type="button"
                    onClick={() => handleDeletePlan(plan)}
                    aria-label={`Delete ${plan.name}`}
                    className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {planForm && (
          <form
            onSubmit={handleSavePlan}
            className="rounded-2xl border p-4 space-y-3 text-xs"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-accent)',
            }}
          >
            <div className="flex items-center justify-between">
              <p className="font-extrabold text-sm" style={{ color: 'var(--fernly-text)' }}>
                {planForm.id ? `Edit Plan: ${planForm.name}` : 'Create Custom Plan'}
              </p>
              <button
                type="button"
                onClick={() => setPlanForm(null)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold">Code *</span>
                <input
                  type="text"
                  required
                  disabled={Boolean(planForm.id)}
                  placeholder="enterprise"
                  value={planForm.code}
                  onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2 font-mono disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Name *</span>
                <input
                  type="text"
                  required
                  placeholder="Enterprise"
                  value={planForm.name}
                  onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Monthly (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={planForm.monthlyPriceInr}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, monthlyPriceInr: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl border px-3 py-2 tabular-nums"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Yearly (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={planForm.yearlyPriceInr}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, yearlyPriceInr: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl border px-3 py-2 tabular-nums"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Max Students</span>
                <input
                  type="number"
                  min={10}
                  value={planForm.maxStudents}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, maxStudents: Number(e.target.value) || 100 })
                  }
                  className="w-full rounded-xl border px-3 py-2 tabular-nums"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Max Teachers</span>
                <input
                  type="number"
                  min={1}
                  value={planForm.maxTeachers}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, maxTeachers: Number(e.target.value) || 5 })
                  }
                  className="w-full rounded-xl border px-3 py-2 tabular-nums"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPlanForm(null)}
                className="px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPlan}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                {savingPlan && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Plan</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 2. Platform Billing UPI & QR + Broadcast Banner */}
      {settings && (
        <form
          onSubmit={handleSaveSettings}
          className="grid grid-cols-1 xl:grid-cols-2 gap-4"
        >
          <div
            className="rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xs"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div>
              <h3
                className="text-sm sm:text-base font-extrabold flex items-center gap-2"
                style={{ color: 'var(--fernly-text)' }}
              >
                <QrCode className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
                Platform Billing UPI &amp; QR (SaaS Fee Collection)
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                Shown to coaching owners when their plan is near expiry or upgrading quotas.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <div className="shrink-0 space-y-2 text-center">
                <div
                  className="w-28 h-32 rounded-2xl border bg-white p-1.5 flex items-center justify-center overflow-hidden mx-auto"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  {settings.billingUpiQrUrl ? (
                    <Image
                      src={settings.billingUpiQrUrl}
                      alt="Platform Billing UPI QR"
                      width={104}
                      height={120}
                      unoptimized
                      className="w-full h-full object-contain rounded-xl"
                    />
                  ) : (
                    <QrCode className="w-8 h-8 text-slate-400" />
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold cursor-pointer hover:opacity-85">
                  {uploadingQr ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Upload className="w-3 h-3" />
                  )}
                  <span>{uploadingQr ? 'Uploading...' : 'Upload QR'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleQrUpload(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div className="flex-1 grid grid-cols-1 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-bold">Platform UPI ID</span>
                  <input
                    type="text"
                    value={settings.billingUpiId || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, billingUpiId: e.target.value })
                    }
                    placeholder="yourname@ybl"
                    className="w-full rounded-xl border px-3 py-2 font-mono"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">Payee Name</span>
                  <input
                    type="text"
                    value={settings.billingUpiPayee || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, billingUpiPayee: e.target.value })
                    }
                    className="w-full rounded-xl border px-3 py-2"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">Support WhatsApp (with country code)</span>
                  <input
                    type="text"
                    value={settings.supportWhatsapp || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, supportWhatsapp: e.target.value })
                    }
                    placeholder="919582774387"
                    className="w-full rounded-xl border px-3 py-2 font-mono"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div
            className="rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xs flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div className="space-y-3 text-xs">
              <div>
                <h3
                  className="text-sm sm:text-base font-extrabold flex items-center gap-2"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  <Megaphone className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
                  Global Broadcast Banner
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                  Push an instant announcement banner to all coaching center Admin Consoles.
                </p>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer" style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}>
                <span className="font-bold">Show Banner Across All Centers</span>
                <input
                  type="checkbox"
                  checked={settings.broadcastActive}
                  onChange={(e) =>
                    setSettings({ ...settings, broadcastActive: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#0F5132]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold">Announcement Message</span>
                <textarea
                  rows={2}
                  value={settings.broadcastMessage || ''}
                  onChange={(e) =>
                    setSettings({ ...settings, broadcastMessage: e.target.value })
                  }
                  placeholder="e.g., 4 new IELTS speaking games added to the 200+ Games Hub!"
                  className="w-full rounded-xl border px-3 py-2"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold">Banner Tone</span>
                <select
                  value={settings.broadcastTone}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      broadcastTone: e.target.value as 'info' | 'success' | 'warning',
                    })
                  }
                  className="w-full rounded-xl border px-3 py-2"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <option value="info">Info (Neutral)</option>
                  <option value="success">Success (Emerald)</option>
                  <option value="warning">Warning (Amber)</option>
                </select>
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                {savingSettings ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Save Billing &amp; Broadcast Settings</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 3. Record Payment & Ledger */}
      <section
        className="rounded-3xl border overflow-hidden shadow-2xs"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div
          className="px-5 py-4 border-b space-y-3"
          style={{ borderColor: 'var(--fernly-border)' }}
        >
          <h3 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--fernly-text)' }}>
            Record SaaS Subscription Payment &amp; Renewal Ledger
          </h3>
          <form
            onSubmit={handleRecordPayment}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs"
          >
            <select
              value={payAcademyId}
              onChange={(e) => setPayAcademyId(e.target.value)}
              className="rounded-xl border px-3 py-2"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              {academies.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              value={payCycle}
              onChange={(e) => setPayCycle(e.target.value as PaymentBillingCycle)}
              className="rounded-xl border px-3 py-2"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            >
              <option value="monthly">Monthly (+30 days)</option>
              <option value="quarterly">Quarterly (+90 days)</option>
              <option value="yearly">Yearly (+365 days)</option>
            </select>
            <input
              type="number"
              min={0}
              required
              placeholder="Amount ₹"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="rounded-xl border px-3 py-2 tabular-nums"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            />
            <input
              type="text"
              placeholder="UPI UTR / Ref (optional)"
              value={payUtr}
              onChange={(e) => setPayUtr(e.target.value)}
              className="rounded-xl border px-3 py-2 font-mono"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            />
            <button
              type="submit"
              disabled={recordingPay || !payAcademyId}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--fernly-accent)' }}
            >
              {recordingPay && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Mark Paid &amp; Extend</span>
            </button>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr
                className="border-b text-[10px] font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text-muted)',
                }}
              >
                <th className="py-2.5 px-4">Center</th>
                <th className="py-2.5 px-4">Amount</th>
                <th className="py-2.5 px-4">Cycle</th>
                <th className="py-2.5 px-4">UPI Ref</th>
                <th className="py-2.5 px-4">Valid Until</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
              {payments.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 text-center"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    No subscription payments recorded yet.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-bold">
                      {academyNameById.get(p.academyId) || p.academyId.slice(0, 8)}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums font-bold">
                      ₹{p.amountInr.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-4 capitalize">{p.billingCycle}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px]">
                      {p.upiReference || '—'}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums">
                      {new Date(p.periodEnd).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
