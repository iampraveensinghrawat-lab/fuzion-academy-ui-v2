'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  Gamepad2,
  HeartHandshake,
  IndianRupee,
  Loader2,
  MessageCircle,
  Moon,
  MousePointerClick,
  Pause,
  Play,
  PlayCircle,
  Search,
  ShieldCheck,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { PLATFORM_CONFIG } from '@/lib/platformConfig';

const WHATSAPP_BASE = 'https://wa.me/919582774387';
const WHATSAPP_DEMO_URL =
  `${WHATSAPP_BASE}?text=` +
  encodeURIComponent(
    'Hi! I saw the Shine Your Skill 3D walkthrough and want to book a free demo for my coaching institute.'
  );

// Non-linear scroll-to-film keyframes: [scrollScreens (0..5.2), videoSeconds (0..23.95), scale]
// Flat where people read, steep between acts so the film slows into each headline.
const FILM_DURATION = 24.0;
const FRAME_COUNT = 144;
const frameUrl = (index0: number) =>
  `/story/frames/f_${String(index0 + 1).padStart(3, '0')}.webp`;
const SEARCH_QUERY = 'coaching ERP and LMS with speaking games';

const PROBLEM_BUBBLES = [
  {
    text: 'Parents keep asking for fee receipts...',
    inStart: 0.92,
    inEnd: 1.12,
    offsetClass: 'ml-0',
  },
  {
    text: 'Students forget speaking practice after class...',
    inStart: 1.18,
    inEnd: 1.38,
    offsetClass: 'sm:ml-6',
  },
  {
    text: "Where did yesterday's demo leads go?",
    inStart: 1.44,
    inEnd: 1.64,
    offsetClass: 'sm:ml-12',
  },
] as const;

const CAMERA_KEYFRAMES: Array<[number, number, number]> = [
  [0.0, 0.25, 1.0], // Act I Hero: exhausted owner staring at ringing phone
  [0.68, 3.3, 1.01], // Hero hold
  [1.22, 7.6, 1.03], // Act II Problem: flipping paper registers
  [1.82, 12.8, 1.02], // Problem hold: overwhelmed, fee slips & calculator
  [2.12, 15.6, 1.01], // Act III Search begins: picks up phone
  [2.58, 18.6, 1.01], // Looks down at glowing green/gold screen & clicks Shine Your Skill
  [2.85, 21.1, 1.0], // Glowing emerald-gold wave sweeps across!
  [3.95, 22.8, 1.0], // 5 Connected Portals showcase
  [4.32, 23.25, 1.0], // Act IV Transformation: calm smiling owner, tablet & wall tiles
  [4.75, 23.75, 1.0], // Hold calm smiling owner
  [5.2, 23.92, 1.02], // Act V Your Turn finale
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function sampleFilm(s: number): { time: number; scale: number } {
  const kf = CAMERA_KEYFRAMES;
  if (s <= kf[0][0]) return { time: kf[0][1], scale: kf[0][2] };
  const last = kf[kf.length - 1];
  if (s >= last[0]) return { time: last[1], scale: last[2] };
  for (let i = 0; i < kf.length - 1; i++) {
    const a = kf[i];
    const b = kf[i + 1];
    if (s >= a[0] && s <= b[0]) {
      const u = (s - a[0]) / (b[0] - a[0] || 1);
      const e = u * u * (3 - 2 * u);
      return {
        time: lerp(a[1], b[1], e),
        scale: lerp(a[2], b[2], e),
      };
    }
  }
  return { time: 0.25, scale: 1.05 };
}

function windowAlpha(s: number, inStart: number, inEnd: number, outStart: number, outEnd: number): number {
  if (s <= inStart || s >= outEnd) return 0;
  if (s < inEnd) return clamp01((s - inStart) / (inEnd - inStart || 0.001));
  if (s > outStart) return clamp01(1 - (s - outStart) / (outEnd - outStart || 0.001));
  return 1;
}

const STORY_ACTS = [
  { id: 'hero', label: 'Hero', targetS: 0.2 },
  { id: 'problem', label: 'The Problem', targetS: 1.72 },
  { id: 'solution', label: 'The Solution', targetS: 2.9 },
  { id: 'transformation', label: 'Transformation', targetS: 4.35 },
  { id: 'your-turn', label: 'Your Turn', targetS: 5.0 },
] as const;

const SOLUTION_STEPS = [
  {
    start: 2.75,
    end: 3.0,
    badge: 'Student Portal • 200+ Games',
    color: '#D6284F',
    title: 'Practice English at home with 200+ games.',
    desc: 'Students unlock interactive speaking games, 120+ PDFs, XP streaks, leaderboards & catch-up video lectures under your own brand logo.',
  },
  {
    start: 3.0,
    end: 3.24,
    badge: 'Teacher Portal • Zero-Prep',
    color: '#0D9488',
    title: 'Zero-prep classroom games that double engagement.',
    desc: 'Faculty walk into class ready — launch live speaking games, mark attendance, assign homework & approve certificates in one tap.',
  },
  {
    start: 3.24,
    end: 3.49,
    badge: 'Parent Portal • Trust & Fees',
    color: '#E11D48',
    title: 'Parents track growth & pay fees via UPI.',
    desc: 'Read-only child progress, attendance alerts, 5-day early fee reminders, 0% commission UPI QR & instant PDF receipts.',
  },
  {
    start: 3.49,
    end: 3.74,
    badge: 'Admin Portal • Full Control',
    color: '#2563EB',
    title: 'Control batches, branding & real net profit.',
    desc: 'White-label your logo & colors, verify UTR payments, track operating expenses, import recurring bills & view monthly profit.',
  },
  {
    start: 3.74,
    end: 3.98,
    badge: 'Counsellor Portal • WhatsApp CRM',
    color: '#16A34A',
    title: 'Capture leads & follow up on WhatsApp.',
    desc: 'Turn free CEFR level-test leads into admissions with counsellor pipelines, 1-tap WhatsApp messages & instant enrolment.',
  },
];

const SHOWCASE_PORTALS = [
  {
    id: 'overview',
    label: 'All 5 Portals',
    badge: 'Connected Coaching OS',
    accent: '#D6284F',
    image: '/story/problem-diorama.jpg',
    title: 'From running everything alone to 5 connected portals.',
    desc: 'Our team sits with you, maps your institute workflow, and launches a complete CRM + LMS under your own brand logo and subdomain within 24 hours.',
    bullets: [
      'Your logo, exact brand colors & custom subdomain',
      'Strict multi-tenant data isolation (Supabase RLS)',
      'Auto-generated IDs: WA-STU_101, WA-TCH_101',
      'Works on phones, tablets & desktop as an installable PWA',
    ],
  },
  {
    id: 'parents',
    label: 'Parent Portal',
    badge: 'Trust & Transparency',
    accent: '#E11D48',
    image: '/story/room-parents.jpg',
    title: 'Parents see every milestone & pay fees with zero friction.',
    desc: 'Give parents peace of mind without endless phone calls — read-only child oversight, automated reminders, and verified downloadable receipts.',
    bullets: [
      '5-day early fee due alert & live attendance tracking',
      'Direct UPI / QR payment with 0% gateway commission',
      'Sequential white-label PDF receipts (WA-RCP-2026-0001)',
      'Weekly XP, quiz summary & verified course certificates',
    ],
  },
  {
    id: 'admin',
    label: 'Admin & Profit',
    badge: 'Owner Command Center',
    accent: '#2563EB',
    image: '/story/room-admin-male.jpg',
    title: 'See real net profit — not just fees collected.',
    desc: 'Know exactly where every rupee goes with auto-synced verified fees, operating expenses, recurring bill imports, and clean monthly P&L exports.',
    bullets: [
      'Fees Collected vs Expenses, Net Profit & Margin %',
      '6-month Recharts trend & clickable category breakdown',
      '1-click recurring monthly expense import',
      '1-click P&L CSV export + faculty & parent approvals',
    ],
  },
  {
    id: 'counsellor',
    label: 'Counsellor CRM',
    badge: 'Admissions Engine',
    accent: '#16A34A',
    image: '/story/room-counsellor.jpg',
    title: 'Never miss another admission enquiry.',
    desc: 'Every free CEFR English level-test lead lands straight inside your isolated CRM with smart follow-up status and 1-tap WhatsApp replies.',
    bullets: [
      'Lead capture from branded Free CEFR Level Test',
      'Pipeline stages: New → Counselling → Enrolled',
      '1-tap pre-filled WhatsApp follow-up messages',
      'Dedicated counsellor login isolated from admin finance',
    ],
  },
] as const;

const PRICING_PLANS = [
  {
    name: 'Starter',
    monthly: 1499,
    yearly: 14990,
    subtitle: 'For growing classrooms & solo coaching founders.',
    limits: 'Up to 100 Students • 5 Teachers',
    popular: false,
    features: [
      'Branded Student, Teacher & Parent Portals',
      'Attendance, Batches & Homework Tracking',
      'Live Classes (Zoom & Google Meet Links)',
      'Free CEFR Level Test Lead Capture',
      '1-Tap WhatsApp Reminders',
    ],
  },
  {
    name: 'Pro Plan',
    monthly: 2999,
    yearly: 29990,
    subtitle: 'The complete Coaching ERP + LMS to scale faster.',
    limits: 'Up to 300 Students • 15 Teachers',
    popular: true,
    features: [
      'Everything in Starter',
      '200+ Interactive English Games & 120+ PDFs',
      '0% Commission UPI Fee Collection & PDF Receipts',
      'Admin-Only Expense & Profit Tracker (P&L)',
      'Recorded Video Lectures (YouTube & Drive + Watermark)',
      'AI CRM & Counsellor Pipeline',
    ],
  },
  {
    name: 'White-Label Enterprise',
    monthly: 5999,
    yearly: 59990,
    subtitle: 'For multi-branch institutes & established academies.',
    limits: 'Up to 1,000 Students • 40 Teachers',
    popular: false,
    features: [
      'Everything in Pro Plan',
      'Custom Subdomain & Full Branding Studio',
      'Delegated Color/Logo Editing Permissions',
      '3 / 6 / 12-Month Branded Certificates & Lock',
      'Priority Onboarding & Multi-Branch Oversight',
    ],
  },
];

export default function ShineYourSkillStoryLanding() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const framesRef = useRef<Array<HTMLImageElement | null>>([]);
  const sCurrentRef = useRef(0);
  const sGoalRef = useRef(0);
  const autoPlayingRef = useRef(false);
  const lastDrawnRef = useRef<string>('');
  const [s, setS] = useState(0);
  const [inStory, setInStory] = useState(true);
  const [loadPct, setLoadPct] = useState(0);
  const [autoPlaying, setAutoPlaying] = useState(false);

  const [showcaseTab, setShowcaseTab] = useState<(typeof SHOWCASE_PORTALS)[number]['id']>('overview');
  const [campusMode, setCampusMode] = useState<'day' | 'night'>('day');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  // Liquid-glass Demo Modal state
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoForm, setDemoForm] = useState({
    name: '',
    institute: '',
    phone: '',
    email: '',
    students: '50–150 students',
  });
  const [demoSubmitting, setDemoSubmitting] = useState(false);
  const [demoResult, setDemoResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Progressive 2-pass WebP frame preloader (zero video decoder stalls, works on every browser)
  useEffect(() => {
    let cancelled = false;
    const store: Array<HTMLImageElement | null> = new Array(FRAME_COUNT).fill(null);
    framesRef.current = store;
    let loaded = 0;

    // Pass 1: every 6th frame first so the entire 5-act story scrubs immediately
    const pass1: number[] = [];
    const pass2: number[] = [];
    for (let i = 0; i < FRAME_COUNT; i++) {
      if (i === 0 || i === FRAME_COUNT - 1 || i % 6 === 0) pass1.push(i);
      else pass2.push(i);
    }

    const loadOne = (idx: number) =>
      new Promise<void>((resolve) => {
        if (cancelled) return resolve();
        const img = new Image();
        img.decoding = 'async';
        img.src = frameUrl(idx);
        const finish = () => {
          if (cancelled) return resolve();
          if (img.naturalWidth > 0) {
            store[idx] = img;
            loaded++;
            // Force canvas repaint when a nearer frame arrives
            lastDrawnRef.current = '';
            if (loaded === 1 || loaded % 8 === 0 || loaded === FRAME_COUNT) {
              setLoadPct(Math.round((loaded / FRAME_COUNT) * 100));
            }
          }
          resolve();
        };
        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().then(finish, finish);
          } else {
            finish();
          }
        };
        img.onerror = () => resolve();
      });

    const runBatches = async (indices: number[], batchSize: number) => {
      for (let i = 0; i < indices.length; i += batchSize) {
        if (cancelled) return;
        await Promise.all(indices.slice(i, i + batchSize).map(loadOne));
      }
    };

    (async () => {
      await loadOne(0);
      await runBatches(pass1.slice(1), 8);
      await runBatches(pass2, 10);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();

    const stopAutoPlay = () => {
      if (autoPlayingRef.current) {
        autoPlayingRef.current = false;
        setAutoPlaying(false);
      }
    };

    const updateGoal = () => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setInStory(rect.bottom > 64);
      if (autoPlayingRef.current) return;
      const maxScroll = Math.max(1, el.offsetHeight - window.innerHeight);
      const progress = clamp01(-rect.top / maxScroll);
      sGoalRef.current = progress * 5.2;
    };

    const drawCover = (
      ctx: CanvasRenderingContext2D,
      img: HTMLImageElement,
      W: number,
      H: number,
      alpha: number
    ) => {
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      if (!iw || !ih) return;
      const scale = Math.max(W / iw, H / ih);
      const w = iw * scale;
      const h = ih * scale;
      const clampTo = (f: number, box: number, size: number) =>
        size <= box ? (box - size) / 2 : Math.min(0, Math.max(box - size, box / 2 - f * size));
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, clampTo(0.58, W, w), clampTo(0.35, H, h), w, h);
      ctx.globalAlpha = 1;
    };

    const drawFrame = (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const H = Math.max(1, Math.round(canvas.clientHeight * dpr));
      const resized = canvas.width !== W || canvas.height !== H;
      if (resized) {
        canvas.width = W;
        canvas.height = H;
      }

      const pos = Math.max(
        0,
        Math.min(FRAME_COUNT - 1, (timeSec / FILM_DURATION) * (FRAME_COUNT - 1))
      );
      const targetIdx = Math.round(pos);
      const store = framesRef.current;

      // Snap to the single sharpest nearest loaded frame (no ghosted double-exposure blur!)
      let aIdx = -1;
      for (let d = 0; d < FRAME_COUNT; d++) {
        if (targetIdx - d >= 0 && store[targetIdx - d]) {
          aIdx = targetIdx - d;
          break;
        }
        if (targetIdx + d < FRAME_COUNT && store[targetIdx + d]) {
          aIdx = targetIdx + d;
          break;
        }
      }
      if (aIdx === -1) return;

      const drawKey = `${aIdx}:${W}x${H}`;
      if (!resized && drawKey === lastDrawnRef.current) return;

      const imgA = store[aIdx];
      if (!imgA) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, W, H);
      drawCover(ctx, imgA, W, H, 1);

      lastDrawnRef.current = drawKey;
    };

    const tick = (now: number) => {
      const dt = Math.min(64, Math.max(1, now - lastTs));
      lastTs = now;

      if (autoPlayingRef.current) {
        const el = trackRef.current;
        if (el) {
          const nextS = sGoalRef.current + (dt / 1000) * (5.2 / 24);
          if (nextS >= 5.2) {
            sGoalRef.current = 5.2;
            stopAutoPlay();
          } else {
            sGoalRef.current = nextS;
          }
          const maxScroll = Math.max(1, el.offsetHeight - window.innerHeight);
          const y = el.offsetTop + (sGoalRef.current / 5.2) * maxScroll;
          window.scrollTo({ top: y, behavior: 'auto' });
        }
      }

      if (prefersReduced) {
        sCurrentRef.current = sGoalRef.current;
      } else {
        sCurrentRef.current +=
          (sGoalRef.current - sCurrentRef.current) * (1 - Math.exp(-dt / 120));
      }

      const nextFilm = sampleFilm(sCurrentRef.current);
      drawFrame(nextFilm.time);

      setS((prev) =>
        Math.abs(prev - sCurrentRef.current) > 0.002 ? sCurrentRef.current : prev
      );
      rafId = window.requestAnimationFrame(tick);
    };

    updateGoal();
    window.addEventListener('scroll', updateGoal, { passive: true });
    window.addEventListener('resize', updateGoal);
    window.addEventListener('wheel', stopAutoPlay, { passive: true });
    window.addEventListener('touchstart', stopAutoPlay, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', updateGoal);
      window.removeEventListener('resize', updateGoal);
      window.removeEventListener('wheel', stopAutoPlay);
      window.removeEventListener('touchstart', stopAutoPlay);
    };
  }, []);

  const toggleAutoPlay = useCallback(() => {
    if (autoPlayingRef.current) {
      autoPlayingRef.current = false;
      setAutoPlaying(false);
      return;
    }
    if (sGoalRef.current >= 5.05) {
      sGoalRef.current = 0;
      sCurrentRef.current = 0;
      const el = trackRef.current;
      if (el) window.scrollTo({ top: el.offsetTop, behavior: 'auto' });
    }
    autoPlayingRef.current = true;
    setAutoPlaying(true);
  }, []);

  useEffect(() => {
    if (!demoOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDemoOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [demoOpen]);

  const jumpToS = useCallback((targetS: number) => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.offsetHeight - window.innerHeight);
    const y = el.offsetTop + (targetS / 5.2) * maxScroll;
    window.scrollTo({ top: y, behavior: 'smooth' });
  }, []);

  const handleSubmitDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demoSubmitting) return;
    setDemoSubmitting(true);
    setDemoResult(null);

    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: demoForm.name.trim(),
          phone: demoForm.phone.trim(),
          email: demoForm.email.trim() || undefined,
          course: 'Spoken English',
          source: 'Website',
          background: `${demoForm.institute.trim() || 'Coaching Institute'} (${demoForm.students})`,
          notes: `Requested Shine Your Skill 3D landing demo for ${demoForm.institute.trim() || 'institute'}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDemoResult({
          type: 'err',
          text: data?.error || 'Could not submit right now. Please tap WhatsApp below.',
        });
        return;
      }
      setDemoResult({
        type: 'ok',
        text: 'Demo request received! Our team will reach out on WhatsApp within 2 hours.',
      });
      setDemoForm({ name: '', institute: '', phone: '', email: '', students: '50–150 students' });
    } catch {
      setDemoResult({
        type: 'err',
        text: 'Network error. Please message us directly on WhatsApp below.',
      });
    } finally {
      setDemoSubmitting(false);
    }
  };

  const film = sampleFilm(s);
  const heroAlpha = windowAlpha(s, -0.5, 0.0, 0.65, 0.94);
  const problemAlpha = windowAlpha(s, 0.85, 1.08, 1.85, 2.08);
  const searchAlpha = windowAlpha(s, 2.02, 2.16, 2.66, 2.82);
  const searchTypedRatio = clamp01((s - 2.08) / 0.34);
  const typedText = SEARCH_QUERY.slice(
    0,
    Math.round(searchTypedRatio * SEARCH_QUERY.length)
  );
  const searchResultAlpha = clamp01((s - 2.4) / 0.14);
  const searchClickPhase = clamp01((s - 2.57) / 0.16);
  const isResultClicked = s >= 2.58;
  const solutionHeaderAlpha = windowAlpha(s, 2.72, 2.9, 3.8, 4.02);
  const transformAlpha = windowAlpha(s, 3.95, 4.2, 4.6, 4.82);
  const finaleAlpha = clamp01((s - 4.72) / 0.28);
  const isNightHeader = inStory;

  const activeSolutionStep =
    SOLUTION_STEPS.find((st) => s >= st.start && s < st.end) || null;
  const activeActIdx =
    s < 0.88 ? 0 : s < 2.02 ? 1 : s < 3.95 ? 2 : s < 4.72 ? 3 : 4;
  const activePortal =
    SHOWCASE_PORTALS.find((p) => p.id === showcaseTab) || SHOWCASE_PORTALS[0];

  return (
    <div className="min-h-screen bg-[#F7F3EC] text-[#1A1A1A] selection:bg-[#F59E0B]/30 overflow-x-clip">
      {/* FIXED MINIMAL GLASS HEADER */}
      <header
        className={`fixed top-0 inset-x-0 z-40 h-16 transition-colors duration-300 border-b backdrop-blur-md ${
          isNightHeader
            ? 'bg-[#0F1420]/70 border-white/10 text-[#FBF7F0]'
            : 'bg-[#FFFCF7]/88 border-[#E8E1D5] text-[#1A1A1A]'
        }`}
      >
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <img
              src={
                isNightHeader
                  ? PLATFORM_CONFIG.logos.symbolWhiteReversed
                  : PLATFORM_CONFIG.logos.symbolColor
              }
              alt={PLATFORM_CONFIG.name}
              className="h-7 w-7 sm:h-8 sm:w-8"
            />
            <span className="font-bold text-sm sm:text-base tracking-tight">
              {PLATFORM_CONFIG.name}
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[11px] font-bold uppercase tracking-[0.14em]">
            <button
              type="button"
              onClick={() => jumpToS(0.2)}
              className="hover:opacity-70 transition-opacity cursor-pointer"
            >
              Story
            </button>
            <a href="#portals" className="hover:opacity-70 transition-opacity">
              Portals
            </a>
            <a href="#pricing" className="hover:opacity-70 transition-opacity">
              Pricing
            </a>
            <Link href="/level-test" className="hover:opacity-70 transition-opacity">
              Level Test
            </Link>
            <Link href="/auth" className="hover:opacity-70 transition-opacity">
              Portal Login
            </Link>
          </nav>

          <button
            type="button"
            onClick={() => setDemoOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider bg-[#F59E0B] hover:bg-[#D97706] text-[#111524] transition-colors shadow-sm cursor-pointer shrink-0"
          >
            <span>Let&apos;s Talk</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* ================================================================= */}
      {/* SCROLL-DRIVEN 3D STORY STAGE (5 ACTS)                             */}
      {/* ================================================================= */}
      <section
        ref={trackRef}
        id="story"
        className="relative h-[650vh] w-full bg-[#0F1420]"
        aria-label="Shine Your Skill 5-Act Coaching Story"
      >
        <div className="sticky top-0 h-[100svh] w-full overflow-hidden">
          {/* Scroll-Scrubbed 3D Story Film Stage */}
          <div
            className="absolute inset-0 will-change-transform overflow-hidden bg-[#0F1420]"
            style={{
              transform: `scale(${film.scale})`,
              transformOrigin: '55% 42%',
            }}
          >
            {/* Instant-paint poster image underneath so frame 0 is sharp on load */}
            <img
              src="/story/frames/f_001.webp"
              alt="Exhausted coaching institute owner overwhelmed by paper registers late at night"
              className="w-full h-full object-cover object-[58%_35%] select-none pointer-events-none"
              draggable={false}
            />
            {/* Ultra-smooth 60fps canvas sequence renderer (zero video decoder lockups!) */}
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="absolute inset-0 w-full h-full select-none pointer-events-none"
            />
          </div>

          {/* Discreet frame-stream progress hairline (auto-hides at 100%) */}
          {loadPct < 100 && (
            <div className="absolute top-16 inset-x-0 h-[2px] z-30 bg-white/10 pointer-events-none">
              <div
                className="h-full bg-[#F59E0B] transition-all duration-200"
                style={{ width: `${Math.max(4, loadPct)}%` }}
              />
            </div>
          )}

          {/* Dynamic readability scrims calibrated for moody dark 3D office footage */}
          <div
            className="absolute inset-0 pointer-events-none transition-opacity duration-300"
            style={{
              background:
                'linear-gradient(90deg, rgba(11,15,25,0.88) 0%, rgba(11,15,25,0.62) 38%, rgba(11,15,25,0.14) 68%, rgba(11,15,25,0.34) 100%)',
              opacity: Math.max(heroAlpha, problemAlpha, searchAlpha) * 0.96,
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(11,15,25,0.78) 0%, rgba(11,15,25,0.08) 34%, rgba(11,15,25,0.12) 66%, rgba(11,15,25,0.84) 100%)',
              opacity: Math.max(solutionHeaderAlpha, transformAlpha) * 0.96,
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(15,20,32,0.68) 0%, rgba(15,20,32,0.88) 100%)',
              opacity: finaleAlpha,
            }}
          />

          {/* ACT I — HERO: Worried Coaching Owner */}
          <div
            className="absolute inset-0 flex flex-col justify-center px-5 sm:px-10 lg:px-16 pt-16 pointer-events-none"
            style={{
              opacity: heroAlpha,
              transform: `translate3d(0, ${(1 - heroAlpha) * 24}px, 0)`,
            }}
          >
            <div className="max-w-xl space-y-5 pointer-events-auto">
              <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#F59E0B]">
                <span className="w-6 h-px bg-[#F59E0B]" />
                Every Institute Has a Story
              </p>

              <h1
                className="text-4xl sm:text-6xl lg:text-[66px] font-semibold leading-[1.03] tracking-tight text-[#FBF7F0]"
                style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}
              >
                Your coaching is open.
                <br />
                <span className="italic font-normal text-[#F59E0B]">
                  Is it running you?
                </span>
              </h1>

              <p className="text-sm sm:text-base text-[#E2E4EC] leading-relaxed max-w-md">
                Buried in paper registers, torn fee diaries, and endless WhatsApp chats — you started teaching to grow students, not drown in admin work.
              </p>

              {/* Floating Owner Thought Bubble */}
              <div className="inline-flex items-start gap-2.5 rounded-2xl border border-white/15 bg-[#0F1420]/75 backdrop-blur-md px-4 py-3 text-xs text-[#FBF7F0] shadow-xl max-w-sm">
                <MessageCircle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#F59E0B]">
                    Coaching Owner • 10:42 PM
                  </p>
                  <p className="italic text-[#E8EAF0] mt-0.5">
                    &ldquo;Aaj bhi 14 WhatsApp msgs pending hain… fee diary kahan rakh di?&rdquo;
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setDemoOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs sm:text-sm font-bold uppercase tracking-wider bg-[#F59E0B] hover:bg-[#D97706] text-[#111524] transition-colors cursor-pointer"
                >
                  <span>Book a Free Demo</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToS(1.45)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs sm:text-sm font-bold uppercase tracking-wider border border-white/30 bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-colors cursor-pointer"
                >
                  <span>Scroll the Story</span>
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* ACT II — THE PROBLEM (3 staggered Liquid Glass thought bubbles in open left space) */}
          <div
            className="absolute inset-0 flex flex-col justify-center px-5 sm:px-10 lg:px-16 pt-16 pointer-events-none"
            style={{
              opacity: problemAlpha,
              transform: `translate3d(0, ${(1 - problemAlpha) * 18}px, 0)`,
            }}
          >
            <div className="max-w-lg space-y-5">
              <div className="space-y-2">
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-rose-400">
                  <span className="w-6 h-px bg-rose-400" />
                  II. The Problem
                </p>

                <h2
                  className="text-3xl sm:text-5xl font-semibold leading-[1.06] text-[#FBF7F0]"
                  style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}
                >
                  Running everything{' '}
                  <span className="italic font-normal text-rose-400">
                    single-handedly.
                  </span>
                </h2>
              </div>

              {/* Liquid Glass Thought Bubbles fading in one by one */}
              <div className="space-y-3.5 pt-1">
                {PROBLEM_BUBBLES.map((bubble, idx) => {
                  const bAlpha = windowAlpha(
                    s,
                    bubble.inStart,
                    bubble.inEnd,
                    1.86,
                    2.06
                  );
                  return (
                    <div
                      key={bubble.text}
                      className={`relative max-w-sm ${bubble.offsetClass}`}
                      style={{
                        opacity: bAlpha,
                        transform: `translate3d(${(1 - bAlpha) * -14}px, ${(1 - bAlpha) * 16}px, 0) scale(${0.96 + bAlpha * 0.04})`,
                      }}
                    >
                      <div className="rounded-3xl border border-white/25 bg-white/[0.1] backdrop-blur-xl px-4 sm:px-5 py-3.5 shadow-[0_10px_36px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.28)] flex items-start gap-3">
                        <span className="w-6 h-6 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-300 flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-bold">
                          {idx + 1}
                        </span>
                        <p className="text-sm sm:text-[15px] font-medium text-[#FBF7F0] italic leading-snug">
                          &ldquo;{bubble.text}&rdquo;
                        </p>
                      </div>
                      {/* Subtle thought-bubble dots trailing right toward the owner */}
                      <span
                        aria-hidden="true"
                        className="hidden sm:block absolute -right-4 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white/30 backdrop-blur-md border border-white/25"
                      />
                      <span
                        aria-hidden="true"
                        className="hidden sm:block absolute -right-7 top-[58%] -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/20"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ACT III INTRO — THE SEARCH (Scroll-synced typing bar & Shine Your Skill click) */}
          <div
            className="absolute inset-0 flex flex-col justify-center px-5 sm:px-10 lg:px-16 pt-16 pointer-events-none"
            style={{
              opacity: searchAlpha,
              transform: `translate3d(0, ${(1 - searchAlpha) * 20}px, 0)`,
            }}
          >
            <div className="max-w-md w-full space-y-3.5">
              <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#F59E0B]">
                <span className="w-6 h-px bg-[#F59E0B]" />
                III. Searching for a Better Way
              </p>

              {/* Liquid Glass Search Input */}
              <div className="rounded-2xl border border-white/25 bg-[#0F1420]/75 backdrop-blur-xl px-4 py-3.5 shadow-[0_12px_40px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center gap-3">
                <Search className="w-4 h-4 text-[#F59E0B] shrink-0" />
                <div className="flex-1 min-h-[22px] text-sm sm:text-[15px] text-[#FBF7F0] font-medium truncate">
                  {typedText || (
                    <span className="text-white/40">Search for a coaching platform…</span>
                  )}
                  <span
                    aria-hidden="true"
                    className="inline-block w-[2px] h-4 bg-[#F59E0B] ml-0.5 align-middle animate-pulse"
                  />
                </div>
              </div>

              {/* Top Search Result Card — Highlighted Click on Shine Your Skill */}
              <div
                className="relative"
                style={{
                  opacity: searchResultAlpha,
                  transform: `translate3d(0, ${(1 - searchResultAlpha) * 14}px, 0)`,
                }}
              >
                <div
                  className={`rounded-2xl border backdrop-blur-xl p-4 shadow-2xl transition-all duration-200 flex items-center gap-3.5 ${
                    isResultClicked
                      ? 'border-[#F59E0B] bg-[#131C30]/92 ring-4 ring-[#F59E0B]/30 scale-[0.985]'
                      : 'border-white/20 bg-[#0F1420]/82'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                    <img
                      src={PLATFORM_CONFIG.logos.symbolWhiteReversed}
                      alt={PLATFORM_CONFIG.name}
                      className="w-7 h-7"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                      shineyourskill.com • Top Result
                    </p>
                    <p className="text-sm sm:text-base font-bold text-[#FBF7F0] truncate">
                      {PLATFORM_CONFIG.name}
                    </p>
                    <p className="text-[11px] text-[#CBD2E1] truncate">
                      {PLATFORM_CONFIG.tagline} • 5 Connected Portals
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 transition-colors ${
                      isResultClicked
                        ? 'bg-[#F59E0B] text-[#111524]'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    }`}
                  >
                    {isResultClicked ? 'Opened' : 'View'}
                  </span>
                </div>

                {/* Animated Cursor gliding in & clicking Shine Your Skill */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-6 -bottom-3 text-[#FBF7F0] drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
                  style={{
                    opacity: clamp01((s - 2.48) / 0.08),
                    transform: `translate3d(${(1 - searchClickPhase) * 28}px, ${(1 - searchClickPhase) * 24}px, 0) scale(${isResultClicked ? 0.88 : 1})`,
                  }}
                >
                  <MousePointerClick className="w-7 h-7 text-[#F59E0B]" />
                </div>

                {/* Expanding Click Pulse Ring */}
                {isResultClicked && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-emerald-400/70"
                    style={{
                      opacity: Math.max(0, 1 - searchClickPhase),
                      transform: `scale(${1 + searchClickPhase * 0.08})`,
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* ACT III — THE SOLUTION (Glowing wave & transformation!) */}
          <div
            className="absolute inset-0 flex flex-col justify-between px-5 sm:px-10 lg:px-16 pt-24 pb-8 pointer-events-none"
            style={{ opacity: solutionHeaderAlpha }}
          >
            <div className="max-w-2xl space-y-1.5">
              <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#F59E0B]">
                <span className="w-6 h-px bg-[#F59E0B]" />
                III. The Solution • Custom CRM + LMS Under Your Brand
              </p>
              <h2
                className="text-2xl sm:text-4xl lg:text-[44px] font-semibold leading-tight text-[#FBF7F0] drop-shadow-md"
                style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}
              >
                Our team listens, builds &amp; connects{' '}
                <span className="italic font-normal text-[#F59E0B]">all 5 portals.</span>
              </h2>
            </div>

            {activeSolutionStep && (
              <div className="max-w-md rounded-2xl border border-white/20 bg-[#0F1420]/82 backdrop-blur-md p-5 text-[#FBF7F0] shadow-2xl space-y-2 transition-all duration-300 pointer-events-auto">
                <span
                  className="inline-block px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider text-white"
                  style={{ backgroundColor: activeSolutionStep.color }}
                >
                  {activeSolutionStep.badge}
                </span>
                <h3 className="text-lg sm:text-xl font-bold leading-snug">
                  {activeSolutionStep.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#D8DCE8] leading-relaxed">
                  {activeSolutionStep.desc}
                </p>
              </div>
            )}
          </div>

          {/* ACT IV — THE TRANSFORMATION */}
          <div
            className="absolute inset-0 flex flex-col justify-between px-5 sm:px-10 lg:px-16 pt-24 pb-10 pointer-events-none"
            style={{
              opacity: transformAlpha,
              transform: `translate3d(0, ${(1 - transformAlpha) * 20}px, 0)`,
            }}
          >
            <div className="max-w-2xl space-y-2">
              <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-400">
                <span className="w-6 h-px bg-emerald-400" />
                IV. The Transformation
              </p>
              <h2
                className="text-3xl sm:text-5xl font-semibold leading-tight text-[#FBF7F0] drop-shadow-md"
                style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}
              >
                Same institute.{' '}
                <span className="italic font-normal text-emerald-400">
                  Calm owner. Real profit.
                </span>
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl">
              <div className="rounded-2xl border border-emerald-400/40 bg-[#0F1420]/82 backdrop-blur-md p-4 text-white flex items-center gap-3 shadow-xl">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">
                    Live Net Profit
                  </p>
                  <p className="text-sm font-bold tabular-nums">Fees − Expenses Clear</p>
                </div>
              </div>
              <div className="rounded-2xl border border-amber-400/40 bg-[#0F1420]/82 backdrop-blur-md p-4 text-white flex items-center gap-3 shadow-xl">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                  <Gamepad2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                    200+ Games Running
                  </p>
                  <p className="text-sm font-bold">Zero-prep speaking labs</p>
                </div>
              </div>
              <div className="rounded-2xl border border-sky-400/40 bg-[#0F1420]/82 backdrop-blur-md p-4 text-white flex items-center gap-3 shadow-xl">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-sky-300 font-bold">
                    0% UPI Auto-Receipts
                  </p>
                  <p className="text-sm font-bold font-mono">WA-RCP-2026-0042.pdf</p>
                </div>
              </div>
            </div>
          </div>

          {/* ACT V — YOUR TURN */}
          <div
            className="absolute inset-0 flex items-center justify-center px-5 text-center pointer-events-none"
            style={{
              opacity: finaleAlpha,
              transform: `translate3d(0, ${(1 - finaleAlpha) * 24}px, 0)`,
            }}
          >
            <div className="max-w-2xl space-y-6 pointer-events-auto">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#F59E0B]">
                V. Your Turn
              </p>
              <h2
                className="text-4xl sm:text-6xl font-semibold leading-[1.06] text-[#FBF7F0]"
                style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}
              >
                Your story can change{' '}
                <span className="italic font-normal text-[#F59E0B]">this week.</span>
              </h2>
              <p className="text-sm sm:text-base text-[#E2E4EC] max-w-lg mx-auto">
                Launch your own-brand CRM + LMS under your institute logo, subdomain, and UPI QR in 24 hours.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDemoOpen(true)}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-xs sm:text-sm font-bold uppercase tracking-wider bg-[#F59E0B] hover:bg-[#D97706] text-[#111524] transition-colors cursor-pointer"
                >
                  <span>Book a Free Demo</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#pricing"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-xs sm:text-sm font-bold uppercase tracking-wider border border-white/30 bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-colors"
                >
                  <span>View Pricing &amp; Modules</span>
                </a>
                <Link
                  href="/auth"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full text-xs sm:text-sm font-bold uppercase tracking-wider text-[#FBF7F0] underline underline-offset-4 hover:text-[#F59E0B]"
                >
                  <span>Portal Login</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Discreet Auto-Play Film Toggle (bottom-right of sticky stage) */}
          <button
            type="button"
            onClick={toggleAutoPlay}
            aria-label={autoPlaying ? 'Pause story film' : 'Play story film'}
            className="absolute right-4 sm:right-6 bottom-5 sm:bottom-6 z-30 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#0F1420]/80 hover:bg-[#0F1420] text-[#FBF7F0] backdrop-blur-md px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider shadow-xl transition-colors cursor-pointer"
          >
            {autoPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Watch Story</span>
              </>
            )}
          </button>

          {/* Right-Edge Vertical Scene Progress Dots (scoped inside sticky stage) */}
          <div className="hidden sm:flex flex-col items-end gap-3 absolute right-5 top-1/2 -translate-y-1/2 z-30">
            {STORY_ACTS.map((act, idx) => {
              const active = activeActIdx === idx;
              const activeDotColor = isNightHeader
                ? 'bg-[#F59E0B] ring-4 ring-[#F59E0B]/25'
                : 'bg-[#D6284F] ring-4 ring-[#D6284F]/20';
              const inactiveDotColor = isNightHeader
                ? 'bg-white/40 hover:bg-white/80'
                : 'bg-[#111524]/30 hover:bg-[#111524]/70';
              const labelColor = active
                ? isNightHeader
                  ? 'opacity-100 text-[#F59E0B]'
                  : 'opacity-100 text-[#D6284F]'
                : isNightHeader
                  ? 'opacity-0 group-hover:opacity-85 text-white'
                  : 'opacity-0 group-hover:opacity-85 text-[#111524]';
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => jumpToS(act.targetS)}
                  aria-label={`Jump to ${act.label}`}
                  className="group flex items-center gap-2 cursor-pointer"
                >
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider transition-opacity drop-shadow-sm ${labelColor}`}
                  >
                    {act.label}
                  </span>
                  <span
                    className={`block rounded-full transition-all ${
                      active ? `w-2.5 h-2.5 ${activeDotColor}` : `w-2 h-2 ${inactiveDotColor}`
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* BELOW THE STORY: 5-PORTAL ISOMETRIC 3D SHOWCASE                   */}
      {/* ================================================================= */}
      <section id="portals" className="py-20 sm:py-28 px-5 sm:px-8 max-w-7xl mx-auto space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D6284F]">
              Built Under Your Own Brand Logo
            </p>
            <h2
              className="text-3xl sm:text-5xl font-semibold tracking-tight leading-tight text-[#1A1A1A]"
              style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}
            >
              Every role,{' '}
              <span className="italic font-normal text-[#D6284F]">perfectly connected.</span>
            </h2>
          </div>

          {/* Interactive Role Filter Pills */}
          <div className="flex flex-wrap gap-2">
            {SHOWCASE_PORTALS.map((p) => {
              const active = showcaseTab === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setShowcaseTab(p.id)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#1A1A1A] text-[#FBF7F0] border-[#1A1A1A]'
                      : 'bg-white text-[#555555] border-[#E4DDD0] hover:border-[#1A1A1A]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Isometric Room Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-3xl border border-[#E4DDD0] bg-[#FFFCF7] p-5 sm:p-8 lg:p-10 shadow-sm">
          <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-[#EDE7DC] bg-[#FDF6EC]">
            <img
              src={activePortal.image}
              alt={activePortal.title}
              className="w-full h-auto object-cover transition-transform duration-500 hover:scale-[1.02]"
            />
          </div>
          <div className="lg:col-span-5 space-y-5">
            <span
              className="inline-block px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider text-white"
              style={{ backgroundColor: activePortal.accent }}
            >
              {activePortal.badge}
            </span>
            <h3
              className="text-2xl sm:text-3xl font-semibold leading-snug text-[#1A1A1A]"
              style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}
            >
              {activePortal.title}
            </h3>
            <p className="text-sm text-[#555555] leading-relaxed">{activePortal.desc}</p>
            <ul className="space-y-2.5 text-sm text-[#1A1A1A]">
              {activePortal.bullets.map((b) => (
                <li key={b} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="w-4 h-4 shrink-0 mt-0.5"
                    style={{ color: activePortal.accent }}
                  />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setDemoOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs font-bold uppercase tracking-wider text-white transition-opacity hover:opacity-90 cursor-pointer"
                style={{ backgroundColor: activePortal.accent }}
              >
                <span>See This Portal Live</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Day / Night Panorama Switcher */}
        <div className="rounded-3xl border border-[#E4DDD0] bg-[#111524] text-white overflow-hidden shadow-lg">
          <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#F59E0B]">
                Light &amp; Dark Mode Parity
              </p>
              <p className="text-sm font-semibold">
                Every coaching center portal supports calm Daylight &amp; Obsidian Night themes.
              </p>
            </div>
            <div className="inline-flex rounded-full bg-white/10 p-1">
              <button
                type="button"
                onClick={() => setCampusMode('day')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                  campusMode === 'day' ? 'bg-[#FBF7F0] text-[#111524]' : 'text-white/75'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Day
              </button>
              <button
                type="button"
                onClick={() => setCampusMode('night')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                  campusMode === 'night' ? 'bg-[#F59E0B] text-[#111524]' : 'text-white/75'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Night
              </button>
            </div>
          </div>
          <div className="relative aspect-[21/7] w-full overflow-hidden">
            <img
              src={campusMode === 'day' ? '/story/campus-day.jpg' : '/story/campus-night.jpg'}
              alt={`Shine Your Skill campus in ${campusMode} mode`}
              className="w-full h-full object-cover transition-opacity duration-500"
            />
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* ALL MODULES BENTO GRID                                            */}
      {/* ================================================================= */}
      <section className="py-20 px-5 sm:px-8 bg-[#FFFCF7] border-y border-[#E8E1D5]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D6284F]">
              Complete Feature Suite
            </p>
            <h2
              className="text-3xl sm:text-5xl font-semibold tracking-tight text-[#1A1A1A]"
              style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}
            >
              Everything a coaching owner needs.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: Gamepad2,
                color: '#D6284F',
                title: '200+ Interactive Speaking Games',
                desc: 'Zero-prep classroom games & home practice with XP, streaks, 120+ PDFs and isolated academy leaderboards.',
              },
              {
                icon: IndianRupee,
                color: '#16A34A',
                title: '0% UPI Fees & Auto-PDF Receipts',
                desc: 'Per-center UPI QR, UTR verification queue, duplicate protection & sequential WA-RCP-2026-0001 PDF downloads.',
              },
              {
                icon: TrendingUp,
                color: '#2563EB',
                title: 'Admin Expense & Profit Tracker',
                desc: 'Auto-synced verified fees minus rent, salaries & bills, 6-month charts, 1-click recurring import & P&L CSV export.',
              },
              {
                icon: PlayCircle,
                color: '#0284C7',
                title: 'Recorded Video Lectures Library',
                desc: 'YouTube Unlisted & Google Drive embeds, missed-class catch-up strip, moving student watermark & watch tracking.',
              },
              {
                icon: HeartHandshake,
                color: '#E11D48',
                title: 'Parent Portal & Smart Alerts',
                desc: 'Read-only progress, 5-day early fee due alert, attendance warnings (<80%), live classes & verified certificates.',
              },
              {
                icon: ShieldCheck,
                color: '#0D9488',
                title: 'Own-Brand White-Label & RLS',
                desc: 'Custom subdomain, logo, exact hex colors, Google Sign-In, strict academy_id isolation & Super Admin toggles.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#EDE7DC] bg-white p-6 space-y-3 hover:border-[#1A1A1A]/25 transition-colors"
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
                    style={{ backgroundColor: item.color }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#1A1A1A]">{item.title}</h3>
                  <p className="text-sm text-[#555555] leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* PRICING TIERS                                                     */}
      {/* ================================================================= */}
      <section id="pricing" className="py-20 sm:py-28 px-5 sm:px-8 max-w-7xl mx-auto space-y-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D6284F]">
              Simple Transparent Pricing
            </p>
            <h2
              className="text-3xl sm:text-5xl font-semibold tracking-tight text-[#1A1A1A]"
              style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}
            >
              Plans that grow{' '}
              <span className="italic font-normal text-[#D6284F]">with your students.</span>
            </h2>
          </div>

          <div className="inline-flex rounded-full border border-[#DDD5C7] bg-white p-1 self-start">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-[#1A1A1A] text-white'
                  : 'text-[#555555]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                billingCycle === 'yearly'
                  ? 'bg-[#1A1A1A] text-white'
                  : 'text-[#555555]'
              }`}
            >
              Yearly (Save 2 Months)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {PRICING_PLANS.map((plan) => {
            const price = billingCycle === 'monthly' ? plan.monthly : plan.yearly;
            const unit = billingCycle === 'monthly' ? '/ month' : '/ year';
            return (
              <div
                key={plan.name}
                className={`rounded-3xl p-7 flex flex-col justify-between gap-6 border transition-all ${
                  plan.popular
                    ? 'bg-[#111524] text-[#FBF7F0] border-[#F59E0B] shadow-2xl scale-[1.01]'
                    : 'bg-white text-[#1A1A1A] border-[#E4DDD0]'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xl font-bold">{plan.name}</h3>
                    {plan.popular && (
                      <span className="px-2.5 py-1 rounded-full bg-[#F59E0B] text-[#111524] text-[10px] font-bold uppercase tracking-wider">
                        Most Popular
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs ${
                      plan.popular ? 'text-[#CBD2E1]' : 'text-[#555555]'
                    }`}
                  >
                    {plan.subtitle}
                  </p>
                  <div className="pt-1">
                    <span className="text-4xl font-extrabold tabular-nums">
                      ₹{price.toLocaleString('en-IN')}
                    </span>{' '}
                    <span
                      className={`text-xs ${
                        plan.popular ? 'text-[#CBD2E1]' : 'text-[#555555]'
                      }`}
                    >
                      {unit}
                    </span>
                  </div>
                  <p
                    className={`text-xs font-bold ${
                      plan.popular ? 'text-[#F59E0B]' : 'text-[#D6284F]'
                    }`}
                  >
                    {plan.limits}
                  </p>
                  <ul className="space-y-2.5 text-xs sm:text-sm pt-2">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5">
                        <Check
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            plan.popular ? 'text-[#F59E0B]' : 'text-[#16A34A]'
                          }`}
                        />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => setDemoOpen(true)}
                  className={`w-full py-3 rounded-full text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                    plan.popular
                      ? 'bg-[#F59E0B] hover:bg-[#D97706] text-[#111524]'
                      : 'bg-[#1A1A1A] hover:bg-[#333333] text-white'
                  }`}
                >
                  Book Demo for {plan.name}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* ================================================================= */}
      {/* EDITORIAL FOOTER                                                  */}
      {/* ================================================================= */}
      <footer className="bg-[#111524] text-[#FBF7F0] py-14 px-5 sm:px-8 border-t border-white/10">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-10 pb-10 border-b border-white/10">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src={PLATFORM_CONFIG.logos.symbolWhiteReversed}
                alt={PLATFORM_CONFIG.name}
                className="h-8 w-8"
              />
              <span className="font-bold text-lg">{PLATFORM_CONFIG.name}</span>
            </div>
            <p className="text-xs sm:text-sm text-[#B8C0D4] max-w-md leading-relaxed">
              {PLATFORM_CONFIG.description}
            </p>
          </div>
          <div className="space-y-2.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-[#F59E0B]">Platform</p>
            <div className="flex flex-col gap-2 text-[#D0D5E2]">
              <button
                type="button"
                onClick={() => jumpToS(0.2)}
                className="text-left hover:text-white cursor-pointer"
              >
                5-Act Story
              </button>
              <a href="#portals" className="hover:text-white">
                5 Connected Portals
              </a>
              <a href="#pricing" className="hover:text-white">
                Pricing &amp; Plans
              </a>
              <Link href="/level-test" className="hover:text-white">
                Free CEFR Level Test
              </Link>
            </div>
          </div>
          <div className="space-y-2.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-[#F59E0B]">Get Started</p>
            <div className="flex flex-col gap-2 text-[#D0D5E2]">
              <button
                type="button"
                onClick={() => setDemoOpen(true)}
                className="text-left hover:text-white cursor-pointer"
              >
                Book a Free Demo
              </button>
              <a
                href={WHATSAPP_DEMO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white"
              >
                Chat on WhatsApp
              </a>
              <Link href="/auth" className="hover:text-white">
                Portal Login
              </Link>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto pt-6 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#98A2B8]">
          <p>© {new Date().getFullYear()} {PLATFORM_CONFIG.name}. All rights reserved.</p>
          <p>Built for Indian Coaching Institutes • 0% UPI Commission</p>
        </div>
      </footer>

      {/* ================================================================= */}
      {/* LIQUID-GLASS "BOOK A FREE DEMO" MODAL (Portaled above fixed nav)  */}
      {/* ================================================================= */}
      {demoOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setDemoOpen(false);
            }}
            className="fixed inset-0 z-[999] bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Book a Free Demo"
          >
            <div className="w-full max-w-md rounded-3xl border border-white/20 bg-[#FFFCF7]/95 backdrop-blur-xl text-[#1A1A1A] p-6 sm:p-7 shadow-2xl space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D6284F]">
                    Free 15-Minute Walkthrough
                  </p>
                  <h3
                    className="text-2xl font-semibold mt-0.5"
                    style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}
                  >
                    Tell us about your institute.
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDemoOpen(false)}
                  aria-label="Close modal"
                  className="p-2 rounded-full border border-[#E4DDD0] hover:bg-black/5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitDemo} className="space-y-3.5 text-xs">
                <div>
                  <label className="font-bold block mb-1">Your Name *</label>
                  <input
                    type="text"
                    required
                    value={demoForm.name}
                    onChange={(e) => setDemoForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Rajesh Sharma"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD5C7] bg-white focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Coaching Institute Name *</label>
                  <input
                    type="text"
                    required
                    value={demoForm.institute}
                    onChange={(e) => setDemoForm((p) => ({ ...p, institute: e.target.value }))}
                    placeholder="e.g. Bright Future Academy"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD5C7] bg-white focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold block mb-1">WhatsApp / Phone *</label>
                    <input
                      type="tel"
                      required
                      value={demoForm.phone}
                      onChange={(e) => setDemoForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="10-digit mobile"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD5C7] bg-white focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Student Count</label>
                    <select
                      value={demoForm.students}
                      onChange={(e) => setDemoForm((p) => ({ ...p, students: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD5C7] bg-white focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                    >
                      <option>Under 50 students</option>
                      <option>50–150 students</option>
                      <option>150–300 students</option>
                      <option>300–1000 students</option>
                      <option>1000+ students</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="font-bold block mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={demoForm.email}
                    onChange={(e) => setDemoForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="you@academy.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD5C7] bg-white focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                  />
                </div>

                {demoResult && (
                  <p
                    className={`rounded-xl px-3.5 py-2.5 font-semibold ${
                      demoResult.type === 'ok'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {demoResult.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={demoSubmitting}
                  className="w-full py-3 rounded-full bg-[#111524] hover:bg-[#1E2540] text-white font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {demoSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{demoSubmitting ? 'Sending...' : 'Request Free Demo'}</span>
                </button>

                <a
                  href={WHATSAPP_DEMO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white font-bold flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Or Chat Directly on WhatsApp</span>
                </a>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
