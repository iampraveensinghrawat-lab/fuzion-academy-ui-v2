'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { Check, Loader2, QrCode, Save, Trash2, Upload } from 'lucide-react';
import { invalidateTenantBrandCache } from '@/lib/useTenantBranding';

interface PaymentSettingsData {
  academyId: string;
  slug: string;
  name: string;
  upiId: string;
  upiPayee: string;
  upiQrUrl: string;
  feeCollectionEnabled: boolean;
}

export default function AdminPaymentSettingsCard() {
  const [settings, setSettings] = useState<PaymentSettingsData | null>(null);
  const [upiId, setUpiId] = useState('');
  const [upiPayee, setUpiPayee] = useState('');
  const [upiQrUrl, setUpiQrUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/payment-settings?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.paymentSettings) return;
        const ps = data.paymentSettings as PaymentSettingsData;
        setSettings(ps);
        setUpiId(ps.upiId || '');
        setUpiPayee(ps.upiPayee || ps.name || '');
        setUpiQrUrl(ps.upiQrUrl || '');
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!settings || !settings.feeCollectionEnabled) {
    return null;
  }

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/payment-settings/qr', {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        setStatusMsg({ type: 'err', text: data?.error || 'Failed to upload QR image.' });
        return;
      }
      setUpiQrUrl(String(data.url));
      setStatusMsg({ type: 'ok', text: 'QR uploaded — click Save UPI Settings to publish.' });
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error while uploading QR.' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/payment-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          upiId: upiId.trim(),
          upiPayee: upiPayee.trim(),
          upiQrUrl: upiQrUrl.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: data?.error || 'Failed to save UPI settings.' });
        return;
      }
      invalidateTenantBrandCache(settings.slug);
      setStatusMsg({
        type: 'ok',
        text: 'UPI & QR settings saved and live across your Parent & Student portals.',
      });
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error while saving settings.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xs"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{
              backgroundColor: 'var(--fernly-accent-soft)',
              color: 'var(--fernly-accent-text)',
            }}
          >
            <QrCode className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-bold text-base">Academy UPI &amp; QR Fee Setup</h2>
            <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
              Zero-commission direct UPI collection for {settings.name}. Parents scan this QR or pay via UPI app.
            </p>
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer hover:opacity-95 disabled:opacity-60"
          style={{ backgroundColor: 'var(--fernly-accent)' }}
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          <span>{saving ? 'Saving...' : 'Save UPI Settings'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-4 space-y-1">
          <label className="text-xs font-semibold block">Official UPI ID</label>
          <input
            type="text"
            value={upiId}
            onChange={(e) => setUpiId(e.target.value)}
            placeholder="e.g. wisdomacademy@ybl"
            className="w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono focus:outline-none"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
            }}
          />
        </div>
        <div className="md:col-span-4 space-y-1">
          <label className="text-xs font-semibold block">Payee / Account Holder Name</label>
          <input
            type="text"
            value={upiPayee}
            onChange={(e) => setUpiPayee(e.target.value)}
            placeholder="e.g. Wisdom Academy"
            className="w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
            }}
          />
        </div>
        <div className="md:col-span-4 flex items-center gap-3">
          {upiQrUrl ? (
            <div className="w-16 h-16 rounded-xl border bg-white p-1 shrink-0 overflow-hidden flex items-center justify-center">
              <Image
                src={upiQrUrl}
                alt="Academy UPI QR"
                width={56}
                height={56}
                unoptimized
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div
              className="w-16 h-16 rounded-xl border border-dashed shrink-0 flex items-center justify-center text-[10px] text-center px-1"
              style={{
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text-muted)',
              }}
            >
              No QR
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <label
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{uploading ? 'Uploading...' : 'Upload QR Image'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleQrUpload}
                className="hidden"
                disabled={uploading}
              />
            </label>
            {upiQrUrl && (
              <button
                type="button"
                onClick={() => setUpiQrUrl('')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-500 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Remove QR</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {statusMsg && (
        <p
          className={`text-xs font-semibold flex items-center gap-1.5 ${
            statusMsg.type === 'ok'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-rose-500'
          }`}
        >
          {statusMsg.type === 'ok' && <Check className="w-3.5 h-3.5" />}
          <span>{statusMsg.text}</span>
        </p>
      )}
    </form>
  );
}
