'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  Check,
  Copy,
  Megaphone,
  MessageCircle,
  QrCode,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { AcademyQuotaUsage } from '@/lib/quotaGuard';

interface PlatformPublicInfo {
  platformName: string;
  billingUpiId: string | null;
  billingUpiPayee: string | null;
  billingUpiQrUrl: string | null;
  supportWhatsapp: string | null;
  broadcastActive: boolean;
  broadcastMessage: string | null;
  broadcastTone: 'info' | 'success' | 'warning';
}

export default function QuotaAndBroadcastBanner() {
  const [usage, setUsage] = useState<AcademyQuotaUsage | null>(null);
  const [platform, setPlatform] = useState<PlatformPublicInfo | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/quota?t=${Date.now()}`, {
      credentials: 'include',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = await res.json().catch(() => null);
        if (!active || !data) return;
        if (data.usage) setUsage(data.usage);
        if (data.platform) setPlatform(data.platform);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const showBroadcast = Boolean(
    platform?.broadcastActive && platform?.broadcastMessage && !bannerDismissed
  );
  const showQuotaAlert = Boolean(
    usage &&
      (usage.studentsPct >= 80 ||
        usage.teachersPct >= 80 ||
        usage.studentsAtLimit ||
        usage.teachersAtLimit)
  );

  const handleCopyUpi = () => {
    if (!platform?.billingUpiId) return;
    navigator.clipboard
      ?.writeText(platform.billingUpiId)
      .then(() => {
        setCopiedUpi(true);
        window.setTimeout(() => setCopiedUpi(false), 1800);
      })
      .catch(() => {});
  };

  if (!showBroadcast && !usage) return null;

  const toneStyles =
    platform?.broadcastTone === 'warning'
      ? 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800/60 dark:text-amber-200'
      : platform?.broadcastTone === 'success'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800/60 dark:text-emerald-200'
      : 'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-950/40 dark:border-blue-800/60 dark:text-blue-200';

  const whatsappHref = platform?.supportWhatsapp
    ? `https://wa.me/${platform.supportWhatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
        `Hi! We want to upgrade the plan for ${usage?.academyName || 'our coaching center'} (currently on ${usage?.plan || 'pro'}).`
      )}`
    : '';

  return (
    <div className="space-y-3">
      {showBroadcast && (
        <div className={`rounded-2xl border px-4 py-3 text-xs flex items-start justify-between gap-3 ${toneStyles}`}>
          <div className="flex items-start gap-2.5">
            <Megaphone className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="font-semibold leading-relaxed">{platform?.broadcastMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {usage && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            usage.studentsAtLimit || usage.teachersAtLimit
              ? 'border-rose-300 bg-rose-50/80 dark:border-rose-800/60 dark:bg-rose-950/30'
              : showQuotaAlert
              ? 'border-amber-300 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/30'
              : ''
          }`}
          style={
            !showQuotaAlert
              ? {
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }
              : undefined
          }
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-extrabold" style={{ color: 'var(--fernly-text)' }}>
              {showQuotaAlert ? (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              ) : (
                <Users className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--fernly-accent-text)' }} />
              )}
              <span>Plan Usage ({usage.plan.toUpperCase()})</span>
            </span>

            <div className="flex items-center gap-2">
              <span className="tabular-nums font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                Students:{' '}
                <strong
                  className={
                    usage.studentsAtLimit
                      ? 'text-rose-600'
                      : usage.studentsAtWarning
                      ? 'text-amber-600'
                      : ''
                  }
                  style={
                    !usage.studentsAtLimit && !usage.studentsAtWarning
                      ? { color: 'var(--fernly-text)' }
                      : undefined
                  }
                >
                  {usage.studentsCurrent}/{usage.studentsLimit}
                </strong>
              </span>
              <span className="w-16 h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                <span
                  className="block h-full rounded-full transition-all"
                  style={{
                    width: `${usage.studentsPct}%`,
                    backgroundColor: usage.studentsAtLimit
                      ? '#DC2626'
                      : usage.studentsAtWarning
                      ? '#D97706'
                      : 'var(--fernly-accent)',
                  }}
                />
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="tabular-nums font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                Teachers:{' '}
                <strong
                  className={
                    usage.teachersAtLimit
                      ? 'text-rose-600'
                      : usage.teachersAtWarning
                      ? 'text-amber-600'
                      : ''
                  }
                  style={
                    !usage.teachersAtLimit && !usage.teachersAtWarning
                      ? { color: 'var(--fernly-text)' }
                      : undefined
                  }
                >
                  {usage.teachersCurrent}/{usage.teachersLimit}
                </strong>
              </span>
              <span className="w-14 h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                <span
                  className="block h-full rounded-full transition-all"
                  style={{
                    width: `${usage.teachersPct}%`,
                    backgroundColor: usage.teachersAtLimit
                      ? '#DC2626'
                      : usage.teachersAtWarning
                      ? '#D97706'
                      : 'var(--fernly-accent)',
                  }}
                />
              </span>
            </div>
          </div>

          {platform?.billingUpiId && (
            <button
              type="button"
              onClick={() => setUpgradeOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-bold text-white shrink-0 cursor-pointer hover:opacity-95"
              style={{ backgroundColor: 'var(--fernly-accent)' }}
            >
              <Sparkles className="w-3 h-3" />
              <span>{showQuotaAlert ? 'Upgrade Plan Now' : 'Billing / Upgrade'}</span>
            </button>
          )}
        </div>
      )}

      {upgradeOpen && platform && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setUpgradeOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className="max-w-md w-full rounded-3xl border p-6 shadow-2xl space-y-4"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold">
                  Upgrade Plan — {platform.platformName}
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                  Pay via PhonePe / GPay / Paytm and share the screenshot on WhatsApp for instant limit upgrade.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpgradeOpen(false)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-3 py-2">
              {platform.billingUpiQrUrl ? (
                <div className="rounded-2xl border bg-white p-2 shadow-xs" style={{ borderColor: 'var(--fernly-border)' }}>
                  <Image
                    src={platform.billingUpiQrUrl}
                    alt="Platform Billing UPI QR"
                    width={168}
                    height={196}
                    unoptimized
                    className="w-40 h-48 object-contain rounded-xl"
                  />
                </div>
              ) : (
                <QrCode className="w-12 h-12" style={{ color: 'var(--fernly-accent-text)' }} />
              )}

              <div className="text-center text-xs space-y-1">
                {platform.billingUpiPayee && (
                  <p style={{ color: 'var(--fernly-text-muted)' }}>
                    Payee: <strong style={{ color: 'var(--fernly-text)' }}>{platform.billingUpiPayee}</strong>
                  </p>
                )}
                {platform.billingUpiId && (
                  <p className="font-mono font-bold text-sm">{platform.billingUpiId}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {platform.billingUpiId && (
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  {copiedUpi ? (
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
              )}
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: '#16A34A' }}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Send Screenshot on WhatsApp</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
