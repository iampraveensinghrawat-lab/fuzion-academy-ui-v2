'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  Check,
  FileText,
  Gamepad2,
  GraduationCap,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  QrCode,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { PLATFORM_CONFIG } from '@/lib/platformConfig';
import { useAuthStore } from '@/lib/authStore';
import {
  createEnergyFibresEngine,
  createMonotoneTrack,
  scrollToTau,
  smoothStep,
  type EnergyFibresEngine,
} from './EnergyFibresCanvas';

const STORY_UNITS = 18;
const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

const WHATSAPP_DEMO_URL =
  'https://wa.me/919582774387?text=' +
  encodeURIComponent(
    'Hi! I would like to launch my coaching center on Shine Your Skill (Online Learning ERP & LMS). Please share a free demo.'
  );

const DASH_TILT_TRACK = createMonotoneTrack([
  [19.3, 0.0],
  [20.2, 0.45],
  [21.4, 0.85],
  [22.6, 1.0],
]);

const PLANS = [
  {
    name: 'Starter',
    price: '₹1,499',
    period: '/month',
    tagline: 'For growing coaching centers launching digitally.',
    featured: false,
    items: [
      'Up to 200 students & 10 teachers',
      'Branded /c/your-academy portal',
      'Attendance, batches & fee receipts',
      '1-tap WhatsApp parent alerts',
      'Parent & Student portals',
    ],
  },
  {
    name: 'Pro',
    price: '₹2,999',
    period: '/month',
    tagline: 'Most popular for multi-batch institutes.',
    featured: true,
    items: [
      'Up to 500 students & 25 teachers',
      'Custom subdomain (name.shineyourskill.com)',
      '200+ interactive games & XP engine',
      'AI CRM & lead pipeline',
      'Live online classes (Zoom / Meet)',
      'PDF fee receipts with own UPI QR',
    ],
  },
  {
    name: 'White-Label',
    price: '₹5,999',
    period: '/month',
    tagline: 'Full brand ownership for flagship academies.',
    featured: false,
    items: [
      'Up to 1,000+ students & 40+ teachers',
      'Delegated Branding Studio (logo & hex colors)',
      'All ERP, LMS, CRM & AI features unlocked',
      'Custom domain mapping support',
      'Priority onboarding & support',
    ],
  },
];

function renderScrambleText(
  el: HTMLElement | null,
  target: string,
  progress: number,
  seedOffset: number,
  reducedMotion: boolean
): void {
  if (!el) return;
  if (reducedMotion || progress >= 1) {
    if (el.textContent !== target) el.textContent = target;
    return;
  }
  if (progress <= 0) {
    if (el.textContent !== '') el.textContent = '';
    return;
  }

  const len = target.length;
  const resolvedCount = Math.floor(progress * (len + 4));
  let out = '';
  for (let i = 0; i < len; i++) {
    const ch = target[i];
    if (ch === ' ') {
      out += ' ';
      continue;
    }
    if (i < resolvedCount) {
      out += ch;
    } else {
      const idx = Math.floor(Math.abs(Math.sin(i * 12.9898 + seedOffset * 78.233)) * SCRAMBLE_CHARS.length);
      out += SCRAMBLE_CHARS[idx % SCRAMBLE_CHARS.length];
    }
  }
  el.textContent = out;
}

export default function ShineYourSkillScrollLanding() {
  const router = useRouter();
  const { currentUser } = useAuthStore();
  const [slugInput, setSlugInput] = useState('');
  const [webglReady, setWebglReady] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  // Story DOM refs (updated directly in rAF loop to prevent per-frame React renders)
  const heroWrapRef = useRef<HTMLDivElement | null>(null);
  const heroEyeRef = useRef<HTMLSpanElement | null>(null);
  const heroLine1Ref = useRef<HTMLSpanElement | null>(null);
  const heroLine2Ref = useRef<HTMLSpanElement | null>(null);
  const heroDescRef = useRef<HTMLParagraphElement | null>(null);
  const heroPrimaryBtnRef = useRef<HTMLAnchorElement | null>(null);
  const heroSecondaryBtnRef = useRef<HTMLAnchorElement | null>(null);

  const secBWrapRef = useRef<HTMLDivElement | null>(null);
  const secBEyeRef = useRef<HTMLSpanElement | null>(null);
  const secBLine1Ref = useRef<HTMLSpanElement | null>(null);
  const secBLine2Ref = useRef<HTMLSpanElement | null>(null);
  const secBDescRef = useRef<HTMLParagraphElement | null>(null);

  const secCWrapRef = useRef<HTMLDivElement | null>(null);
  const secCEyeRef = useRef<HTMLSpanElement | null>(null);
  const secCLine1Ref = useRef<HTMLSpanElement | null>(null);
  const secCLine2Ref = useRef<HTMLSpanElement | null>(null);

  const dashWrapRef = useRef<HTMLDivElement | null>(null);
  const dashCardRef = useRef<HTMLDivElement | null>(null);

  const dashboardHref = useMemo(() => {
    if (!currentUser) return null;
    if (currentUser.role === 'admin') return '/admin/dashboard';
    if (currentUser.role === 'teacher') return '/teacher/dashboard';
    if (currentUser.role === 'parent') return '/parent/dashboard';
    return '/student/dashboard';
  }, [currentUser]);

  const scrollToBeat = (storyUnit: number) => {
    const k = window.innerHeight * 0.22;
    const top = (trackRef.current?.offsetTop ?? 0) + storyUnit * k;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let engine: EnergyFibresEngine | null = null;
    engine = createEnergyFibresEngine(canvas);
    if (!engine) {
      setWebglReady(false);
    }

    const handleResize = () => {
      if (!engine) return;
      engine.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;
    let sSm = 0;

    const tick = (now: number) => {
      const dt = Math.min(64, Math.max(1, now - lastTs));
      lastTs = now;
      const elapsed = (now - startTs) / 1000;
      const introTime = prefersReduced ? 10 : elapsed;

      const vh = Math.max(1, window.innerHeight);
      const k = vh * 0.22;
      const maxScrollY = STORY_UNITS * k;
      const rawScrollY = Math.max(0, window.scrollY - (trackRef.current?.offsetTop ?? 0));
      const targetS = Math.max(0, Math.min(STORY_UNITS, rawScrollY / k));

      if (prefersReduced) {
        sSm = targetS;
      } else {
        sSm = targetS + (sSm - targetS) * Math.exp(-dt / 150);
      }

      const tau = scrollToTau(sSm);
      const scrollNorm = maxScrollY > 0 ? Math.min(1, rawScrollY / maxScrollY) : 0;

      // 1. Render WebGL2 Fibre Scene
      if (engine) {
        engine.render(tau, introTime, scrollNorm, elapsed);
      }

      // 2. Nav load fade-in (0.067 - 0.13s)
      if (navRef.current) {
        const navOp = prefersReduced ? 1 : smoothStep(0.067, 0.25, introTime);
        navRef.current.style.opacity = String(navOp);
      }

      // 3. Hero load intro + scroll exit (tau 3.6 - 3.95)
      const heroExit = smoothStep(3.6, 3.95, tau);
      if (heroWrapRef.current) {
        const yOff = -heroExit * vh * 0.72;
        heroWrapRef.current.style.transform = `translate3d(0, ${yOff.toFixed(1)}px, 0)`;
        heroWrapRef.current.style.opacity = String(Math.max(0, 1 - heroExit));
        heroWrapRef.current.style.pointerEvents = heroExit > 0.65 ? 'none' : 'auto';
      }
      renderScrambleText(
        heroEyeRef.current,
        'ONLINE LEARNING ERP & LMS',
        (introTime - 0.13) / 0.72,
        elapsed * 4.5,
        prefersReduced
      );
      renderScrambleText(
        heroLine1Ref.current,
        'Run Your Entire Academy',
        (introTime - 0.18) / 0.78,
        elapsed * 5.2,
        prefersReduced
      );
      renderScrambleText(
        heroLine2Ref.current,
        'Under Your Own Brand.',
        (introTime - 0.42) / 0.78,
        elapsed * 5.8 + 1.3,
        prefersReduced
      );
      if (heroDescRef.current) {
        heroDescRef.current.style.opacity = String(
          prefersReduced ? 1 : smoothStep(0.95, 1.3, introTime)
        );
      }
      if (heroPrimaryBtnRef.current) {
        const p = prefersReduced ? 1 : 1 - Math.pow(1 - smoothStep(0.83, 1.13, introTime), 3);
        const insetRight = ((1 - p) * 100).toFixed(2);
        heroPrimaryBtnRef.current.style.clipPath = `inset(0 ${insetRight}% 0 0 round 999px)`;
        heroPrimaryBtnRef.current.style.opacity = p > 0.01 ? '1' : '0';
      }
      if (heroSecondaryBtnRef.current) {
        heroSecondaryBtnRef.current.style.opacity = String(
          prefersReduced ? 1 : smoothStep(1.15, 1.32, introTime)
        );
      }

      // 4. Section B: White-Label Platform (tau 4.8 - 7.9)
      const secBIn = smoothStep(4.75, 5.15, tau);
      const secBOut = smoothStep(7.0, 7.9, tau);
      const secBOp = Math.max(0, secBIn * (1 - secBOut));
      if (secBWrapRef.current) {
        const yOff = (1 - secBIn) * 28 - secBOut * vh * 0.35;
        secBWrapRef.current.style.transform = `translate3d(0, ${yOff.toFixed(1)}px, 0)`;
        secBWrapRef.current.style.opacity = String(secBOp);
      }
      const secBProg = (tau - 4.75) / 0.85;
      renderScrambleText(
        secBEyeRef.current,
        'WHITE-LABEL ARCHITECTURE',
        secBProg,
        elapsed * 4.2 + 2.1,
        prefersReduced
      );
      renderScrambleText(
        secBLine1Ref.current,
        'One Platform.',
        secBProg,
        elapsed * 4.8,
        prefersReduced
      );
      renderScrambleText(
        secBLine2Ref.current,
        'Every Coaching Center.',
        (tau - 5.02) / 0.85,
        elapsed * 5.1 + 3.4,
        prefersReduced
      );
      if (secBDescRef.current) {
        secBDescRef.current.style.opacity = String(
          prefersReduced ? secBOp : smoothStep(5.1, 5.55, tau) * (1 - secBOut)
        );
      }

      // 5. Section C: Under the Woven Hourglass (tau 14.0 - 16.45)
      const secCIn = smoothStep(13.85, 14.25, tau);
      const secCOut = smoothStep(15.75, 16.45, tau);
      const secCOp = Math.max(0, secCIn * (1 - secCOut));
      if (secCWrapRef.current) {
        const yOff = (1 - secCIn) * 24 - secCOut * vh * 0.25;
        secCWrapRef.current.style.transform = `translate3d(0, ${yOff.toFixed(1)}px, 0)`;
        secCWrapRef.current.style.opacity = String(secCOp);
      }
      const secCProg = (tau - 13.85) / 0.72;
      renderScrambleText(
        secCEyeRef.current,
        'BUILT FOR GROWTH',
        secCProg,
        elapsed * 4.4 + 4.7,
        prefersReduced
      );
      renderScrambleText(
        secCLine1Ref.current,
        'The Future of Coaching ERP',
        secCProg,
        elapsed * 5.0 + 1.2,
        prefersReduced
      );
      renderScrambleText(
        secCLine2Ref.current,
        'Starts Here.',
        (tau - 14.12) / 0.7,
        elapsed * 5.4 + 6.1,
        prefersReduced
      );

      // 6. Dashboard Card rising from radial iris (tau 19.3 - 22.6)
      const dashEase = DASH_TILT_TRACK.eval(tau);
      if (dashWrapRef.current && dashCardRef.current) {
        const dashOp = smoothStep(19.2, 20.0, tau);
        dashWrapRef.current.style.opacity = String(dashOp);
        dashWrapRef.current.style.pointerEvents = dashOp > 0.55 ? 'auto' : 'none';
        const translateY = (1 - dashEase) * vh * 0.62;
        const rotX = (1 - dashEase) * 48;
        dashCardRef.current.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, 0) rotateX(${rotX.toFixed(2)}deg)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      engine?.dispose();
    };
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

  return (
    <div
      className="min-h-screen w-full text-[#F8F7F4] selection:bg-[#F59E0B]/30 selection:text-white overflow-x-clip"
      style={{
        backgroundColor: '#0d111e',
        ['--u' as string]: 'min(calc(100vw / 1440), calc(100vh / 900))',
      }}
    >
      {/* Fixed Top Navigation */}
      <header
        ref={navRef}
        className="fixed top-0 left-0 right-0 z-40 transition-colors"
        style={{
          height: 'clamp(64px, calc(92 * var(--u)), 84px)',
          background:
            'linear-gradient(180deg, rgba(13, 17, 30, 0.82) 0%, rgba(13, 17, 30, 0) 100%)',
        }}
      >
        <div className="max-w-[1440px] mx-auto h-full px-5 sm:px-8 lg:px-14 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0" aria-label={PLATFORM_CONFIG.name}>
            <img
              src={PLATFORM_CONFIG.logos.horizontalWhiteReversed}
              alt={PLATFORM_CONFIG.name}
              className="h-7 sm:h-8 w-auto"
            />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#F8F7F4]/78">
            <button
              type="button"
              onClick={() => scrollToBeat(2.5)}
              className="hover:text-[#F59E0B] transition-colors cursor-pointer"
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={() => scrollToBeat(10.5)}
              className="hover:text-[#F59E0B] transition-colors cursor-pointer"
            >
              Platform
            </button>
            <button
              type="button"
              onClick={() => scrollToBeat(18)}
              className="hover:text-[#F59E0B] transition-colors cursor-pointer"
            >
              Dashboard
            </button>
            <a href="#pricing" className="hover:text-[#F59E0B] transition-colors">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {dashboardHref ? (
              <Link
                href={dashboardHref}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F59E0B] hover:bg-[#D97706] text-[#111524] text-[11px] font-bold uppercase tracking-[0.06em] transition-colors"
              >
                <span>My Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/c/fuzion-academy"
                  className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F8F7F4]/90 transition-colors"
                >
                  Fuzion Academy
                </Link>
                <a
                  href={WHATSAPP_DEMO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center px-4 py-2 rounded-full bg-[#18224D]/90 hover:bg-[#18224D] border border-white/15 text-[11px] font-semibold uppercase tracking-[0.07em] text-white transition-colors"
                >
                  Get Started
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Scroll Story Track + Sticky WebGL2 Stage */}
      <div
        ref={trackRef}
        id="track"
        className="relative w-full"
        style={{ height: `calc(${STORY_UNITS} * 22vh + 100svh)` }}
      >
        <div
          id="stage"
          className="sticky top-0 h-[100svh] w-full overflow-hidden"
          style={{
            backgroundColor: '#0d111e',
            backgroundImage: webglReady
              ? undefined
              : 'radial-gradient(ellipse at 72% 45%, rgba(245, 158, 11, 0.22) 0%, rgba(24, 34, 77, 0.35) 36%, rgba(13, 17, 30, 1) 72%)',
          }}
        >
          {/* Full-screen WebGL2 Energy Fibres Canvas */}
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full block pointer-events-none"
            aria-hidden="true"
          />

          {/* Subtle vignette for guaranteed text contrast */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse at 20% 42%, rgba(13, 17, 30, 0.56) 0%, rgba(13, 17, 30, 0.14) 55%, rgba(13, 17, 30, 0.38) 100%)',
            }}
          />

          {/* BEAT 1: HERO */}
          <div
            ref={heroWrapRef}
            className="absolute inset-x-0 bottom-[10svh] md:bottom-auto md:top-1/2 md:-translate-y-[62%] px-5 sm:px-8 lg:px-16 z-20 will-change-transform"
          >
            <div className="max-w-[1440px] mx-auto">
              <div className="max-w-xl space-y-5">
                <div className="flex items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.24em] text-[#F59E0B]">
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-[#F59E0B] shrink-0" />
                  <span ref={heroEyeRef}>ONLINE LEARNING ERP &amp; LMS</span>
                </div>

                <h1 className="text-[clamp(2rem,4.6vw,3.45rem)] font-normal leading-[1.08] tracking-[-0.024em] text-[#F8F7F4]">
                  <span ref={heroLine1Ref} className="block">
                    Run Your Entire Academy
                  </span>
                  <span ref={heroLine2Ref} className="block text-[#fff1cf]">
                    Under Your Own Brand.
                  </span>
                </h1>

                <p
                  ref={heroDescRef}
                  className="text-sm sm:text-[15px] leading-relaxed text-[#F8F7F4]/68 max-w-md"
                >
                  A complete white-label coaching ERP &amp; LMS with branded portals, 200+ interactive games, UPI fee receipts, 1-tap WhatsApp alerts, and AI CRM.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    ref={heroPrimaryBtnRef}
                    href={WHATSAPP_DEMO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 pl-5 pr-2 py-2 rounded-full bg-[#F8F7F4] hover:bg-white text-[#111524] text-xs font-semibold uppercase tracking-[0.07em] transition-colors"
                  >
                    <span>Start Free Trial</span>
                    <span
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[#111524] font-bold text-base leading-none"
                      style={{
                        background:
                          'radial-gradient(circle at 35% 30%, #fff1cf 0%, #f59e0b 62%, #d97706 100%)',
                      }}
                    >
                      +
                    </span>
                  </a>
                  <Link
                    ref={heroSecondaryBtnRef}
                    href="/c/fuzion-academy"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#18224D]/80 hover:bg-[#18224D] border border-white/15 text-[#F8F7F4] text-xs font-semibold uppercase tracking-[0.07em] transition-colors"
                  >
                    <span>Visit Fuzion Academy</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* BEAT 2: WHITE-LABEL ARCHITECTURE (Section B) */}
          <div
            ref={secBWrapRef}
            className="absolute inset-x-0 bottom-[11svh] md:bottom-auto md:top-1/2 md:-translate-y-[32%] px-5 sm:px-8 lg:px-16 z-20 opacity-0 pointer-events-none will-change-transform"
          >
            <div className="max-w-[1440px] mx-auto">
              <div className="max-w-lg space-y-4">
                <div className="flex items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.24em] text-[#F59E0B]">
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-[#F59E0B] shrink-0" />
                  <span ref={secBEyeRef}>WHITE-LABEL ARCHITECTURE</span>
                </div>
                <h2 className="text-[clamp(1.75rem,3.6vw,2.65rem)] font-normal leading-[1.1] tracking-[-0.022em] text-[#F8F7F4]">
                  <span ref={secBLine1Ref} className="block">
                    One Platform.
                  </span>
                  <span ref={secBLine2Ref} className="block text-[#fff1cf]">
                    Every Coaching Center.
                  </span>
                </h2>
                <p
                  ref={secBDescRef}
                  className="text-sm sm:text-[15px] leading-relaxed text-[#F8F7F4]/68"
                >
                  Unify students, teachers, parents, attendance, fees, and admissions CRM in one isolated workspace — styled with each academy&apos;s own logo, hex colors, and custom subdomain.
                </p>
              </div>
            </div>
          </div>

          {/* BEAT 3: WOVEN HOURGLASS STATEMENT (Section C) */}
          <div
            ref={secCWrapRef}
            className="absolute inset-x-0 bottom-[10svh] md:bottom-auto md:top-[64%] px-5 sm:px-8 z-20 text-center opacity-0 pointer-events-none will-change-transform"
          >
            <div className="max-w-2xl mx-auto space-y-3.5">
              <div className="inline-flex items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.24em] text-[#F59E0B]">
                <span className="w-3.5 h-3.5 rounded-full border-2 border-[#F59E0B] shrink-0" />
                <span ref={secCEyeRef}>BUILT FOR GROWTH</span>
              </div>
              <h2 className="text-[clamp(1.6rem,3.2vw,2.45rem)] font-normal leading-[1.12] tracking-[-0.022em] text-[#F8F7F4]">
                <span ref={secCLine1Ref} className="block">
                  The Future of Coaching ERP
                </span>
                <span ref={secCLine2Ref} className="block text-[#fff1cf]">
                  Starts Here.
                </span>
              </h2>
            </div>
          </div>

          {/* BEAT 4: 3D PRODUCT DASHBOARD RISING FROM RADIAL IRIS */}
          <div
            ref={dashWrapRef}
            className="absolute inset-0 flex items-center justify-center px-3 sm:px-6 lg:px-10 pt-16 pb-6 z-30 opacity-0 pointer-events-none"
            style={{ perspective: '1400px' }}
          >
            <div
              ref={dashCardRef}
              className="w-full max-w-[1140px] rounded-2xl sm:rounded-3xl border border-[#F59E0B]/25 bg-[#111524]/92 backdrop-blur-xl shadow-2xl overflow-hidden origin-top will-change-transform"
              style={{
                boxShadow:
                  '0 -20px 80px rgba(245, 158, 11, 0.14), 0 30px 90px rgba(0, 0, 0, 0.65)',
              }}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
                {/* Sidebar (desktop) */}
                <div className="hidden lg:flex lg:col-span-3 flex-col justify-between p-5 border-r border-white/10 bg-[#0d111e]/60">
                  <div className="space-y-5">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={PLATFORM_CONFIG.logos.symbolColorDark}
                        alt=""
                        className="w-7 h-7"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {PLATFORM_CONFIG.name}
                        </p>
                        <p className="text-[10px] text-white/55 truncate">
                          ERP &amp; LMS Control
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      {[
                        { icon: LayoutDashboard, label: 'Command Center', active: true },
                        { icon: Gamepad2, label: '200+ ESL Games', active: false },
                        { icon: Users, label: 'Attendance & Batches', active: false },
                        { icon: QrCode, label: 'Fees & UPI QR', active: false },
                        { icon: TrendingUp, label: 'AI CRM & Leads', active: false },
                      ].map((item) => {
                        const Icon = item.icon;
                        return (
                          <div
                            key={item.label}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl font-medium ${
                              item.active
                                ? 'text-[#111524] font-bold'
                                : 'text-white/65'
                            }`}
                            style={
                              item.active
                                ? {
                                    background:
                                      'linear-gradient(90deg, #fff1cf 0%, #f59e0b 100%)',
                                  }
                                : undefined
                            }
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#18224D]/70 border border-white/10 p-3 text-[11px] text-white/75">
                    <p className="font-bold text-[#F59E0B]">Zero Commission</p>
                    <p className="mt-0.5 text-white/65">Direct UPI fee receipts to every center.</p>
                  </div>
                </div>

                {/* Main Dashboard Canvas */}
                <div className="lg:col-span-9 p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.18em] text-[#F59E0B] font-semibold">
                        Unified Workspace
                      </p>
                      <h3 className="text-base sm:text-xl font-bold text-white">
                        Shine Your Skill Command Center
                      </h3>
                    </div>
                    <div className="hidden sm:flex items-center gap-2 text-[10px] font-bold">
                      <span className="px-2.5 py-1 rounded-full bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
                        LIVE ERP
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-white/8 text-white/80 border border-white/10">
                        Multi-Tenant
                      </span>
                    </div>
                  </div>

                  {/* 4 KPIs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                    {[
                      { label: 'Interactive Games', value: '200+', sub: 'HTML5 XP Engine' },
                      { label: 'Study Library', value: '120+', sub: 'Curated PDFs' },
                      { label: 'Parent Updates', value: '1-Tap', sub: 'WhatsApp Alerts' },
                      { label: 'Data Isolation', value: '100%', sub: 'Per-Center RLS' },
                    ].map((kpi) => (
                      <div
                        key={kpi.label}
                        className="rounded-xl bg-[#0d111e]/80 border border-white/10 p-3 space-y-1"
                      >
                        <p className="text-[10px] text-white/55 font-medium truncate">{kpi.label}</p>
                        <p className="text-lg sm:text-xl font-extrabold text-[#fff1cf]">{kpi.value}</p>
                        <p className="text-[10px] text-[#F59E0B] truncate">{kpi.sub}</p>
                      </div>
                    ))}
                  </div>

                  {/* Flagship Highlight Strip */}
                  <div className="rounded-xl bg-[#18224D]/85 border border-[#F59E0B]/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-white p-1 shrink-0 flex items-center justify-center">
                        <img
                          src="/logo/Icon.png"
                          alt="Fuzion Academy"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          Flagship Academy: Fuzion Academy
                        </p>
                        <p className="text-[11px] font-mono text-[#F59E0B] truncate">
                          fuzion.shineyourskill.com
                        </p>
                      </div>
                    </div>
                    <Link
                      href="/c/fuzion-academy"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F59E0B] hover:bg-[#D97706] text-[#111524] text-[11px] font-bold transition-colors shrink-0"
                    >
                      <span>Open Fuzion Portal</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {/* Chart + Activity */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-7 rounded-xl bg-[#0d111e]/75 border border-white/10 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-white">Weekly Engagement</p>
                        <span className="text-[10px] text-white/55">Games &amp; Practice</span>
                      </div>
                      <div className="h-28 flex items-end justify-between gap-3 pt-2 px-1">
                        {[
                          { label: 'Mon', h: 86 },
                          { label: 'Tue', h: 64 },
                          { label: 'Wed', h: 78 },
                          { label: 'Thu', h: 52 },
                          { label: 'Fri', h: 42 },
                        ].map((bar) => (
                          <div key={bar.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                            <div
                              className="w-full max-w-[44px] rounded-t-lg"
                              style={{
                                height: `${bar.h}%`,
                                background:
                                  'linear-gradient(180deg, #fff1cf 0%, #f59e0b 55%, #9a5204 100%)',
                              }}
                            />
                            <span className="text-[10px] text-white/55">{bar.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="md:col-span-5 rounded-xl bg-[#0d111e]/75 border border-white/10 p-4 space-y-2.5">
                      <p className="text-xs font-bold text-white">Role Portals</p>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {[
                          { icon: GraduationCap, title: 'Student', sub: 'Games & XP' },
                          { icon: Users, title: 'Faculty', sub: 'Attendance' },
                          { icon: ShieldCheck, title: 'Parent', sub: 'Fee Receipts' },
                          { icon: MessageCircle, title: 'Admin CRM', sub: 'WhatsApp Hub' },
                        ].map((tile) => {
                          const Icon = tile.icon;
                          return (
                            <div
                              key={tile.title}
                              className="rounded-lg bg-white/5 border border-white/10 p-2.5 space-y-0.5"
                            >
                              <Icon className="w-3.5 h-3.5 text-[#F59E0B]" />
                              <p className="font-bold text-white">{tile.title}</p>
                              <p className="text-[10px] text-white/55">{tile.sub}</p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Post-Film Sections in the Exact Same Obsidian Ink + Midnight Indigo + Amber World */}
      <main className="relative z-10 bg-[#0d111e] border-t border-white/10">
        {/* Flagship Academy + Portal Finder */}
        <section id="flagship" className="py-16 sm:py-24 px-5 sm:px-8 lg:px-14">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 rounded-3xl bg-[#18224D]/75 border border-white/12 p-7 sm:p-10 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] text-[11px] font-bold">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Flagship Academy Inside Shine Your Skill</span>
                </div>
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-white p-1.5 shrink-0 flex items-center justify-center">
                    <img
                      src="/logo/Icon.png"
                      alt="Fuzion Academy"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                      Fuzion Academy
                    </h2>
                    <p className="text-xs sm:text-sm text-white/70 flex items-center gap-1.5 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                      <span>{PLATFORM_CONFIG.flagshipAcademy.location}</span>
                    </p>
                  </div>
                </div>
                <p className="text-sm text-white/75 leading-relaxed max-w-xl">
                  Built and used daily at Fuzion Academy for Spoken English, Soft Skills, IELTS preparation, 200+ interactive games, 120+ study PDFs, and real-time IST active study tracking.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/c/fuzion-academy"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#F59E0B] hover:bg-[#D97706] text-[#111524] text-xs sm:text-sm font-bold transition-colors"
                >
                  <span>Open Fuzion Academy Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/auth"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/8 hover:bg-white/14 border border-white/15 text-white text-xs sm:text-sm font-semibold transition-colors"
                >
                  <span>Direct Login</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-3xl bg-[#111524] border border-white/12 p-7 sm:p-10 flex flex-col justify-between gap-6">
              <div className="space-y-2.5">
                <span className="w-10 h-10 rounded-2xl bg-[#18224D] border border-white/10 text-[#F59E0B] flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </span>
                <h3 className="text-xl font-bold text-white">Find Your Coaching Center</h3>
                <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
                  Student, parent, teacher, or academy owner? Enter your center slug to open your branded login portal directly.
                </p>
              </div>

              <form onSubmit={handleFindAcademy} className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="e.g. fuzion-academy or wisdom-academy"
                    className="w-full rounded-xl border border-white/15 bg-[#0d111e] pl-10 pr-3.5 py-3 text-xs sm:text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111524] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <span>Open Center Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-white/45 font-medium">Quick links:</span>
                <Link
                  href="/c/fuzion-academy"
                  className="px-2.5 py-1 rounded-full bg-white/6 border border-white/12 font-semibold text-[#fff1cf] hover:border-[#F59E0B]/50"
                >
                  fuzion-academy
                </Link>
                <Link
                  href="/c/wisdom-academy"
                  className="px-2.5 py-1 rounded-full bg-white/6 border border-white/12 font-semibold text-[#fff1cf] hover:border-[#F59E0B]/50"
                >
                  wisdom-academy
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="py-16 sm:py-24 px-5 sm:px-8 lg:px-14 border-t border-white/10">
          <div className="max-w-7xl mx-auto space-y-10">
            <div className="max-w-2xl space-y-2.5">
              <div className="flex items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.24em] text-[#F59E0B]">
                <span className="w-3.5 h-3.5 rounded-full border-2 border-[#F59E0B] shrink-0" />
                <span>Simple Pricing</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Built for Indian coaching centers
              </h2>
              <p className="text-sm sm:text-base text-white/65">
                Start small and scale seamlessly as enrollments grow. Direct UPI collection — zero per-student commission cuts.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`rounded-3xl p-7 flex flex-col justify-between gap-6 border ${
                    plan.featured
                      ? 'bg-[#18224D] border-[#F59E0B]/45 shadow-xl'
                      : 'bg-[#111524] border-white/12'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-white">{plan.name}</h3>
                      {plan.featured && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B] text-[#111524]">
                          POPULAR
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                        {plan.price}
                      </span>
                      <span className="text-xs font-semibold text-white/60">{plan.period}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-white/70">{plan.tagline}</p>
                    <ul className="space-y-2.5 pt-2">
                      {plan.items.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs sm:text-sm text-white/85">
                          <Check className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href={WHATSAPP_DEMO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-full inline-flex items-center justify-center gap-2 py-3 rounded-full text-xs sm:text-sm font-bold transition-colors ${
                      plan.featured
                        ? 'bg-[#F59E0B] hover:bg-[#D97706] text-[#111524]'
                        : 'bg-white/10 hover:bg-white/15 border border-white/15 text-white'
                    }`}
                  >
                    <span>Book Free Demo</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#0a0d17] text-white border-t border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-14 py-12 flex flex-col md:flex-row md:items-center md:justify-between gap-8">
          <div className="space-y-3">
            <img
              src={PLATFORM_CONFIG.logos.horizontalWhiteReversed}
              alt={PLATFORM_CONFIG.name}
              className="h-8 w-auto"
            />
            <p className="text-xs text-white/60 max-w-sm">
              {PLATFORM_CONFIG.tagline}. Empowering coaching centers with white-label learning portals, ERP automation, and interactive engagement tools.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-white/75">
            <button
              type="button"
              onClick={() => scrollToBeat(2.5)}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Architecture
            </button>
            <a href="#pricing" className="hover:text-white transition-colors">
              Pricing
            </a>
            <Link href="/c/fuzion-academy" className="hover:text-white transition-colors">
              Fuzion Academy
            </Link>
            <Link href="/auth" className="hover:text-white transition-colors">
              Portal Login
            </Link>
            <a
              href={WHATSAPP_DEMO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#F59E0B] hover:underline"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Request Demo</span>
            </a>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-14 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-white/50">
            <span>© 2026 {PLATFORM_CONFIG.name}. All rights reserved.</span>
            <span>{PLATFORM_CONFIG.domain}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
