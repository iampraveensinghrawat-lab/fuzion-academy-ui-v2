'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Archive,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Loader2,
  LogOut,
  MessageCircle,
  PauseCircle,
  Phone,
  ShieldOff,
  Wrench,
} from 'lucide-react';
import type { PublicAcademyProfile } from '@/lib/academiesStore';
import { useAuthStore } from '@/lib/authStore';

type PauseReason =
  | 'paused'
  | 'portal_disabled'
  | 'subscription_expired'
  | 'service_disabled'
  | 'archived';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const SERVICE_LABELS: Record<string, string> = {
  online_classes: 'Online Classes',
  games_library: 'Games Library',
  recorded_lectures: 'Recorded Lectures',
  fee_collection: 'Fee Collection',
  ai_crm: 'AI CRM',
  parent_portal: 'Parent Portal',
  admissions_test: 'English Level Test',
  ai_speaking_coach: 'AI Speaking Coach',
};

function normalizeReason(raw: string | null): PauseReason {
  switch ((raw || '').trim().toLowerCase()) {
    case 'portal_disabled':
      return 'portal_disabled';
    case 'subscription_expired':
      return 'subscription_expired';
    case 'service_disabled':
      return 'service_disabled';
    case 'archived':
      return 'archived';
    default:
      return 'paused';
  }
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (name.trim().slice(0, 2) || 'LC').toUpperCase();
}

function getReasonCopy(
  reason: PauseReason,
  centerName: string,
  serviceLabel: string | null
): {
  badge: string;
  heading: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
} {
  switch (reason) {
    case 'portal_disabled':
      return {
        badge: 'Access Disabled',
        heading: 'Portal Access Disabled',
        description: `Student, teacher, and parent portal access for ${centerName} is currently turned off. Please contact the center office directly for assistance.`,
        icon: ShieldOff,
      };
    case 'subscription_expired':
      return {
        badge: 'Renewal Required',
        heading: 'Subscription Renewal Required',
        description: `Access to ${centerName} is temporarily on hold while the center's subscription renewal is completed. Please reach out to the center office for updates.`,
        icon: CalendarClock,
      };
    case 'service_disabled':
      return {
        badge: serviceLabel ? `${serviceLabel} Paused` : 'Service Paused',
        heading: 'Service Temporarily Paused',
        description: serviceLabel
          ? `${serviceLabel} is temporarily unavailable for ${centerName}. Other enabled portal features remain accessible.`
          : `This feature is temporarily unavailable for ${centerName}. Other enabled portal features remain accessible.`,
        icon: Wrench,
      };
    case 'archived':
      return {
        badge: 'Unavailable',
        heading: 'Portal Unavailable',
        description: `This learning portal is no longer active. Please contact the center office if you need assistance.`,
        icon: Archive,
      };
    case 'paused':
    default:
      return {
        badge: 'Temporarily Paused',
        heading: 'Portal Temporarily Paused',
        description: `${centerName} is temporarily paused right now. Please contact the center office directly for further details.`,
        icon: PauseCircle,
      };
  }
}

function PortalPausedContent() {
  const searchParams = useSearchParams();
  const slugParam = (searchParams.get('academy') || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const reason = normalizeReason(searchParams.get('reason'));
  const rawService = (searchParams.get('service') || '').trim().toLowerCase();
  const serviceLabel = rawService ? SERVICE_LABELS[rawService] || null : null;

  const [academy, setAcademy] = useState<PublicAcademyProfile | null>(null);
  const [loading, setLoading] = useState(Boolean(slugParam));
  const [signingOut, setSigningOut] = useState(false);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    if (!slugParam) {
      setAcademy(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    fetch(`/api/academies/${encodeURIComponent(slugParam)}?t=${Date.now()}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setAcademy(null);
          return;
        }
        const data = await res.json().catch(() => null);
        if (active && data?.academy) {
          setAcademy(data.academy as PublicAcademyProfile);
        }
      })
      .catch(() => {
        if (active) setAcademy(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slugParam]);

  useEffect(() => {
    if (typeof document === 'undefined' || !academy?.name) return;
    const prefix =
      reason === 'subscription_expired'
        ? 'Renewal Required'
        : reason === 'service_disabled'
          ? `${serviceLabel || 'Service'} Paused`
          : 'Portal Paused';
    document.title = `${prefix} | ${academy.name}`;
  }, [academy?.name, reason, serviceLabel]);

  const centerName = academy?.name?.trim() || 'This learning center';
  const accentHex =
    academy?.primaryHex && HEX_COLOR_RE.test(academy.primaryHex)
      ? academy.primaryHex
      : '#334155';
  const helpline = academy?.helpline?.trim() || '';
  const helplineDigits = helpline.replace(/\D/g, '');
  const helplineTel = helplineDigits ? `tel:${helplineDigits}` : '';
  const waDigits = (academy?.whatsappNumber || academy?.helpline || '').replace(/\D/g, '');
  const whatsappUrl = waDigits
    ? `https://wa.me/${waDigits.length === 10 ? `91${waDigits}` : waDigits}`
    : '';
  const canReturnToPortal = reason === 'service_disabled' && Boolean(slugParam);

  const copy = getReasonCopy(reason, centerName, serviceLabel);
  const StatusIcon = copy.icon;

  const handleSignOut = async () => {
    if (signingOut || signedOut) return;
    setSigningOut(true);
    try {
      await useAuthStore.getState().logout();
    } catch {
      try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      } catch {
        // Ignore network errors
      }
    } finally {
      setSigningOut(false);
      setSignedOut(true);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#F8F7F4] dark:bg-[#060A08] text-[#131A15] dark:text-[#E7EEE9] p-4 sm:p-6 font-sans antialiased">
      <div className="max-w-lg w-full rounded-3xl border border-[#E3E7E4] dark:border-[#243029] bg-white dark:bg-[#111714] shadow-sm overflow-hidden">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: accentHex }}
          aria-hidden="true"
        />

        <div className="p-6 sm:p-9 space-y-6 text-center">
          {/* Center identity header */}
          {loading ? (
            <div className="flex items-center justify-center gap-2 text-xs font-medium text-[#646D67] dark:text-[#9BA69F]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading center details...</span>
            </div>
          ) : academy ? (
            <div className="inline-flex items-center gap-3 max-w-full">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center overflow-hidden shrink-0 font-extrabold text-sm text-white shadow-xs"
                style={{
                  backgroundColor: academy.logoUrl ? '#FFFFFF' : accentHex,
                  border: academy.logoUrl ? '1px solid #E3E7E4' : undefined,
                }}
              >
                {academy.logoUrl ? (
                  <img
                    src={academy.logoUrl}
                    alt={academy.name}
                    className="w-full h-full object-contain p-0.5"
                  />
                ) : (
                  getInitials(academy.name)
                )}
              </div>
              <div className="text-left min-w-0">
                <p className="text-sm font-bold leading-tight truncate">{academy.name}</p>
                {academy.location && (
                  <p className="text-[11px] text-[#646D67] dark:text-[#9BA69F] truncate">
                    {academy.location}
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {/* Status icon & copy */}
          <div className="space-y-3">
            <div
              className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center border"
              style={{
                backgroundColor: `color-mix(in srgb, ${accentHex} 10%, transparent)`,
                borderColor: `color-mix(in srgb, ${accentHex} 24%, transparent)`,
                color: accentHex,
              }}
            >
              <StatusIcon className="w-7 h-7" />
            </div>

            <div>
              <span
                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border mb-2.5"
                style={{
                  backgroundColor: `color-mix(in srgb, ${accentHex} 9%, transparent)`,
                  borderColor: `color-mix(in srgb, ${accentHex} 22%, transparent)`,
                  color: accentHex,
                }}
              >
                {copy.badge}
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                {copy.heading}
              </h1>
            </div>

            <p className="text-sm text-[#646D67] dark:text-[#9BA69F] leading-relaxed max-w-md mx-auto">
              {copy.description}
            </p>
          </div>

          {/* Primary actions */}
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2.5 pt-1">
            {canReturnToPortal && (
              <Link
                href={`/c/${encodeURIComponent(slugParam)}`}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: accentHex }}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Portal</span>
              </Link>
            )}

            {helplineTel && (
              <a
                href={helplineTel}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-opacity hover:opacity-90"
                style={
                  canReturnToPortal
                    ? {
                        border: '1px solid #D5DBD7',
                        color: 'inherit',
                      }
                    : {
                        backgroundColor: accentHex,
                        color: '#FFFFFF',
                      }
                }
              >
                <Phone className="w-4 h-4" />
                <span>Call Office</span>
              </a>
            )}

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-[#D5DBD7] dark:border-[#2C3A31] bg-[#F8F7F4] dark:bg-white/5 text-xs sm:text-sm font-semibold text-[#131A15] dark:text-[#E7EEE9] hover:opacity-90 transition-opacity"
              >
                <MessageCircle className="w-4 h-4" style={{ color: accentHex }} />
                <span>WhatsApp Office</span>
              </a>
            )}
          </div>

          {helpline && (
            <p className="text-xs text-[#646D67] dark:text-[#9BA69F]">
              Office Helpline:{' '}
              <a href={helplineTel} className="font-semibold underline text-[#131A15] dark:text-[#E7EEE9]">
                {helpline}
              </a>
            </p>
          )}

          {/* Subtle sign-out control for users redirected while signed in */}
          <div className="pt-4 border-t border-[#ECEFEA] dark:border-[#1E2822] flex flex-col items-center gap-2">
            {signedOut ? (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>You have been signed out of this session.</span>
              </p>
            ) : (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#646D67] dark:text-[#9BA69F] hover:text-[#131A15] dark:hover:text-[#E7EEE9] transition-colors cursor-pointer disabled:opacity-60"
              >
                {signingOut ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogOut className="w-3.5 h-3.5" />
                )}
                <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

export default function PortalPausedPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-[#F8F7F4] dark:bg-[#060A08] text-[#131A15] dark:text-[#E7EEE9] p-6">
          <div className="flex items-center gap-2 text-sm text-[#646D67] dark:text-[#9BA69F]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading...</span>
          </div>
        </main>
      }
    >
      <PortalPausedContent />
    </Suspense>
  );
}
