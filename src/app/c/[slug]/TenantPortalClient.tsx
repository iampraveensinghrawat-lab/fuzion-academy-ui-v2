'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Gamepad2,
  GraduationCap,
  Loader2,
  MapPin,
  MessageCircle,
  PauseCircle,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import type { PublicAcademyProfile } from '@/lib/academiesStore';
import type { PlanFeatureDefaults } from '@/lib/saasPlatformStore';

const FALLBACK_FEATURES: PlanFeatureDefaults = {
  portal_access_enabled: true,
  ai_speaking_coach_enabled: true,
  games_library_enabled: true,
  parent_portal_enabled: true,
  online_classes_enabled: true,
  admissions_test_enabled: true,
  whatsapp_alerts_enabled: true,
  ai_crm_enabled: true,
};

interface TenantPortalClientProps {
  slug: string;
  initialAcademy?: PublicAcademyProfile | null;
  initialFeatures?: PlanFeatureDefaults | null;
}

export default function TenantPortalClient({
  slug,
  initialAcademy,
  initialFeatures,
}: TenantPortalClientProps) {
  const hasInitial = initialAcademy !== undefined;
  const [academy, setAcademy] = useState<PublicAcademyProfile | null>(
    initialAcademy ?? null
  );
  const [features, setFeatures] = useState<PlanFeatureDefaults>(
    initialFeatures ?? {
      ...FALLBACK_FEATURES,
      games_library_enabled: initialAcademy?.gamesLibraryEnabled !== false,
      whatsapp_alerts_enabled: initialAcademy?.whatsappAlertsEnabled !== false,
    }
  );
  const [loading, setLoading] = useState(!hasInitial);
  const [notFound, setNotFound] = useState(hasInitial && initialAcademy === null);
  const [upiCopied, setUpiCopied] = useState(false);

  useEffect(() => {
    if (!slug) return;
    if (hasInitial) {
      try {
        window.sessionStorage.setItem('fa_active_academy_slug', slug);
      } catch {
        // Ignore storage errors
      }
      return;
    }

    let active = true;
    setLoading(true);
    setNotFound(false);

    fetch(`/api/academies/${encodeURIComponent(slug)}?t=${Date.now()}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setNotFound(true);
          return;
        }
        const data = await res.json();
        if (data?.academy) {
          setAcademy(data.academy as PublicAcademyProfile);
          if (data.features && typeof data.features === 'object') {
            setFeatures({ ...FALLBACK_FEATURES, ...data.features });
          }
          try {
            window.sessionStorage.setItem('fa_active_academy_slug', data.academy.slug);
          } catch {
            // Ignore storage errors
          }
        } else {
          setNotFound(true);
        }
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, hasInitial]);

  useEffect(() => {
    if (!academy) return;
    if (academy.accentColor) {
      document.documentElement.dataset.accent = academy.accentColor;
    }
    if (academy.primaryHex) {
      document.documentElement.style.setProperty('--brand-primary', academy.primaryHex);
    }
    if (academy.secondaryHex) {
      document.documentElement.style.setProperty('--brand-secondary', academy.secondaryHex);
    }
    if (academy.textHex) {
      document.documentElement.style.setProperty('--brand-text', academy.textHex);
    }
  }, [academy]);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F7F6F3] text-[#141816] p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#0F5132]" />
          <p className="text-sm font-semibold text-[#5C635F]">Loading coaching portal...</p>
        </div>
      </main>
    );
  }

  if (notFound || !academy) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F7F6F3] text-[#141816] p-6">
        <div className="max-w-md w-full rounded-3xl border border-[#E6E4DD] bg-white p-8 text-center space-y-4 shadow-sm">
          <h1 className="text-xl font-extrabold">Coaching Center Not Found</h1>
          <p className="text-xs text-[#5C635F]">
            We could not find an active portal for <code className="font-mono">/c/{slug}</code>.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#141816] text-white text-xs font-bold"
          >
            Go Home
          </Link>
        </div>
      </main>
    );
  }

  if (academy.status === 'paused' || !features.portal_access_enabled) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F7F6F3] text-[#141816] p-6">
        <div className="max-w-md w-full rounded-3xl border border-amber-200 bg-white p-8 text-center space-y-4 shadow-sm">
          <PauseCircle className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-xl font-extrabold">
            {!features.portal_access_enabled
              ? 'Portal Temporarily Disabled'
              : academy.name}
          </h1>
          <p className="text-xs text-[#5C635F] leading-relaxed">
            {!features.portal_access_enabled
              ? `${academy.name}'s student portal is temporarily disabled by the platform administrator. Please contact the academy office for assistance.`
              : 'This portal is temporarily paused by the platform administrator. Please contact the academy office directly for assistance.'}
          </p>
          {academy.helpline && (
            <a
              href={`tel:${academy.helpline.replace(/\D/g, '')}`}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-amber-600 text-white text-xs font-bold"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Call {academy.helpline}</span>
            </a>
          )}
        </div>
      </main>
    );
  }

  const brand = academy.primaryHex || '#0F5132';
  const brandText = academy.textHex || '#141816';
  const gamesEnabled = features.games_library_enabled && academy.gamesLibraryEnabled;
  const whatsappAlertsEnabled =
    features.whatsapp_alerts_enabled && academy.whatsappAlertsEnabled;
  const whatsappUrl = academy.whatsappNumber
    ? `https://wa.me/${academy.whatsappNumber.replace(/\D/g, '')}`
    : '';
  const upiHref = academy.upiId
    ? `upi://pay?${new URLSearchParams({
        pa: academy.upiId,
        pn: academy.upiPayee || academy.name,
        tn: `${academy.name} Tuition Fee`,
        cu: 'INR',
      }).toString()}`
    : '';

  const handleCopyUpi = () => {
    if (!academy.upiId) return;
    navigator.clipboard
      ?.writeText(academy.upiId)
      .then(() => {
        setUpiCopied(true);
        window.setTimeout(() => setUpiCopied(false), 1800);
      })
      .catch(() => {});
  };

  return (
    <div className="min-h-screen bg-[#F7F6F3]" style={{ color: brandText }}>
      {/* White-Label Top Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#E6E4DD]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-9 h-9 rounded-xl text-white font-extrabold text-xs flex items-center justify-center shrink-0 overflow-hidden"
              style={{ backgroundColor: academy.logoUrl ? '#FFFFFF' : brand }}
            >
              {academy.logoUrl ? (
                <Image
                  src={academy.logoUrl}
                  alt={`${academy.name} logo`}
                  width={28}
                  height={28}
                  unoptimized
                  className="w-7 h-7 object-contain"
                />
              ) : (
                academy.name.slice(0, 2).toUpperCase()
              )}
            </span>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-extrabold truncate">{academy.name}</p>
              {academy.location && (
                <p className="text-[10px] text-[#5C635F] truncate hidden sm:block">
                  {academy.location}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {academy.helpline && (
              <a
                href={`tel:${academy.helpline.replace(/\D/g, '')}`}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#E6E4DD] text-xs font-bold hover:bg-[#FBFAF7]"
              >
                <Phone className="w-3.5 h-3.5" style={{ color: brand }} />
                <span>{academy.helpline}</span>
              </a>
            )}
            <Link
              href={`/auth?academy=${encodeURIComponent(academy.slug)}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white"
              style={{ backgroundColor: brand }}
            >
              <span>Portal Login</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-10">
        {/* Branded Hero */}
        <section className="rounded-3xl bg-white border border-[#E6E4DD] p-6 sm:p-10 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span
              className="px-3 py-1 rounded-full text-white"
              style={{ backgroundColor: brand }}
            >
              Official Learning Portal
            </span>
            <span className="px-3 py-1 rounded-full bg-[#F0EFEA] text-[#141816]">
              Currency: {academy.currency}
            </span>
            {gamesEnabled && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Gamepad2 className="w-3.5 h-3.5" />
                200+ ESL Games Included
              </span>
            )}
          </div>

          <div className="max-w-3xl space-y-3">
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]">
              {academy.name}
            </h1>
            <p className="text-base sm:text-lg text-[#5C635F] leading-relaxed">
              {academy.tagline}
            </p>
            {academy.founderName && (
              <p className="text-xs font-semibold text-[#5C635F]">
                Directed by <span className="text-[#141816]">{academy.founderName}</span>
                {academy.location ? ` • ${academy.location}` : ''}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {features.admissions_test_enabled && (
              <Link
                href={`/level-test?academy=${encodeURIComponent(academy.slug)}`}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs sm:text-sm font-bold text-white"
                style={{ backgroundColor: brand }}
              >
                <Sparkles className="w-4 h-4" />
                <span>Take Free English Level Test</span>
              </Link>
            )}
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs sm:text-sm font-bold border border-[#E6E4DD] bg-[#FBFAF7] hover:bg-white"
              >
                <MessageCircle className="w-4 h-4" style={{ color: brand }} />
                <span>WhatsApp Admissions</span>
              </a>
            )}
            {academy.googleBusinessUrl && (
              <a
                href={academy.googleBusinessUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-full text-xs font-bold text-[#5C635F] hover:text-[#141816]"
              >
                <MapPin className="w-4 h-4" />
                <span>Location</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </section>

        {/* Branded Portals */}
        <section
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            features.parent_portal_enabled ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          } gap-4`}
        >
          {[
            {
              title: 'Student Portal',
              desc: gamesEnabled
                ? 'Live classes, 200+ games, PDF packs, certificates & fee receipts.'
                : 'Live classes, PDF packs, certificates & fee receipts.',
              href: `/auth/student/login?academy=${encodeURIComponent(academy.slug)}`,
              Icon: GraduationCap,
            },
            {
              title: 'Teacher Portal',
              desc: whatsappAlertsEnabled
                ? 'Attendance, test marks, live classes & 1-tap WhatsApp reports.'
                : 'Attendance, test marks, homework & live class scheduling.',
              href: `/auth/teacher/login?academy=${encodeURIComponent(academy.slug)}`,
              Icon: Users,
            },
            ...(features.parent_portal_enabled
              ? [
                  {
                    title: 'Parent Portal',
                    desc: 'Read-only attendance, marks, progress & downloadable PDF fee receipts.',
                    href: `/auth/parent/login?academy=${encodeURIComponent(academy.slug)}`,
                    Icon: ShieldCheck,
                  },
                ]
              : []),
            {
              title: 'Admin Console',
              desc: `Manage ${academy.name} batches, invites, CRM leads & fees.`,
              href: `/auth/admin/login?academy=${encodeURIComponent(academy.slug)}`,
              Icon: Sparkles,
            },
          ].map(({ title, desc, href, Icon }) => (
            <Link
              key={title}
              href={href}
              className="rounded-2xl bg-white border border-[#E6E4DD] hover:border-[#141816]/30 p-5 flex flex-col justify-between gap-4 transition-all"
            >
              <div className="space-y-2.5">
                <span
                  className="w-10 h-10 rounded-xl text-white flex items-center justify-center"
                  style={{ backgroundColor: brand }}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <h2 className="text-base font-extrabold">{title}</h2>
                <p className="text-xs leading-relaxed text-[#5C635F]">{desc}</p>
              </div>
              <span
                className="inline-flex items-center gap-1 text-xs font-bold"
                style={{ color: brand }}
              >
                <span>Open Portal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          ))}
        </section>

        {/* Center's Own Payment / UPI Block (only if configured for this academy) */}
        {academy.upiId && (
          <section className="rounded-3xl bg-white border border-[#E6E4DD] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-6">
            {academy.upiQrUrl ? (
              <div className="shrink-0 rounded-2xl border border-[#E6E4DD] bg-white p-2">
                <Image
                  src={academy.upiQrUrl}
                  alt={`${academy.name} UPI QR`}
                  width={116}
                  height={132}
                  unoptimized
                  className="w-28 h-32 object-contain rounded-xl"
                />
              </div>
            ) : (
              <span
                className="w-14 h-14 rounded-2xl text-white flex items-center justify-center shrink-0"
                style={{ backgroundColor: brand }}
              >
                <QrCode className="w-7 h-7" />
              </span>
            )}

            <div className="space-y-2 min-w-0 flex-1">
              <h2 className="text-lg font-extrabold">
                Official Fee Payment — {academy.name}
              </h2>
              <p className="text-xs text-[#5C635F]">
                Payee:{' '}
                <span className="font-bold text-[#141816]">
                  {academy.upiPayee || academy.name}
                </span>{' '}
                &bull; UPI ID:{' '}
                <span className="font-mono font-bold text-[#141816] break-all">
                  {academy.upiId}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E6E4DD] bg-[#FBFAF7] text-xs font-bold cursor-pointer"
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
                {upiHref && (
                  <a
                    href={upiHref}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: brand }}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Open UPI App</span>
                  </a>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 sm:px-6 pb-10 pt-4 text-center text-xs text-[#5C635F]">
        &copy; {new Date().getFullYear()} {academy.name}. All rights reserved.
      </footer>
    </div>
  );
}
