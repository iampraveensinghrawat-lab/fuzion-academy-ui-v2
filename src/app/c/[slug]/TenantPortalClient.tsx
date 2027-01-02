'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Archive,
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarClock,
  Check,
  Copy,
  FileText,
  Gamepad2,
  GraduationCap,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  PauseCircle,
  Phone,
  QrCode,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Star,
  TrendingUp,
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
  fee_collection_enabled: true,
  recorded_lectures_enabled: false,
  shared_pdf_library_enabled: true,
  pdf_uploader_enabled: true,
  html_game_uploader_enabled: false,
  activity_planner_enabled: true,
};

interface TenantPortalClientProps {
  slug: string;
  initialAcademy?: PublicAcademyProfile | null;
  initialFeatures?: PlanFeatureDefaults | null;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (name.trim().slice(0, 2) || 'AC').toUpperCase();
}

function withSlug(path: string, slug: string): string {
  if (!slug || slug === 'fuzion-academy') return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}academy=${encodeURIComponent(slug)}`;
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
  const [publicPromos, setPublicPromos] = useState<
    Array<{ id: string; albumTitle: string; caption?: string | null; imageUrl: string; eventDate?: string }>
  >([]);
  const [lightboxPromo, setLightboxPromo] = useState<{
    id: string;
    albumTitle: string;
    caption?: string | null;
    imageUrl: string;
  } | null>(null);

  useEffect(() => {
    if (!slug) return;
    if (hasInitial) {
      if (initialAcademy?.slug) {
        try {
          window.sessionStorage.setItem('fa_active_academy_slug', initialAcademy.slug);
        } catch {
          // Ignore storage errors
        }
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
  }, [slug, hasInitial, initialAcademy?.slug]);

  useEffect(() => {
    if (!academy?.slug || features.activity_planner_enabled === false) {
      setPublicPromos([]);
      return;
    }
    let active = true;
    fetch(`/api/gallery?publicSlug=${encodeURIComponent(academy.slug)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const data = await res.json().catch(() => null);
        if (active && Array.isArray(data?.items)) {
          setPublicPromos(data.items);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [academy?.slug, features.activity_planner_enabled]);

  useEffect(() => {
    if (!academy) return;
    const root = document.documentElement;
    if (academy.accentColor) {
      root.dataset.accent = academy.accentColor;
    }
    const primary = academy.primaryHex || '#0F5132';
    const secondary = academy.secondaryHex || '#082F1E';
    const text = academy.textHex || '#141816';
    root.style.setProperty('--brand-primary', primary);
    root.style.setProperty('--brand-secondary', secondary);
    root.style.setProperty('--brand-text', text);
    root.style.setProperty('--accent', primary);
    root.style.setProperty('--accent-dark', secondary);
    root.style.setProperty('--accent-soft', `color-mix(in srgb, ${primary} 12%, transparent)`);
  }, [academy]);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F8F7F4] dark:bg-[#060A08] text-[#131A15] dark:text-[#E7EEE9] p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#0F5132]" />
          <p className="text-sm font-semibold text-[#5C635F]">Loading coaching portal...</p>
        </div>
      </main>
    );
  }

  if (notFound || !academy) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F8F7F4] dark:bg-[#060A08] text-[#131A15] dark:text-[#E7EEE9] p-6">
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

  const graceDays =
    typeof academy.gracePeriodDays === 'number' &&
    Number.isFinite(academy.gracePeriodDays) &&
    academy.gracePeriodDays >= 0
      ? academy.gracePeriodDays
      : 5;
  const parsedEnd = academy.subscriptionEndsAt
    ? Date.parse(academy.subscriptionEndsAt)
    : NaN;
  const isSubscriptionExpired =
    Number.isFinite(parsedEnd) &&
    Date.now() > parsedEnd + graceDays * 86_400_000;

  const suspensionReason:
    | 'archived'
    | 'paused'
    | 'portal_disabled'
    | 'subscription_expired'
    | null = academy.deletedAt
    ? 'archived'
    : academy.status === 'paused'
      ? 'paused'
      : !features.portal_access_enabled
        ? 'portal_disabled'
        : isSubscriptionExpired
          ? 'subscription_expired'
          : null;

  if (suspensionReason) {
    const accentHex = academy.primaryHex || '#334155';
    const pausedHelplineTel = academy.helpline
      ? `tel:${academy.helpline.replace(/\D/g, '')}`
      : '';
    const pausedWaDigits = (academy.whatsappNumber || academy.helpline || '').replace(
      /\D/g,
      ''
    );
    const pausedWhatsappUrl = pausedWaDigits
      ? `https://wa.me/${pausedWaDigits.length === 10 ? `91${pausedWaDigits}` : pausedWaDigits}`
      : '';

    const statusMeta =
      suspensionReason === 'portal_disabled'
        ? {
            badge: 'Access Disabled',
            heading: 'Portal Access Disabled',
            description: `Student, teacher, and parent portal access for ${academy.name} is currently turned off. Please contact the center office directly for assistance.`,
            Icon: ShieldOff,
          }
        : suspensionReason === 'subscription_expired'
          ? {
              badge: 'Renewal Required',
              heading: 'Subscription Renewal Required',
              description: `Access to ${academy.name} is temporarily on hold while the center's subscription renewal is completed. Please reach out to the center office for updates.`,
              Icon: CalendarClock,
            }
          : suspensionReason === 'archived'
            ? {
                badge: 'Unavailable',
                heading: 'Portal Unavailable',
                description:
                  'This learning portal is no longer active. Please contact the center office if you need assistance.',
                Icon: Archive,
              }
            : {
                badge: 'Temporarily Paused',
                heading: 'Portal Temporarily Paused',
                description: `${academy.name} is temporarily paused right now. Please contact the center office directly for further details.`,
                Icon: PauseCircle,
              };
    const StatusIcon = statusMeta.Icon;

    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F8F7F4] dark:bg-[#060A08] text-[#131A15] dark:text-[#E7EEE9] p-4 sm:p-6 font-sans antialiased">
        <div className="max-w-lg w-full rounded-3xl border border-[#E3E7E4] dark:border-[#243029] bg-white dark:bg-[#111714] shadow-sm overflow-hidden">
          <div className="h-1.5 w-full" style={{ backgroundColor: accentHex }} aria-hidden="true" />
          <div className="p-6 sm:p-9 space-y-6 text-center">
            <div className="inline-flex items-center gap-3 max-w-full">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center overflow-hidden shrink-0 font-extrabold text-sm text-white shadow-xs"
                style={{
                  backgroundColor: academy.logoUrl ? '#FFFFFF' : accentHex,
                  border: academy.logoUrl ? '1px solid #E3E7E4' : undefined,
                }}
              >
                {academy.logoUrl ? (
                  <Image
                    src={academy.logoUrl}
                    alt={academy.name}
                    width={44}
                    height={44}
                    unoptimized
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
                  {statusMeta.badge}
                </span>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  {statusMeta.heading}
                </h1>
              </div>

              <p className="text-sm text-[#646D67] dark:text-[#9BA69F] leading-relaxed max-w-md mx-auto">
                {statusMeta.description}
              </p>
            </div>

            {(pausedHelplineTel || pausedWhatsappUrl) && (
              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2.5 pt-1">
                {pausedHelplineTel && (
                  <a
                    href={pausedHelplineTel}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: accentHex }}
                  >
                    <Phone className="w-4 h-4" />
                    <span>Call Office</span>
                  </a>
                )}
                {pausedWhatsappUrl && (
                  <a
                    href={pausedWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-[#D5DBD7] dark:border-[#2C3A31] bg-[#F8F7F4] dark:bg-white/5 text-xs sm:text-sm font-semibold text-[#131A15] dark:text-[#E7EEE9] hover:opacity-90 transition-opacity"
                  >
                    <MessageCircle className="w-4 h-4" style={{ color: accentHex }} />
                    <span>WhatsApp Office</span>
                  </a>
                )}
              </div>
            )}

            {academy.helpline && (
              <p className="text-xs text-[#646D67] dark:text-[#9BA69F]">
                Office Helpline:{' '}
                <a
                  href={pausedHelplineTel}
                  className="font-semibold underline text-[#131A15] dark:text-[#E7EEE9]"
                >
                  {academy.helpline}
                </a>
              </p>
            )}
          </div>
        </div>
      </main>
    );
  }

  const brand = academy.primaryHex || '#0F5132';
  const brandDark = academy.secondaryHex || '#082F1E';
  const brandText = academy.textHex || '#131A15';
  const softBg = `color-mix(in srgb, ${brand} 12%, transparent)`;
  const borderAccent = `color-mix(in srgb, ${brand} 40%, transparent)`;
  const gamesEnabled = features.games_library_enabled && academy.gamesLibraryEnabled;
  const whatsappUrl = academy.whatsappNumber
    ? `https://wa.me/${academy.whatsappNumber.replace(/\D/g, '')}`
    : '';
  const helplineTel = academy.helpline
    ? `tel:${academy.helpline.replace(/\D/g, '')}`
    : '';
  const upiHref = academy.upiId
    ? `upi://pay?${new URLSearchParams({
        pa: academy.upiId,
        pn: academy.upiPayee || academy.name,
        tn: `${academy.name} Tuition Fee`,
        cu: 'INR',
      }).toString()}`
    : '';

  const highlights = [
    ...(gamesEnabled ? [{ icon: Gamepad2, label: '200+ Interactive Games' }] : []),
    { icon: FileText, label: '120+ Study Library PDFs' },
    { icon: TrendingUp, label: 'Real-Time Progress Tracking' },
  ];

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
    <div
      className="min-h-screen grid grid-cols-1 lg:grid-cols-12 font-sans antialiased bg-[#F8F7F4] dark:bg-[#060A08]"
      style={{ color: brandText }}
    >
      {/* LEFT PANEL — BRANDED SPLIT HERO (5/12 cols) */}
      <aside
        className="lg:col-span-5 relative overflow-hidden text-white flex flex-col justify-between px-7 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-12"
        style={{
          background: `linear-gradient(155deg, ${brand} 0%, ${brandDark} 100%)`,
        }}
      >
        {/* Subtle Concentric Ring Line Texture */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.11]"
          viewBox="0 0 600 800"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="510" cy="110" r="85" stroke="white" strokeWidth="1.2" />
          <circle cx="510" cy="110" r="145" stroke="white" strokeWidth="1.2" />
          <circle cx="510" cy="110" r="205" stroke="white" strokeWidth="1" />
          <circle cx="70" cy="700" r="95" stroke="white" strokeWidth="1.2" />
          <circle cx="70" cy="700" r="165" stroke="white" strokeWidth="1.2" />
          <circle cx="70" cy="700" r="235" stroke="white" strokeWidth="1" />
        </svg>

        {/* Top Brand Mark */}
        <div className="relative z-10">
          <div className="inline-flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl p-1 shadow-sm flex items-center justify-center overflow-hidden shrink-0 font-extrabold text-xs"
              style={{
                backgroundColor: academy.logoUrl ? 'rgba(255,255,255,0.95)' : brand,
                color: '#FFFFFF',
                border: academy.logoUrl ? undefined : '1px solid rgba(255,255,255,0.35)',
              }}
            >
              {academy.logoUrl ? (
                <Image
                  src={academy.logoUrl}
                  alt={academy.name}
                  width={36}
                  height={36}
                  unoptimized
                  className="w-full h-full object-contain"
                />
              ) : (
                getInitials(academy.name)
              )}
            </div>
            <div className="min-w-0">
              <span className="text-lg font-bold tracking-tight text-white block leading-tight truncate">
                {academy.name}
              </span>
              <span className="text-[11px] font-medium text-white/80 block">
                Online Learning ERP &amp; LMS
              </span>
            </div>
          </div>
        </div>

        {/* Center Hero Message & Highlights */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 my-10 lg:my-0 space-y-6"
        >
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl xl:text-[42px] font-bold tracking-tight leading-[1.12] text-white">
              Welcome to
              <br />
              {academy.name}
            </h1>
            <p className="text-sm sm:text-base text-white/80 font-normal max-w-md leading-relaxed">
              {academy.tagline}
            </p>
          </div>

          <div className="space-y-2.5 max-w-sm">
            {highlights.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.35, delay: 0.1 + idx * 0.07 }}
                  className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-black/20 border border-white/15 backdrop-blur-xs text-sm font-medium text-white/95"
                >
                  <Icon className="w-4 h-4 text-white/80 shrink-0" />
                  <span>{item.label}</span>
                </motion.div>
              );
            })}
          </div>
        </motion.div>

        {/* Bottom Campus, Helpline & Google Reviews */}
        <div className="relative z-10 pt-4 border-t border-white/15 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/75">
          {academy.location &&
            (academy.googleBusinessUrl ? (
              <a
                href={academy.googleBusinessUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-white hover:underline transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                {academy.location}
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                {academy.location}
              </span>
            ))}
          {academy.helpline && (
            <a
              href={helplineTel}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors font-medium whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" />
              Helpline: {academy.helpline}
            </a>
          )}
          {academy.googleReviewUrl && (
            <a
              href={academy.googleReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-white hover:underline transition-colors font-medium whitespace-nowrap"
            >
              <Star className="w-3.5 h-3.5 shrink-0 fill-amber-300 text-amber-300" />
              Google Reviews
            </a>
          )}
        </div>
      </aside>

      {/* RIGHT PANEL — WARM IVORY PORTAL SELECTOR (7/12 cols) */}
      <main className="lg:col-span-7 flex flex-col justify-between px-5 py-7 sm:px-10 sm:py-10 lg:px-14 lg:py-12 dark:text-[#E7EEE9]">
        {/* Top Bar with Free Level Test & WhatsApp Pills */}
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {features.admissions_test_enabled && (
            <Link
              href={withSlug('/level-test', academy.slug)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white shadow-2xs transition-opacity hover:opacity-95"
              style={{ backgroundColor: brand }}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Free English Level Test</span>
            </Link>
          )}
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white dark:bg-[#172019] border border-[#E3E7E4] dark:border-[#243029] text-xs font-semibold text-[#131A15] dark:text-[#E7EEE9] shadow-2xs transition-colors hover:opacity-90"
            >
              <MessageCircle className="w-3.5 h-3.5" style={{ color: brand }} />
              <span>WhatsApp Admissions</span>
            </a>
          )}
        </div>

        {/* Center Portal Grid */}
        <div className="my-auto py-8 max-w-3xl w-full mx-auto space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Select Your Portal
            </h2>
            <p className="text-sm text-[#646D67] dark:text-[#9BA69F]">
              Choose your authorized portal to log in or create an account.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            {/* 1. STUDENT LOGIN (Featured Accent Border) */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.05 }}
              whileHover={{ y: -2 }}
              className="rounded-3xl bg-white dark:bg-[#172019] border-2 p-6 flex flex-col justify-between gap-5 shadow-xs"
              style={{ borderColor: borderAccent }}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: softBg, color: brand }}
                    >
                      <GraduationCap className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold">Student Login</h3>
                  </div>
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: softBg, color: brand }}
                  >
                    Learners
                  </span>
                </div>
                <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
                  {gamesEnabled
                    ? 'Access 200+ English games, study PDFs, quizzes, homework, and progress reports.'
                    : 'Access live classes, study PDFs, quizzes, homework, and progress reports.'}
                </p>
              </div>

              <div className="space-y-2.5">
                <Link
                  href={withSlug('/auth/student/login', academy.slug)}
                  style={{
                    background: `linear-gradient(135deg, ${brand} 0%, ${brandDark} 100%)`,
                  }}
                  className="w-full py-2.5 px-4 rounded-xl text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs hover:opacity-95 transition-opacity"
                >
                  <span>Student Login</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href={withSlug('/auth/student/signup', academy.slug)}
                  className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-center block transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                  style={{ color: brand }}
                >
                  Create Account
                </Link>
              </div>
            </motion.div>

            {/* 2. TEACHER LOGIN */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.1 }}
              whileHover={{ y: -2 }}
              className="rounded-3xl bg-white dark:bg-[#172019] border border-[#E3E7E4] dark:border-[#243029] p-6 flex flex-col justify-between gap-5 shadow-2xs"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F3F5F4] dark:bg-white/10 text-[#131A15] dark:text-[#E7EEE9] flex items-center justify-center shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold">Teacher Login</h3>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#F3F5F4] dark:bg-white/10 text-[#646D67] dark:text-[#9BA69F]">
                    Faculty
                  </span>
                </div>
                <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
                  Manage batches, mark attendance, assign homework, upload materials &amp; grade tests.
                </p>
              </div>

              <div className="space-y-2.5">
                <Link
                  href={withSlug('/auth/teacher/login', academy.slug)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#131A15] hover:bg-black dark:bg-white dark:text-[#131A15] dark:hover:bg-slate-200 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors"
                >
                  <span>Teacher Login</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href={withSlug('/auth/teacher/signup', academy.slug)}
                  className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-center block text-[#131A15] dark:text-[#E7EEE9] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  Teacher Registration
                </Link>
              </div>
            </motion.div>

            {/* 3. PARENT LOGIN */}
            {features.parent_portal_enabled && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.15 }}
                whileHover={{ y: -2 }}
                className="rounded-3xl bg-white dark:bg-[#172019] border border-[#E3E7E4] dark:border-[#243029] p-6 flex flex-col justify-between gap-5 shadow-2xs"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: softBg, color: brand }}
                      >
                        <Users className="w-5 h-5" />
                      </div>
                      <h3 className="text-base font-bold">Parent Login</h3>
                    </div>
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                      style={{ backgroundColor: softBg, color: brand }}
                    >
                      Guardian
                    </span>
                  </div>
                  <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
                    Track your child&apos;s attendance, test marks, XP progress, and fee status.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <Link
                    href={withSlug('/auth/parent/login', academy.slug)}
                    className="w-full py-2.5 px-4 rounded-xl border-[1.5px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors hover:opacity-85"
                    style={{ borderColor: brand, color: brand }}
                  >
                    <span>Parent Login</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href={withSlug('/auth/parent/signup', academy.slug)}
                    className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-center block transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ color: brand }}
                  >
                    Create Parent Account
                  </Link>
                </div>
              </motion.div>
            )}

            {/* 4. ADMIN LOGIN */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.2 }}
              whileHover={{ y: -2 }}
              className="rounded-3xl bg-white dark:bg-[#172019] border border-[#E3E7E4] dark:border-[#243029] p-6 flex flex-col justify-between gap-5 shadow-2xs"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F3F5F4] dark:bg-white/10 text-[#131A15] dark:text-[#E7EEE9] flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold">Admin Login</h3>
                  </div>
                  <span
                    className="w-7 h-7 rounded-full border border-[#E3E7E4] dark:border-[#243029] flex items-center justify-center text-[#646D67] dark:text-[#9BA69F]"
                    title="Authorized Administrators Only"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                </div>
                <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
                  Control Room access for user approvals, roles, academy settings &amp; security logs.
                </p>
              </div>

              <div className="space-y-2.5">
                <Link
                  href={withSlug('/auth/admin/login', academy.slug)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#131A15] hover:bg-black dark:bg-white dark:text-[#131A15] dark:hover:bg-slate-200 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors"
                >
                  <span>Admin Login</span>
                  <Lock className="w-3.5 h-3.5" />
                </Link>
                <p className="text-[11px] font-medium text-center text-[#646D67] dark:text-[#9BA69F] py-2">
                  Authorized Administrators Only
                </p>
              </div>
            </motion.div>

            {/* 5. ADMISSIONS & CRM PORTAL */}
            {features.ai_crm_enabled && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.25 }}
                whileHover={{ y: -2 }}
                className="sm:col-span-2 rounded-3xl bg-white dark:bg-[#172019] border border-[#E3E7E4] dark:border-[#243029] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-2xs"
              >
                <div className="space-y-2.5 flex-1">
                  <div className="flex items-center justify-between sm:justify-start gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: softBg, color: brand }}
                      >
                        <Briefcase className="w-5 h-5" />
                      </div>
                      <h3 className="text-base font-bold">Admissions &amp; CRM Portal</h3>
                    </div>
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0"
                      style={{ backgroundColor: softBg, color: brand }}
                    >
                      AI CRM
                    </span>
                  </div>
                  <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
                    Dedicated Counselor &amp; Lead Automation command center for enquiries, Kanban pipeline, AI scoring &amp; WhatsApp follow-ups.
                  </p>
                </div>

                <div className="shrink-0">
                  <Link
                    href={withSlug('/auth/crm/login', academy.slug)}
                    className="w-full sm:w-auto py-2.5 px-5 rounded-xl border-[1.5px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap hover:opacity-85"
                    style={{ borderColor: brand, color: brand }}
                  >
                    <span>Counselor / CRM Login</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </motion.div>
            )}
          </div>

          {/* Optional Public New Batches & Announcements Poster Strip */}
          {publicPromos.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-bold">
                  New Batches &amp; Announcements
                </h3>
                <span className="text-[11px] font-semibold text-[#646D67] dark:text-[#9BA69F]">
                  {publicPromos.length} {publicPromos.length === 1 ? 'poster' : 'posters'}
                </span>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
                {publicPromos.map((promo) => (
                  <button
                    key={promo.id}
                    type="button"
                    onClick={() => setLightboxPromo(promo)}
                    className="snap-start shrink-0 w-56 sm:w-64 rounded-2xl border border-[#E3E7E4] dark:border-[#243029] bg-white dark:bg-[#172019] overflow-hidden text-left shadow-2xs hover:shadow-md transition-shadow cursor-pointer"
                  >
                    <div className="aspect-[4/3] w-full bg-[#F3F5F4] dark:bg-black/20 overflow-hidden">
                      <img
                        src={promo.imageUrl}
                        alt={promo.albumTitle}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>
                    <div className="p-3 space-y-0.5">
                      <p className="text-xs font-bold truncate">{promo.albumTitle}</p>
                      {promo.caption && (
                        <p className="text-[11px] text-[#646D67] dark:text-[#9BA69F] line-clamp-2">
                          {promo.caption}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Optional Compact Center Fee Payment / UPI Card */}
          {academy.upiId && (
            <section className="rounded-3xl bg-white dark:bg-[#172019] border border-[#E3E7E4] dark:border-[#243029] p-5 flex flex-col sm:flex-row sm:items-center gap-4 shadow-2xs">
              {academy.upiQrUrl ? (
                <div className="shrink-0 rounded-2xl border border-[#E3E7E4] bg-white p-1.5 self-start sm:self-center">
                  <Image
                    src={academy.upiQrUrl}
                    alt={`${academy.name} UPI QR`}
                    width={84}
                    height={96}
                    unoptimized
                    className="w-20 h-24 object-contain rounded-xl"
                  />
                </div>
              ) : (
                <span
                  className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: brand }}
                >
                  <QrCode className="w-6 h-6" />
                </span>
              )}

              <div className="space-y-1.5 min-w-0 flex-1">
                <p className="text-sm font-bold">
                  Official Fee Payment — {academy.name}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#646D67] dark:text-[#9BA69F]">
                  <span>
                    Payee:{' '}
                    <span className="font-semibold text-[#131A15] dark:text-[#E7EEE9]">
                      {academy.upiPayee || academy.name}
                    </span>
                  </span>
                  <span>
                    UPI ID:{' '}
                    <span className="font-mono font-semibold text-[#131A15] dark:text-[#E7EEE9] whitespace-nowrap">
                      {academy.upiId}
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E3E7E4] dark:border-[#243029] bg-[#F8F7F4] dark:bg-white/5 text-xs font-bold cursor-pointer"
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
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold text-white"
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
        </div>

        {/* Bottom Subtle Note */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-[11px] text-[#646D67] dark:text-[#9BA69F]">
          <p className="text-center lg:text-left">
            {academy.founderName ? `Directed by ${academy.founderName}` : academy.name}
            {academy.helpline && (
              <>
                {' '}&bull; Need help signing in? Call{' '}
                <a href={helplineTel} className="font-semibold underline whitespace-nowrap">
                  {academy.helpline}
                </a>
              </>
            )}
          </p>
          <a
            href="https://shineyourskill.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center sm:justify-end gap-1.5 opacity-60 hover:opacity-90 transition-opacity shrink-0"
            aria-label="Powered by Shine Your Skill"
          >
            <span className="text-[10px] font-medium">Powered by</span>
            <img
              src="/brand/shine-your-skill/svg/horizontal/sys-horizontal-mono-indigo.svg"
              alt="Shine Your Skill"
              className="h-4 w-auto dark:hidden"
            />
            <img
              src="/brand/shine-your-skill/svg/horizontal/sys-horizontal-white-reversed.svg"
              alt="Shine Your Skill"
              className="h-4 w-auto hidden dark:block"
            />
          </a>
        </div>
      </main>

      {lightboxPromo && (
        <div
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxPromo(null)}
        >
          <div
            className="relative max-w-3xl w-full rounded-3xl overflow-hidden bg-white dark:bg-[#111714] border border-white/10 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E3E7E4] dark:border-[#243029]">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{lightboxPromo.albumTitle}</p>
                {lightboxPromo.caption && (
                  <p className="text-xs text-[#646D67] dark:text-[#9BA69F] truncate">
                    {lightboxPromo.caption}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxPromo(null)}
                className="px-3 py-1.5 rounded-full text-xs font-bold border border-[#E3E7E4] dark:border-[#243029] cursor-pointer hover:opacity-80"
              >
                Close
              </button>
            </div>
            <div className="bg-black/90 flex items-center justify-center max-h-[75vh] overflow-hidden">
              <img
                src={lightboxPromo.imageUrl}
                alt={lightboxPromo.albumTitle}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
