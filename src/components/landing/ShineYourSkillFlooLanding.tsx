'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  Gamepad2,
  Globe,
  GraduationCap,
  Layers,
  MapPin,
  MessageCircle,
  Palette,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  TrendingUp,
  Users,
} from 'lucide-react';
import { PLATFORM_CONFIG } from '@/lib/platformConfig';

const WHATSAPP_BASE = 'https://wa.me/919582774387';
const WHATSAPP_DEMO_URL =
  `${WHATSAPP_BASE}?text=` +
  encodeURIComponent(
    'Hi! I would like to launch my coaching center on Shine Your Skill (Online Learning ERP & LMS). Please share a free demo.'
  );

function CountUpNumber({
  target,
  suffix = '',
  durationMs = 1100,
}: {
  target: number;
  suffix?: string;
  durationMs?: number;
}) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setVal(target);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !startedRef.current) {
          startedRef.current = true;
          let start: number | null = null;
          const step = (now: number) => {
            if (start === null) start = now;
            const p = Math.max(0, Math.min(1, (now - start) / durationMs));
            const eased = 1 - Math.pow(1 - p, 3);
            setVal(Math.round(eased * target));
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [target, durationMs]);

  return (
    <span ref={ref} className="tabular-nums">
      {val.toLocaleString('en-IN')}
      {suffix}
    </span>
  );
}

const HERO_ARC_CARDS = [
  {
    id: 'fees',
    kind: 'fees' as const,
  },
  {
    id: 'classroom',
    kind: 'classroom' as const,
  },
  {
    id: 'chart',
    kind: 'chart' as const,
  },
  {
    id: 'dark-quote',
    kind: 'dark-quote' as const,
  },
  {
    id: 'whitelabel',
    kind: 'whitelabel' as const,
  },
  {
    id: 'games',
    kind: 'games' as const,
  },
  {
    id: 'crm',
    kind: 'crm' as const,
  },
];

const EXPANDING_PILLARS = [
  {
    id: 'lms',
    title: 'Your own brand LMS & 200+ games',
    summary:
      'Give every learner an interactive practice arcade with real XP, daily streaks, 120+ study PDFs, quizzes, and AI Speaking Coach — all inside your own academy brand.',
    statLabel: '200+ HTML5 Games',
    statBadge: 'XP + Streaks',
    highlights: ['Custom subdomain & /c/slug', 'Installable PWA mobile app', 'Live Zoom & Meet calendar'],
    image: '/landing/coaching-studio.jpg',
    overlayTag: 'fuzion.shineyourskill.com',
  },
  {
    id: 'erp',
    title: 'Attendance, batches & UPI fees',
    summary:
      'Mark batch attendance in seconds, track pending dues, and issue downloadable PDF fee receipts embedded with your own PhonePe or UPI QR code at 0% commission.',
    statLabel: '0% Commission',
    statBadge: 'Direct UPI QR',
    highlights: ['Instant PDF fee receipts', 'Batch-wise attendance ledger', 'IST wall-clock study timer'],
    image: '/landing/hero-sky-clouds.jpg',
    overlayTag: 'Direct Bank Settlement',
  },
  {
    id: 'crm',
    title: '1-tap WhatsApp & admissions CRM',
    summary:
      'Send absent alerts, weekly progress reports, and fee reminders from your own WhatsApp helpline, while AI lead scoring turns walk-ins and demo requests into admissions.',
    statLabel: '1-Tap Dispatch',
    statBadge: 'Parent Trust',
    highlights: ['Hot / Warm / Cold lead pipeline', 'Center-branded WhatsApp templates', 'Read-only Parent Portal'],
    image: '/landing/cta-sky-meadow.jpg',
    overlayTag: 'Automated Follow-Ups',
  },
];

const PLANS = [
  {
    name: 'Starter Plan',
    price: '₹1,499',
    period: '/month',
    tagline: 'For independent teachers and growing centers launching digitally.',
    featured: false,
    items: [
      'Up to 200 students & 10 teachers',
      'Branded /c/your-academy portal',
      'Attendance, batches & PDF fee receipts',
      '1-tap WhatsApp parent alerts',
      'Dedicated Student & Parent portals',
    ],
  },
  {
    name: 'Pro Plan',
    price: '₹2,999',
    period: '/month',
    tagline: 'Complete growth engine for multi-batch coaching institutes.',
    featured: true,
    items: [
      'Up to 500 students & 25 teachers',
      'Custom subdomain (name.shineyourskill.com)',
      '200+ interactive games & real XP engine',
      'AI CRM & admissions lead pipeline',
      'Live online classes (Zoom & Google Meet)',
      'PDF fee receipts with your own UPI QR',
    ],
  },
  {
    name: 'White-Label Plan',
    price: '₹5,999',
    period: '/month',
    tagline: 'Full brand studio and high capacity for flagship academies.',
    featured: false,
    items: [
      'Up to 1,000+ students & 40+ teachers',
      'Delegated Branding Studio (own logo & hex)',
      'All ERP, LMS, CRM & AI features unlocked',
      'Custom domain mapping support',
      'Priority onboarding & migration help',
    ],
  },
];

const CAPABILITY_STRIP = [
  { icon: Globe, label: 'Custom Subdomains' },
  { icon: Gamepad2, label: '200+ HTML5 Games' },
  { icon: QrCode, label: 'Direct UPI Receipts' },
  { icon: MessageCircle, label: '1-Tap WhatsApp Alerts' },
  { icon: TrendingUp, label: 'AI Admissions CRM' },
  { icon: Smartphone, label: 'Installable PWA App' },
];

function HeroArcCard({ kind }: { kind: (typeof HERO_ARC_CARDS)[number]['kind'] }) {
  if (kind === 'fees') {
    return (
      <div className="w-[166px] h-[188px] rounded-2xl bg-white p-3 text-[#0D1117] flex flex-col justify-between border border-white/80 shadow-[0_18px_38px_rgba(6,35,75,0.18)] select-none">
        <div>
          <p className="text-[10px] font-medium text-[#647084]">Direct UPI Fees</p>
          <p className="text-base font-bold tracking-tight tabular-nums mt-0.5">
            ₹48,500{' '}
            <span className="text-[11px] font-medium text-[#94A0B2]">/ ₹52,000</span>
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[#EEF1F6] overflow-hidden">
            <div className="h-full w-[88%] rounded-full bg-[#1C88E5]" />
          </div>
        </div>
        <div className="space-y-1.5">
          {[
            { name: 'Spoken Batch A', amt: '₹18,500' },
            { name: 'IELTS Evening', amt: '₹16,000' },
            { name: 'Soft Skills Pro', amt: '₹14,000' },
          ].map((row) => (
            <div
              key={row.name}
              className="flex items-center justify-between rounded-lg bg-[#F5F7FA] px-2 py-1.5 text-[10px]"
            >
              <span className="font-medium text-[#3B4454] truncate">{row.name}</span>
              <span className="font-bold tabular-nums text-[#0D1117]">{row.amt}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (kind === 'classroom') {
    return (
      <div className="w-[166px] h-[188px] rounded-2xl overflow-hidden relative border border-white/40 shadow-[0_18px_38px_rgba(6,35,75,0.2)] select-none bg-[#0B4A8C]">
        <Image
          src="/landing/coaching-studio.jpg"
          alt="Coaching session"
          fill
          sizes="180px"
          quality={70}
          className="object-cover"
        />
        <div className="absolute inset-x-2 bottom-2 rounded-xl bg-white/95 backdrop-blur-sm p-2.5 grid grid-cols-2 gap-2 text-[#0D1117]">
          <div>
            <span className="inline-block px-1.5 py-0.5 rounded bg-[#E6F8EC] text-[#0F8A43] text-[9px] font-bold">
              Attendance
            </span>
            <p className="text-xs font-extrabold tabular-nums mt-0.5">96.4%</p>
          </div>
          <div>
            <span className="inline-block px-1.5 py-0.5 rounded bg-[#FFF3DF] text-[#C26A00] text-[9px] font-bold">
              Receipts
            </span>
            <p className="text-xs font-extrabold tabular-nums mt-0.5">PDF + QR</p>
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'chart') {
    return (
      <div className="w-[166px] h-[188px] rounded-2xl bg-white p-3 text-[#0D1117] flex flex-col justify-between border border-white/80 shadow-[0_18px_38px_rgba(6,35,75,0.18)] select-none">
        <div>
          <p className="text-xs font-bold leading-snug text-[#0D1117]">
            Real-Time IST Study Tracking
          </p>
          <p className="text-[10px] text-[#647084] mt-0.5">Active learner minutes</p>
        </div>
        <div className="pt-2">
          <svg viewBox="0 0 160 82" className="w-full h-20 overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id="sysSkyArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2695EE" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#2695EE" stopOpacity="0.03" />
              </linearGradient>
            </defs>
            <line x1="0" y1="20" x2="160" y2="20" stroke="#EEF1F6" strokeDasharray="2 2" />
            <line x1="0" y1="45" x2="160" y2="45" stroke="#EEF1F6" strokeDasharray="2 2" />
            <line x1="0" y1="70" x2="160" y2="70" stroke="#EEF1F6" />
            <path
              d="M0,62 L28,54 L56,57 L84,38 L112,41 L140,22 L160,14 L160,70 L0,70 Z"
              fill="url(#sysSkyArea)"
            />
            <path
              d="M0,62 L28,54 L56,57 L84,38 L112,41 L140,22 L160,14"
              fill="none"
              stroke="#1C88E5"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
          <div className="flex justify-between text-[9px] text-[#8A94A6] font-mono pt-1">
            <span>MON</span>
            <span>WED</span>
            <span>FRI</span>
            <span>SUN</span>
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'dark-quote') {
    return (
      <div className="w-[166px] h-[188px] rounded-2xl bg-white p-3.5 text-[#0D1117] flex flex-col justify-center border border-white/15 shadow-[0_18px_38px_rgba(6,35,75,0.28)] select-none" style={{ backgroundColor: '#0D1117', color: '#FFFFFF' }}>
        <p className="text-[14px] leading-[1.32] font-semibold tracking-tight">
          One platform{' '}
          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#D7F952] text-[#0D1117] align-middle mx-0.5">
            <Sparkles className="w-2.5 h-2.5" />
          </span>{' '}
          <span className="text-white/55">that unifies</span> ERP,{' '}
          <span className="text-white/55">200+ Games, and</span> Parent Trust
        </p>
      </div>
    );
  }

  if (kind === 'whitelabel') {
    return (
      <div
        className="w-[166px] h-[188px] rounded-2xl p-3.5 text-white flex flex-col items-center justify-center text-center border border-white/35 shadow-[0_18px_38px_rgba(6,35,75,0.18)] select-none backdrop-blur-md"
        style={{
          background:
            'linear-gradient(165deg, rgba(65, 164, 245, 0.88) 0%, rgba(154, 210, 255, 0.78) 100%)',
        }}
      >
        <span className="w-10 h-10 rounded-full bg-white text-[#1377D5] flex items-center justify-center shadow-sm mb-3">
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </span>
        <p className="text-sm font-bold tracking-tight">White-Label Brand</p>
        <p className="text-[11px] text-white/85 mt-1">Upload your logo &amp; hex</p>
      </div>
    );
  }

  if (kind === 'games') {
    return (
      <div className="w-[166px] h-[188px] rounded-2xl bg-white p-3 text-[#0D1117] flex flex-col justify-between border border-white/80 shadow-[0_18px_38px_rgba(6,35,75,0.18)] select-none">
        <div className="flex flex-wrap gap-1.5">
          {['CEFR Games', 'XP Engine', 'Streaks', 'Quizzes', 'PDF Packs'].map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-full bg-[#F3F5F8] border border-[#E5E9F0] text-[9px] font-semibold text-[#3B4454]"
            >
              {tag}
            </span>
          ))}
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#647084]">Interactive Library</p>
          <p className="text-3xl font-extrabold tracking-tight tabular-nums text-[#0D1117] mt-0.5">
            200+
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-[166px] h-[188px] rounded-2xl bg-white p-3 text-[#0D1117] flex flex-col justify-between border border-white/80 shadow-[0_18px_38px_rgba(6,35,75,0.18)] select-none">
      <div className="rounded-xl bg-[#0D1117] text-white p-2.5 flex items-center justify-between">
        <div>
          <p className="text-[9px] text-white/65">WhatsApp Alerts</p>
          <p className="text-lg font-extrabold tabular-nums text-[#D7F952]">1-Tap</p>
        </div>
        <TrendingUp className="w-4 h-4 text-[#D7F952]" />
      </div>
      <div className="grid grid-cols-2 gap-1.5 text-[9px] font-semibold text-[#3B4454]">
        <span className="px-2 py-1.5 rounded-lg bg-[#F4F6F9] truncate">Absent Alert</span>
        <span className="px-2 py-1.5 rounded-lg bg-[#F4F6F9] truncate">Fee Reminder</span>
        <span className="px-2 py-1.5 rounded-lg bg-[#F4F6F9] truncate">Weekly Report</span>
        <span className="px-2 py-1.5 rounded-lg bg-[#F4F6F9] truncate">AI Lead CRM</span>
      </div>
    </div>
  );
}

function computeArcStyle(rel: number): { transform: string; opacity: string; zIndex: string } {
  const abs = Math.abs(rel);
  const xPx = rel * 194;
  const yPx = Math.pow(abs, 1.8) * 11;
  const zPx = -Math.pow(abs, 1.55) * 32;
  const rotY = rel * -14;
  const rotZ = rel * 2.6;
  const opacity = abs > 3.45 ? 0 : abs > 2.95 ? Math.max(0, 1 - (abs - 2.95) * 2) : 1;
  return {
    transform: `translate3d(${xPx.toFixed(1)}px, ${yPx.toFixed(1)}px, ${zPx.toFixed(1)}px) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg)`,
    opacity: opacity.toFixed(3),
    zIndex: String(Math.round(20 - abs * 4)),
  };
}

export default function ShineYourSkillFlooLanding() {
  const router = useRouter();
  const [dashboardHref, setDashboardHref] = useState<string | null>(null);
  const [activePillar, setActivePillar] = useState<string>('lms');
  const [slugInput, setSlugInput] = useState('');
  const [callbackInput, setCallbackInput] = useState('');
  const arcPausedRef = useRef(false);
  const arcCardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const orbitPillRefs = useRef<Array<HTMLDivElement | null>>([]);
  const orbitRingOuterRef = useRef<HTMLDivElement | null>(null);
  const orbitRingInnerRef = useRef<HTMLDivElement | null>(null);

  // Read lightweight persisted auth role without bundling authStore + appStore into homepage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('fuzion-auth-storage');
      if (!raw) return;
      const parsed = JSON.parse(raw) as { state?: { currentUser?: { role?: string } | null } };
      const role = parsed?.state?.currentUser?.role;
      if (!role) return;
      if (role === 'admin') setDashboardHref('/admin/dashboard');
      else if (role === 'teacher') setDashboardHref('/teacher/dashboard');
      else if (role === 'parent') setDashboardHref('/parent/dashboard');
      else setDashboardHref('/student/dashboard');
    } catch {
      // Ignore malformed storage
    }
  }, []);

  // Zero-rerender 60fps DOM animation loop (updates transforms directly via refs, pauses in hidden tabs)
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const n = HERO_ARC_CARDS.length;
    let raf = 0;
    let last = performance.now();
    let arcOffsetVal = 0;
    let orbitRad = 0;

    const loop = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;

      if (!document.hidden) {
        if (!arcPausedRef.current) {
          arcOffsetVal = (arcOffsetVal + dt * 0.00028) % n;
          for (let i = 0; i < n; i++) {
            const cardEl = arcCardRefs.current[i];
            if (!cardEl) continue;
            let rel = i - arcOffsetVal;
            while (rel > n / 2) rel -= n;
            while (rel < -n / 2) rel += n;
            const st = computeArcStyle(rel);
            cardEl.style.transform = st.transform;
            cardEl.style.opacity = st.opacity;
            cardEl.style.zIndex = st.zIndex;
          }
        }

        orbitRad = (orbitRad + dt * 0.00032) % (Math.PI * 2);
        if (orbitRingOuterRef.current) {
          orbitRingOuterRef.current.style.transform = `rotate(${((orbitRad * 180) / Math.PI).toFixed(2)}deg)`;
        }
        if (orbitRingInnerRef.current) {
          orbitRingInnerRef.current.style.transform = `rotate(${((-orbitRad * 180) / Math.PI * 1.35).toFixed(2)}deg)`;
        }
        const rx = window.innerWidth < 480 ? 86 : 114;
        const ry = 74;
        for (let i = 0; i < 5; i++) {
          const pillEl = orbitPillRefs.current[i];
          if (!pillEl) continue;
          const angle = orbitRad + (i * Math.PI * 2) / 5;
          const x = Math.cos(angle) * rx;
          const y = Math.sin(angle) * ry;
          pillEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        }
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleFindAcademy = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = slugInput
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!cleaned) {
      router.push('/auth');
      return;
    }
    router.push(`/c/${encodeURIComponent(cleaned)}`);
  };

  const handleFooterCallback = (e: React.FormEvent) => {
    e.preventDefault();
    const centerInfo = callbackInput.trim();
    const msg = centerInfo
      ? `Hi! I want a free Shine Your Skill demo for my coaching center: ${centerInfo}.`
      : 'Hi! I want a free demo of Shine Your Skill (Online Learning ERP & LMS).';
    window.open(`${WHATSAPP_BASE}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-white text-[#0D1117] selection:bg-[#D7F952] selection:text-[#0D1117] overflow-x-clip">
      {/* =====================================================================
          1. FRAMED ROUNDED SKY-AND-CLOUDS HERO CONTAINER
         ===================================================================== */}
      <div className="max-w-[1380px] mx-auto px-2.5 sm:px-4 lg:px-6 pt-2.5 sm:pt-4 lg:pt-5">
        <section className="relative rounded-[28px] sm:rounded-[36px] overflow-hidden bg-[#0A6EC2] text-white min-h-[710px] sm:min-h-[760px] flex flex-col justify-between">
          {/* Photographic Sky + Billowing Cumulus Clouds Backdrop (Priority Optimized AVIF/WebP) */}
          <Image
            src="/landing/hero-sky-clouds.jpg"
            alt=""
            aria-hidden="true"
            fill
            priority
            sizes="(max-width: 1400px) 100vw, 1380px"
            quality={76}
            className="object-cover object-bottom pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(5, 86, 163, 0.55) 0%, rgba(13, 118, 208, 0.18) 52%, rgba(8, 72, 135, 0.28) 100%)',
            }}
          />

          {/* Top Navbar inside Hero Container */}
          <header className="relative z-20 px-5 sm:px-8 lg:px-12 pt-5 sm:pt-7 flex items-center justify-between gap-4">
            <Link
              href="/"
              className="flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D7F952] rounded-lg"
              aria-label={PLATFORM_CONFIG.name}
            >
              <img
                src={PLATFORM_CONFIG.logos.horizontalWhiteReversed}
                alt={PLATFORM_CONFIG.name}
                className="h-7 sm:h-8 w-auto"
              />
            </Link>

            <nav
              aria-label="Primary"
              className="hidden md:flex items-center gap-8 font-[family-name:var(--font-geist-mono)] text-[12px] font-medium uppercase tracking-[0.14em] text-white/90"
            >
              <a href="#modules" className="hover:text-[#D7F952] transition-colors">
                Modules
              </a>
              <a href="#ecosystem" className="hover:text-[#D7F952] transition-colors">
                Ecosystem
              </a>
              <a href="#pricing" className="hover:text-[#D7F952] transition-colors">
                Pricing
              </a>
              <a href="#academies" className="hover:text-[#D7F952] transition-colors">
                Academies
              </a>
            </nav>

            <div className="flex items-center gap-2.5 shrink-0">
              {dashboardHref ? (
                <Link
                  href={dashboardHref}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D7F952] hover:bg-[#CBF33A] text-[#0D1117] font-[family-name:var(--font-geist-mono)] text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors"
                >
                  <span>My Dashboard</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <>
                  <Link
                    href="/c/fuzion-academy"
                    className="hidden sm:inline-flex items-center px-4 py-2.5 rounded-full bg-[#063E73]/45 hover:bg-[#063E73]/65 backdrop-blur-md border border-white/20 font-[family-name:var(--font-geist-mono)] text-[11px] font-medium uppercase tracking-[0.11em] text-white transition-colors"
                  >
                    Fuzion Portal
                  </Link>
                  <a
                    href={WHATSAPP_DEMO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center px-5 py-2.5 rounded-full bg-[#D7F952] hover:bg-[#CBF33A] text-[#0D1117] font-[family-name:var(--font-geist-mono)] text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors"
                  >
                    Contact Us
                  </a>
                </>
              )}
            </div>
          </header>

          {/* Centered Hero Headline + Dual Pill CTAs (Visible immediately on SSR HTML without waiting on JS) */}
          <div className="relative z-20 max-w-4xl mx-auto px-5 text-center pt-7 sm:pt-10">
            <h1 className="text-[clamp(2.15rem,4.5vw,3.75rem)] leading-[1.08] tracking-[-0.035em] font-semibold text-white">
              Run your coaching center
              <span className="block text-white/80 font-normal mt-1">
                under your own brand
              </span>
            </h1>

            <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-white/90 max-w-xl mx-auto font-[family-name:var(--font-inter)]">
              We help teachers and institutes automate attendance, 0%-commission UPI fee receipts, 1-tap WhatsApp parent updates, and 200+ interactive learning games.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                href="/c/fuzion-academy"
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-full bg-[#07427A]/55 hover:bg-[#07427A]/75 backdrop-blur-md border border-white/20 text-white font-[family-name:var(--font-geist-mono)] text-[12px] font-medium uppercase tracking-[0.14em] transition-colors"
              >
                View Live Demo
              </Link>

              <a
                href={WHATSAPP_DEMO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3 pl-6 pr-2 py-2 rounded-full bg-[#D7F952] hover:bg-[#CBF33A] text-[#0D1117] font-[family-name:var(--font-geist-mono)] text-[12px] font-semibold uppercase tracking-[0.14em] transition-transform active:scale-[0.99]"
              >
                <span>Get Started</span>
                <span className="w-8 h-8 rounded-full bg-[#0D1117] text-white flex items-center justify-center">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </a>
            </div>
          </div>

          {/* 3D Curved Horizontal Card Carousel */}
          <div
            className="relative z-20 mt-6 sm:mt-8 h-[218px] sm:h-[232px] w-full overflow-hidden flex items-center justify-center"
            style={{ perspective: '1200px' }}
            onMouseEnter={() => {
              arcPausedRef.current = true;
            }}
            onMouseLeave={() => {
              arcPausedRef.current = false;
            }}
          >
            <div
              className="relative w-full h-full flex items-center justify-center"
              style={{ transformStyle: 'preserve-3d' }}
            >
              {HERO_ARC_CARDS.map((card, i) => {
                const n = HERO_ARC_CARDS.length;
                let initRel = i;
                while (initRel > n / 2) initRel -= n;
                while (initRel < -n / 2) initRel += n;
                const initStyle = computeArcStyle(initRel);

                return (
                  <div
                    key={card.id}
                    ref={(el) => {
                      arcCardRefs.current[i] = el;
                    }}
                    className="absolute will-change-transform"
                    style={{
                      transform: initStyle.transform,
                      opacity: Number(initStyle.opacity),
                      zIndex: Number(initStyle.zIndex),
                    }}
                  >
                    <HeroArcCard kind={card.kind} />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Hero Trust Proof over Soft White Clouds */}
          <div className="relative z-20 pb-6 pt-2 text-center space-y-1.5">
            <p className="text-xs sm:text-[13px] font-semibold text-[#0B2545] drop-shadow-[0_1px_8px_rgba(255,255,255,0.85)]">
              Battle-tested daily at Fuzion Academy &amp; partner coaching centers
            </p>
            <div className="flex items-center justify-center gap-1 text-[#F59E0B]" aria-label="5 out of 5 stars">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Star key={idx} className="w-3.5 h-3.5 fill-[#FBBF24] text-[#FBBF24]" />
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* =====================================================================
          2. CAPABILITY STRIP
         ===================================================================== */}
      <section aria-label="Core platform capabilities" className="max-w-6xl mx-auto px-5 py-10 sm:py-12">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 items-center">
          {CAPABILITY_STRIP.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.label}
                className="flex items-center justify-center gap-2 text-[#697386] hover:text-[#0D1117] transition-colors py-1.5"
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-xs font-semibold tracking-tight">{cap.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          3. DUAL-TONE STATEMENT + 3-COLUMN COUNT-UP BENTO GRID
         ===================================================================== */}
      <section className="max-w-6xl mx-auto px-5 py-12 sm:py-20 space-y-12">
        <h2 className="max-w-4xl mx-auto text-center text-[clamp(1.75rem,3.6vw,2.85rem)] leading-[1.18] tracking-[-0.03em] font-semibold text-[#0D1117]">
          A complete coaching ERP dedicated to{' '}
          <span className="inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#1BA8F0] text-white align-middle mx-1 shadow-[0_8px_18px_rgba(27,168,240,0.28)]">
            <QrCode className="w-4 h-4 sm:w-5 sm:h-5" />
          </span>{' '}
          faster fee collection and{' '}
          <span className="inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#D7F952] text-[#0D1117] align-middle mx-1">
            <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5" />
          </span>{' '}
          higher student retention{' '}
          <span className="text-[#8C95A6] font-normal">
            without hiring developers or paying commission cuts.
          </span>
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Sky-Blue Photo + Metric Card */}
          <div className="lg:col-span-4 rounded-2xl bg-[#1C88E5] p-3.5 flex flex-col justify-between gap-3 overflow-hidden">
            <div className="relative rounded-xl overflow-hidden h-52">
              <Image
                src="/landing/coaching-studio.jpg"
                alt="Interactive classroom"
                fill
                loading="lazy"
                sizes="(max-width: 1024px) 100vw, 380px"
                quality={74}
                className="object-cover"
              />
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#0D1117]/75 backdrop-blur-sm text-white font-[family-name:var(--font-geist-mono)] text-[10px] uppercase tracking-[0.1em]">
                XP Arcade
              </div>
            </div>
            <div className="rounded-xl bg-white p-5 text-[#0D1117] space-y-1.5">
              <p className="text-4xl font-bold tracking-tight">
                <CountUpNumber target={200} suffix="+" />
              </p>
              <p className="text-xs sm:text-sm text-[#5A6475] leading-relaxed font-[family-name:var(--font-inter)]">
                Interactive HTML5 English &amp; skill games with a real earned-XP, level, and streak engine.
              </p>
            </div>
          </div>

          {/* Center Gray Commitment Card */}
          <div className="lg:col-span-4 rounded-2xl bg-[#F4F5F7] p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#5A6475]">Direct UPI fee settlement</p>
              <p className="text-5xl font-bold tracking-tight text-[#0D1117]">
                <CountUpNumber target={100} suffix="%" />
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex items-center -space-x-2">
                {[
                  { code: 'ST', bg: 'bg-[#0969BE] text-white' },
                  { code: 'TR', bg: 'bg-[#0D1117] text-white' },
                  { code: 'PR', bg: 'bg-[#D7F952] text-[#0D1117]' },
                  { code: 'AD', bg: 'bg-[#1BA8F0] text-white' },
                  { code: 'CR', bg: 'bg-[#0F8A43] text-white' },
                ].map((b) => (
                  <span
                    key={b.code}
                    className={`w-9 h-9 rounded-full ${b.bg} ring-2 ring-[#F4F5F7] flex items-center justify-center text-[11px] font-bold`}
                  >
                    {b.code}
                  </span>
                ))}
              </div>
              <p className="text-xs sm:text-sm text-[#4B5565] leading-relaxed font-[family-name:var(--font-inter)]">
                Every rupee goes directly to the coaching owner&apos;s UPI QR — downloadable PDF receipts generated automatically for parents.
              </p>
            </div>
          </div>

          {/* Right Stacked Lime + Dark Cards */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            <div className="flex-1 rounded-2xl bg-[#D7F952] p-6 sm:p-7 flex flex-col justify-between text-[#0D1117]">
              <p className="text-xs font-semibold text-[#232B15]">Ready-to-Teach Study Library</p>
              <div className="pt-4 space-y-1">
                <p className="text-4xl sm:text-5xl font-bold tracking-tight">
                  <CountUpNumber target={120} suffix="+" />
                </p>
                <p className="text-xs text-[#2B3518] font-[family-name:var(--font-inter)]">
                  Curated grammar PDFs, IELTS cue cards &amp; level worksheets included.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#0D1117] p-6 text-white flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-white/65">Isolated Role Workspaces</p>
                <p className="text-sm text-white/85 mt-1 font-[family-name:var(--font-inter)]">
                  Student • Teacher • Parent • Admin • CRM
                </p>
              </div>
              <p className="text-3xl font-bold tracking-tight text-[#D7F952] shrink-0 tabular-nums">
                5x
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          4. HOVER-EXPANDING 3-CARD PILLAR ROW (#modules)
         ===================================================================== */}
      <section id="modules" className="max-w-6xl mx-auto px-5 py-12 sm:py-20 space-y-10">
        <div className="max-w-2xl mx-auto text-center space-y-4">
          <h2 className="text-[clamp(1.85rem,3.6vw,2.75rem)] leading-[1.12] tracking-[-0.03em] font-semibold text-[#0D1117]">
            Built to replace scattered spreadsheets and WhatsApp chaos
          </h2>
          <p className="text-sm sm:text-base text-[#5A6475] font-[family-name:var(--font-inter)]">
            Hover or tap any module pillar to preview how teachers run their daily operations.
          </p>
          <div className="pt-1">
            <a
              href={WHATSAPP_DEMO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 pl-5 pr-2 py-2 rounded-full bg-[#0D1117] hover:bg-[#1B2230] text-white font-[family-name:var(--font-geist-mono)] text-[11px] font-medium uppercase tracking-[0.13em] transition-colors"
            >
              <span>Get Started</span>
              <span className="w-7 h-7 rounded-full bg-[#D7F952] text-[#0D1117] flex items-center justify-center">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </a>
          </div>
        </div>

        <div className="rounded-[24px] bg-[#F4F5F7] p-3 flex flex-col lg:flex-row gap-3">
          {EXPANDING_PILLARS.map((pillar) => {
            const isExpanded = activePillar === pillar.id;
            return (
              <div
                key={pillar.id}
                onMouseEnter={() => setActivePillar(pillar.id)}
                onClick={() => setActivePillar(pillar.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActivePillar(pillar.id);
                  }
                }}
                className={`rounded-2xl bg-white p-5 sm:p-6 transition-[flex,background-color] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0969BE] ${
                  isExpanded ? 'lg:flex-[1.95]' : 'lg:flex-1 hover:bg-[#FAFBFC]'
                }`}
              >
                <div className="h-full flex flex-col lg:flex-row gap-5 justify-between">
                  <div className="flex-1 flex flex-col justify-between gap-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-1 rounded-full bg-[#F4F5F7] font-[family-name:var(--font-geist-mono)] text-[10px] font-semibold uppercase tracking-[0.1em] text-[#0D1117]">
                          {pillar.statLabel}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#D7F952] text-[#0D1117] text-[10px] font-bold">
                          {pillar.statBadge}
                        </span>
                      </div>
                      <h3 className="text-lg sm:text-xl font-bold tracking-tight text-[#0D1117]">
                        {pillar.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#5A6475] leading-relaxed font-[family-name:var(--font-inter)]">
                        {pillar.summary}
                      </p>
                    </div>

                    <ul className="space-y-1.5 pt-1">
                      {pillar.highlights.map((h) => (
                        <li key={h} className="flex items-center gap-2 text-xs font-medium text-[#2C3444]">
                          <Check className="w-3.5 h-3.5 text-[#0F8A43] shrink-0" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {isExpanded && (
                    <div className="lg:w-[235px] h-48 lg:h-auto rounded-xl overflow-hidden relative shrink-0 bg-[#0A6EC2]">
                      <Image
                        src={pillar.image}
                        alt={pillar.title}
                        fill
                        loading="lazy"
                        sizes="(max-width: 1024px) 100vw, 240px"
                        quality={74}
                        className="object-cover"
                      />
                      <div className="absolute inset-x-2.5 bottom-2.5 rounded-lg bg-[#0D1117]/80 backdrop-blur-sm px-3 py-2 text-white">
                        <p className="font-[family-name:var(--font-geist-mono)] text-[10px] uppercase tracking-[0.08em] text-[#D7F952] truncate">
                          {pillar.overlayTag}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          5. 2x2 LAYERED UI BENTO + MULTI-ROLE ORBIT ECOSYSTEM (#ecosystem)
         ===================================================================== */}
      <section id="ecosystem" className="max-w-6xl mx-auto px-5 py-12 sm:py-20 space-y-12">
        <div className="max-w-2xl mx-auto text-center space-y-3">
          <h2 className="text-[clamp(1.85rem,3.6vw,2.75rem)] leading-[1.12] tracking-[-0.03em] font-semibold text-[#0D1117]">
            Where classroom teaching meets effortless technology
          </h2>
          <p className="text-sm sm:text-base text-[#5A6475] font-[family-name:var(--font-inter)]">
            Every feature is pre-wired for multi-center isolation, zero-commission fees, and daily learner engagement.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Card 1: Automated Fee Receipts & UPI */}
          <div className="rounded-2xl bg-[#F4F5F7] p-6 sm:p-8 flex flex-col justify-between gap-6 overflow-hidden">
            <div className="relative h-52 flex items-center justify-center">
              <div className="w-56 rounded-2xl bg-[#0D1117] text-white p-4 -rotate-6 -translate-x-8 translate-y-2 shadow-[0_14px_30px_rgba(13,17,23,0.16)]">
                <p className="text-[10px] text-white/60">Direct UPI Settlement</p>
                <p className="text-xl font-bold text-[#D7F952] mt-1 tabular-nums">0% Cut</p>
                <p className="text-[10px] text-white/70 mt-2">Instant PDF Receipt + QR</p>
              </div>
              <div className="absolute w-60 rounded-2xl bg-white p-4 rotate-3 translate-x-6 border border-[#E6EAF0]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#0D1117]">Monthly Fee Ledger</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#E6F8EC] text-[#0F8A43] text-[10px] font-bold">
                    Paid
                  </span>
                </div>
                <p className="text-lg font-extrabold text-[#0D1117] mt-1.5 tabular-nums">₹3,500</p>
                <div className="mt-2.5 h-2 rounded-full bg-[#EEF1F6] overflow-hidden">
                  <div className="h-full w-4/5 rounded-full bg-[#1C88E5]" />
                </div>
                <p className="text-[10px] text-[#647084] mt-2">PhonePe / GPay UPI QR attached</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg sm:text-xl font-bold text-[#0D1117]">
                PDF fee receipts &amp; own UPI QR
              </h3>
              <p className="text-xs sm:text-sm text-[#5A6475] leading-relaxed font-[family-name:var(--font-inter)]">
                Parents scan your academy&apos;s own UPI QR and download verified PDF receipts — no payment gateway fees or payout delays.
              </p>
            </div>
          </div>

          {/* Card 2: Earned XP & Wall-Clock Study Analytics */}
          <div className="rounded-2xl bg-[#F4F5F7] p-6 sm:p-8 flex flex-col justify-between gap-6 overflow-hidden">
            <div className="relative h-52 flex items-center justify-center">
              <div className="w-56 rounded-2xl bg-[#0D1117] text-white p-4 -rotate-3 -translate-x-7 -translate-y-2">
                <p className="text-xs font-semibold leading-snug">
                  Earned XP engine that rewards{' '}
                  <span className="text-[#D7F952]">real practice</span>
                </p>
                <p className="text-[10px] text-white/55 mt-2">IST midnight rollover</p>
              </div>
              <div className="absolute w-64 rounded-2xl bg-white p-4 rotate-2 translate-x-5 translate-y-2 border border-[#E6EAF0]">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#0D1117]">Weekly Game &amp; Quiz XP</span>
                  <span className="font-bold text-[#0F8A43] tabular-nums">+450 XP</span>
                </div>
                <div className="mt-3 h-20 flex items-end justify-between gap-2 px-1">
                  {[42, 68, 54, 86, 74, 95].map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t-md"
                      style={{
                        height: `${h}%`,
                        backgroundColor: i === 5 ? '#D7F952' : '#1C88E5',
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg sm:text-xl font-bold text-[#0D1117]">
                Earned XP &amp; accurate active time
              </h3>
              <p className="text-xs sm:text-sm text-[#5A6475] leading-relaxed font-[family-name:var(--font-inter)]">
                Tracks every second students spend practicing games and quizzes so faculty see honest effort, streaks, and leaderboards.
              </p>
            </div>
          </div>

          {/* Card 3: White-Label Branding Studio */}
          <div className="rounded-2xl bg-[#F4F5F7] p-6 sm:p-8 flex flex-col justify-between gap-6 overflow-hidden">
            <div className="relative h-52 flex flex-col items-center justify-center gap-3">
              <div className="flex flex-wrap justify-center gap-2">
                {['Own Logo', 'Exact Hex Colors', 'Custom Subdomain', 'RLS Data Isolation'].map(
                  (pill) => (
                    <span
                      key={pill}
                      className="px-3 py-1 rounded-full bg-white border border-[#E4E8F0] text-[11px] font-semibold text-[#232B3A]"
                    >
                      {pill}
                    </span>
                  )
                )}
              </div>
              <div className="w-64 rounded-2xl bg-white border border-[#E4E8F0] p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[#0969BE] text-white flex items-center justify-center">
                    <Palette className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#0D1117]">Branding Studio</p>
                    <p className="text-[10px] font-mono text-[#5A6475]">name.shineyourskill.com</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#D7F952] text-[#0D1117] text-[10px] font-bold">
                  Live
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg sm:text-xl font-bold text-[#0D1117]">
                Instant own coaching website
              </h3>
              <p className="text-xs sm:text-sm text-[#5A6475] leading-relaxed font-[family-name:var(--font-inter)]">
                Upload any center&apos;s logo, pick primary and secondary hex colors, and launch your own branded coaching website in under 2 minutes.
              </p>
            </div>
          </div>

          {/* Card 4: Concentric Rotating 5-Role Orbit Ecosystem */}
          <div className="rounded-2xl bg-[#F4F5F7] p-6 sm:p-8 flex flex-col justify-between gap-6 overflow-hidden">
            <div className="relative h-56 flex items-center justify-center">
              {/* Rotating Concentric Orbit Rings */}
              <div
                ref={orbitRingOuterRef}
                className="absolute w-48 h-48 rounded-full border border-dashed border-[#BFC8D8] will-change-transform"
              >
                <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#1C88E5]" />
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#D7F952] ring-1 ring-[#0D1117]/20" />
              </div>
              <div
                ref={orbitRingInnerRef}
                className="absolute w-32 h-32 rounded-full border border-dashed border-[#CBD3E1] bg-white/60 will-change-transform"
              />

              {/* Stationary Central Shine Your Skill Core Icon */}
              <div className="relative z-10 w-14 h-14 rounded-2xl bg-[#0D1117] p-2.5 flex items-center justify-center shadow-md">
                <img
                  src={PLATFORM_CONFIG.logos.symbolColorDark}
                  alt="Shine Your Skill"
                  className="w-full h-full object-contain"
                />
              </div>

              {/* 5 Orbiting Upright Role Pills */}
              <div
                ref={(el) => {
                  orbitPillRefs.current[0] = el;
                }}
                style={{ transform: 'translate3d(114px, 0px, 0)' }}
                className="absolute z-20 px-2.5 py-1.5 rounded-full bg-white border border-[#E4E8F0] shadow-[0_6px_16px_rgba(13,17,23,0.06)] flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap will-change-transform"
              >
                <GraduationCap className="w-3.5 h-3.5 text-[#0969BE]" />
                <span>Student</span>
                <span className="text-[#0F8A43] font-bold">+150 XP</span>
              </div>

              <div
                ref={(el) => {
                  orbitPillRefs.current[1] = el;
                }}
                style={{ transform: 'translate3d(35px, 70px, 0)' }}
                className="absolute z-20 px-2.5 py-1.5 rounded-full bg-white border border-[#E4E8F0] shadow-[0_6px_16px_rgba(13,17,23,0.06)] flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap will-change-transform"
              >
                <Users className="w-3.5 h-3.5 text-[#0D1117]" />
                <span>Teacher</span>
                <span className="px-1.5 py-0.2 rounded bg-[#D7F952] text-[#0D1117] text-[9px] font-bold">
                  Live
                </span>
              </div>

              <div
                ref={(el) => {
                  orbitPillRefs.current[2] = el;
                }}
                style={{ transform: 'translate3d(-92px, 43px, 0)' }}
                className="absolute z-20 px-2.5 py-1.5 rounded-full bg-[#0D1117] text-white shadow-[0_8px_18px_rgba(13,17,23,0.16)] flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap will-change-transform"
              >
                <Building2 className="w-3.5 h-3.5 text-[#D7F952]" />
                <span>Admin</span>
                <span className="text-[#D7F952] text-[10px] font-bold">Control</span>
              </div>

              <div
                ref={(el) => {
                  orbitPillRefs.current[3] = el;
                }}
                style={{ transform: 'translate3d(-92px, -43px, 0)' }}
                className="absolute z-20 px-2.5 py-1.5 rounded-full bg-white border border-[#E4E8F0] shadow-[0_6px_16px_rgba(13,17,23,0.06)] flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap will-change-transform"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#0F8A43]" />
                <span>Parent</span>
                <span className="text-[#5A6475] text-[10px]">PDF Receipt</span>
              </div>

              <div
                ref={(el) => {
                  orbitPillRefs.current[4] = el;
                }}
                style={{ transform: 'translate3d(35px, -70px, 0)' }}
                className="absolute z-20 px-2.5 py-1.5 rounded-full bg-white border border-[#E4E8F0] shadow-[0_6px_16px_rgba(13,17,23,0.06)] flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap will-change-transform"
              >
                <Layers className="w-3.5 h-3.5 text-[#0969BE]" />
                <span>CRM</span>
                <span className="text-[#0F8A43] text-[10px] font-bold">Leads</span>
              </div>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg sm:text-xl font-bold text-[#0D1117]">
                Connected 5-role intelligence
              </h3>
              <p className="text-xs sm:text-sm text-[#5A6475] leading-relaxed font-[family-name:var(--font-inter)]">
                Students practice, teachers mark attendance, parents get 1-tap WhatsApp updates, admins control batches &amp; fees, and CRM tracks admissions in sync.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          6. 3-COLUMN PRICING (#pricing — Middle Plan Full Electric Lime)
         ===================================================================== */}
      <section id="pricing" className="max-w-6xl mx-auto px-5 py-12 sm:py-20 space-y-12">
        <div className="max-w-2xl mx-auto text-center space-y-4">
          <h2 className="text-[clamp(1.85rem,3.6vw,2.75rem)] leading-[1.12] tracking-[-0.03em] font-semibold text-[#0D1117]">
            Flexible plans built for every stage of coaching growth
          </h2>
          <p className="text-sm sm:text-base text-[#5A6475] font-[family-name:var(--font-inter)]">
            Transparent monthly plans in INR. Zero per-student fee commissions.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl p-7 sm:p-8 flex flex-col justify-between gap-7 ${
                plan.featured
                  ? 'bg-[#D7F952] text-[#0D1117]'
                  : 'bg-[#F4F5F7] text-[#0D1117]'
              }`}
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      plan.featured
                        ? 'bg-[#0D1117] text-[#D7F952]'
                        : 'bg-[#D7F952] text-[#0D1117]'
                    }`}
                  >
                    <Sparkles className="w-5 h-5" />
                  </span>
                  {plan.featured && (
                    <span className="px-3 py-1 rounded-full bg-[#0D1117] text-white font-[family-name:var(--font-geist-mono)] text-[10px] font-medium uppercase tracking-[0.12em]">
                      Most Popular
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="font-[family-name:var(--font-geist-mono)] text-xs font-semibold uppercase tracking-[0.12em] text-[#353E4D]">
                    {plan.name}
                  </h3>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-4xl font-bold tracking-tight tabular-nums">
                      {plan.price}
                    </span>
                    <span className="text-xs font-medium text-[#4B5565]">{plan.period}</span>
                  </div>
                  <p className="mt-2 text-xs sm:text-sm text-[#3E4756] font-[family-name:var(--font-inter)]">
                    {plan.tagline}
                  </p>
                </div>

                <ul className="space-y-2.5 pt-2 border-t border-black/10">
                  {plan.items.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-xs sm:text-sm text-[#18202C] font-[family-name:var(--font-inter)]"
                    >
                      <Check className="w-4 h-4 shrink-0 mt-0.5 text-[#0D1117]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href={WHATSAPP_DEMO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-full bg-[#0D1117] hover:bg-[#1D2432] text-white font-[family-name:var(--font-geist-mono)] text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors"
              >
                <span>Get Started</span>
                <ArrowUpRight className="w-4 h-4 text-[#D7F952]" />
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================================
          7. FLAGSHIP PROOF + INTERACTIVE ACADEMY PORTAL FINDER (#academies)
         ===================================================================== */}
      <section id="academies" className="max-w-6xl mx-auto px-5 py-12 sm:py-20 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <h2 className="text-[clamp(1.85rem,3.4vw,2.6rem)] leading-[1.12] tracking-[-0.03em] font-semibold text-[#0D1117]">
              Live academies running on Shine Your Skill
            </h2>
            <p className="text-sm sm:text-base text-[#5A6475] font-[family-name:var(--font-inter)]">
              Explore our flagship campus portal or jump straight into your own coaching center.
            </p>
          </div>
          <Link
            href="/auth"
            prefetch={false}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0D1117] hover:bg-[#1C2432] text-white font-[family-name:var(--font-geist-mono)] text-[11px] font-medium uppercase tracking-[0.12em] self-start sm:self-auto"
          >
            <span>All Role Logins</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#D7F952]" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Flagship Photo Spotlight Card */}
          <div className="lg:col-span-7 rounded-2xl overflow-hidden relative min-h-[360px] flex flex-col justify-end p-6 sm:p-8 text-white bg-[#0D1117]">
            <Image
              src="/landing/coaching-studio.jpg"
              alt="Fuzion Academy classroom"
              fill
              loading="lazy"
              sizes="(max-width: 1024px) 100vw, 680px"
              quality={75}
              className="object-cover opacity-75"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(13,17,23,0.12) 0%, rgba(13,17,23,0.88) 72%, rgba(13,17,23,0.96) 100%)',
              }}
            />

            <div className="relative z-10 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center">
                  <img
                    src="/logo/Icon.png"
                    alt="Fuzion Academy"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#D7F952] text-[#0D1117] font-[family-name:var(--font-geist-mono)] text-[10px] font-bold uppercase tracking-[0.1em]">
                    Flagship Campus
                  </span>
                  <h3 className="text-2xl font-bold tracking-tight mt-1">Fuzion Academy</h3>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-white/85 max-w-xl leading-relaxed font-[family-name:var(--font-inter)]">
                 Spoken English, Soft Skills &amp; IELTS batches powered daily by Shine Your Skill — featuring 200+ interactive games, 120+ PDFs, and automated parent WhatsApp updates.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-white/75 inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#D7F952]" />
                  {PLATFORM_CONFIG.flagshipAcademy.location}
                </span>

                <Link
                  href="/c/fuzion-academy"
                  className="inline-flex items-center gap-2 pl-5 pr-2 py-1.5 rounded-full bg-[#D7F952] hover:bg-[#CBF33A] text-[#0D1117] font-[family-name:var(--font-geist-mono)] text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors"
                >
                  <span>Open Fuzion Portal</span>
                  <span className="w-7 h-7 rounded-full bg-[#0D1117] text-white flex items-center justify-center">
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              </div>
            </div>
          </div>

          {/* Interactive Academy Portal Finder */}
          <div className="lg:col-span-5 rounded-2xl bg-[#F4F5F7] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <span className="w-11 h-11 rounded-xl bg-[#0D1117] text-[#D7F952] flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </span>
              <h3 className="text-xl font-bold tracking-tight text-[#0D1117]">
                Find your coaching center
              </h3>
              <p className="text-xs sm:text-sm text-[#5A6475] leading-relaxed font-[family-name:var(--font-inter)]">
                Already enrolled as a student, parent, teacher, or center owner? Enter your academy slug to open your branded login portal.
              </p>
            </div>

            <form onSubmit={handleFindAcademy} className="space-y-3">
              <label htmlFor="academy-slug-search" className="sr-only">
                Coaching center slug
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-[#7D8799] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="academy-slug-search"
                  type="text"
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value)}
                  placeholder="e.g. fuzion-academy or wisdom-academy"
                  className="w-full rounded-xl border border-[#DCE1EA] bg-white pl-10 pr-4 py-3 text-xs sm:text-sm text-[#0D1117] placeholder:text-[#8C95A6] focus:outline-none focus:ring-2 focus:ring-[#0969BE]"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#0D1117] hover:bg-[#1C2432] text-white font-[family-name:var(--font-geist-mono)] text-[11px] font-semibold uppercase tracking-[0.13em] transition-colors cursor-pointer"
              >
                <span>Open Center Portal</span>
                <ArrowRight className="w-4 h-4 text-[#D7F952]" />
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#697386] font-medium">Live portals:</span>
              <Link
                href="/c/fuzion-academy"
                prefetch={false}
                className="px-3 py-1 rounded-full bg-white border border-[#DCE1EA] font-semibold text-[#0D1117] hover:border-[#0969BE]"
              >
                fuzion-academy
              </Link>
              <Link
                href="/c/wisdom-academy"
                prefetch={false}
                className="px-3 py-1 rounded-full bg-white border border-[#DCE1EA] font-semibold text-[#0D1117] hover:border-[#0969BE]"
              >
                wisdom-academy
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          8. FULL-WIDTH SKY & MEADOW BOTTOM CTA BANNER
         ===================================================================== */}
      <div className="max-w-[1380px] mx-auto px-2.5 sm:px-4 lg:px-6 pt-4 pb-3">
        <section className="relative rounded-[28px] sm:rounded-[34px] overflow-hidden min-h-[370px] sm:min-h-[410px] flex items-center px-6 sm:px-12 lg:px-16 py-12 text-white bg-[#0B72C6]">
          <Image
            src="/landing/cta-sky-meadow.jpg"
            alt=""
            aria-hidden="true"
            fill
            loading="lazy"
            sizes="(max-width: 1400px) 100vw, 1380px"
            quality={75}
            className="object-cover object-bottom pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, rgba(6, 56, 108, 0.72) 0%, rgba(9, 88, 162, 0.42) 55%, rgba(9, 88, 162, 0.1) 100%)',
            }}
          />

          <div className="relative z-10 max-w-xl space-y-5">
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-semibold">
              <span className="flex -space-x-1.5">
                <span className="w-5 h-5 rounded-full bg-[#D7F952] text-[#0D1117] text-[9px] font-bold flex items-center justify-center">
                  FA
                </span>
                <span className="w-5 h-5 rounded-full bg-white text-[#0D1117] text-[9px] font-bold flex items-center justify-center">
                  WA
                </span>
                <span className="w-5 h-5 rounded-full bg-[#0D1117] text-white text-[9px] font-bold flex items-center justify-center">
                  +
                </span>
              </span>
              <span>White-label onboarding in under 10 minutes</span>
            </div>

            <h2 className="text-[clamp(1.85rem,3.8vw,2.95rem)] leading-[1.1] tracking-[-0.03em] font-semibold">
              Combine great teaching with effortless automation
            </h2>

            <p className="text-sm sm:text-base text-white/90 leading-relaxed font-[family-name:var(--font-inter)]">
              Launch your coaching center&apos;s own subdomain, branded login portals, 200+ interactive games, and 0%-commission UPI fee receipts today.
            </p>

            <div className="pt-1">
              <a
                href={WHATSAPP_DEMO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3 pl-6 pr-2 py-2 rounded-full bg-[#D7F952] hover:bg-[#CBF33A] text-[#0D1117] font-[family-name:var(--font-geist-mono)] text-[12px] font-semibold uppercase tracking-[0.14em] transition-transform active:scale-[0.99]"
              >
                <span>Get Started</span>
                <span className="w-8 h-8 rounded-full bg-[#0D1117] text-white flex items-center justify-center">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </a>
            </div>
          </div>
        </section>
      </div>

      {/* =====================================================================
          9. ROUNDED NEAR-BLACK FOOTER CONTAINER
         ===================================================================== */}
      <div className="max-w-[1380px] mx-auto px-2.5 sm:px-4 lg:px-6 pb-4 sm:pb-6">
        <footer className="rounded-[28px] sm:rounded-[34px] bg-[#0D1117] text-white px-6 sm:px-12 lg:px-16 pt-12 sm:pt-16 pb-8 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 justify-between">
            {/* Left Brand + Working WhatsApp Demo Request Input */}
            <div className="lg:col-span-5 space-y-5">
              <img
                src={PLATFORM_CONFIG.logos.horizontalWhiteReversed}
                alt={PLATFORM_CONFIG.name}
                className="h-8 w-auto"
              />
              <p className="text-xs sm:text-sm text-white/65 max-w-sm leading-relaxed font-[family-name:var(--font-inter)]">
                {PLATFORM_CONFIG.tagline}. Helping teachers and coaching institutes scale enrollments, fee collection, and student outcomes under their own brand.
              </p>

              <div className="space-y-2.5 pt-1">
                <p className="text-sm font-semibold text-white">
                  Request a free white-label walkthrough
                </p>
                <form
                  onSubmit={handleFooterCallback}
                  className="flex items-center rounded-full bg-white/8 border border-white/15 p-1.5 max-w-md focus-within:border-[#D7F952]"
                >
                  <label htmlFor="footer-academy-name" className="sr-only">
                    Your coaching center name
                  </label>
                  <input
                    id="footer-academy-name"
                    type="text"
                    value={callbackInput}
                    onChange={(e) => setCallbackInput(e.target.value)}
                    placeholder="Enter your coaching center name"
                    className="flex-1 bg-transparent px-4 py-2 text-xs sm:text-sm text-white placeholder:text-white/45 focus:outline-none min-w-0"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full bg-[#D7F952] hover:bg-[#CBF33A] text-[#0D1117] font-[family-name:var(--font-geist-mono)] text-[11px] font-semibold uppercase tracking-[0.12em] shrink-0 cursor-pointer transition-colors"
                  >
                    <span>Book</span>
                    <span className="w-6 h-6 rounded-full bg-[#0D1117] text-white flex items-center justify-center">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                </form>
              </div>
            </div>

            {/* Right 3 Link Columns */}
            <div className="lg:col-span-6 lg:col-start-7 grid grid-cols-2 sm:grid-cols-3 gap-8 text-xs sm:text-sm">
              <div className="space-y-3">
                <p className="font-[family-name:var(--font-geist-mono)] text-[11px] uppercase tracking-[0.14em] text-white/45">
                  Platform
                </p>
                <ul className="space-y-2.5 text-white/80">
                  <li>
                    <a href="#modules" className="hover:text-[#D7F952] transition-colors">
                      ERP &amp; LMS Modules
                    </a>
                  </li>
                  <li>
                    <a href="#ecosystem" className="hover:text-[#D7F952] transition-colors">
                      5-Role Ecosystem
                    </a>
                  </li>
                  <li>
                    <a href="#pricing" className="hover:text-[#D7F952] transition-colors">
                      Pricing Plans
                    </a>
                  </li>
                  <li>
                    <a
                      href={WHATSAPP_DEMO_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#D7F952] transition-colors"
                    >
                      WhatsApp Demo
                    </a>
                  </li>
                </ul>
              </div>

              <div className="space-y-3">
                <p className="font-[family-name:var(--font-geist-mono)] text-[11px] uppercase tracking-[0.14em] text-white/45">
                  Academies
                </p>
                <ul className="space-y-2.5 text-white/80">
                  <li>
                    <Link href="/c/fuzion-academy" prefetch={false} className="hover:text-[#D7F952] transition-colors">
                      Fuzion Academy
                    </Link>
                  </li>
                  <li>
                    <Link href="/c/wisdom-academy" prefetch={false} className="hover:text-[#D7F952] transition-colors">
                      Wisdom Academy
                    </Link>
                  </li>
                  <li>
                    <Link href="/level-test" prefetch={false} className="hover:text-[#D7F952] transition-colors">
                      Free English Test
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="space-y-3">
                <p className="font-[family-name:var(--font-geist-mono)] text-[11px] uppercase tracking-[0.14em] text-white/45">
                  Portals
                </p>
                <ul className="space-y-2.5 text-white/80">
                  <li>
                    <Link href="/auth/student/login" prefetch={false} className="hover:text-[#D7F952] transition-colors">
                      Student Login
                    </Link>
                  </li>
                  <li>
                    <Link href="/auth/teacher/login" prefetch={false} className="hover:text-[#D7F952] transition-colors">
                      Teacher Login
                    </Link>
                  </li>
                  <li>
                    <Link href="/auth/parent/login" prefetch={false} className="hover:text-[#D7F952] transition-colors">
                      Parent Portal
                    </Link>
                  </li>
                  <li>
                    <Link href="/auth/admin/login" prefetch={false} className="hover:text-[#D7F952] transition-colors">
                      Academy Owner
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/50">
            <span>{PLATFORM_CONFIG.domain} • Online Learning ERP &amp; LMS</span>
            <span>© 2026 {PLATFORM_CONFIG.name}. All rights reserved.</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
