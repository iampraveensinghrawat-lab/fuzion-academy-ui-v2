'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BookOpen,
  Gamepad2,
  MessageCircle,
  Play,
  QrCode,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export interface OrbitCardsHeroProps {
  onOpenEnquiry: () => void;
}

type CardTone =
  | 'lime'
  | 'violet'
  | 'orange'
  | 'blue'
  | 'pink'
  | 'teal'
  | 'green'
  | 'dark'
  | 'metallic'
  | 'glass';

interface OrbitItem {
  id: string;
  angleOffset: number;
  tier: -1 | 0 | 1; // -1 = upper forehead, 0 = mid face, 1 = lower chin/neck
  label?: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone: CardTone;
  size: 'lg' | 'md' | 'sm';
}

// 14 curved 3D cards distributed across 3 staggered vertical tiers wrapping around the head
const ORBIT_ITEMS: OrbitItem[] = [
  // Front-arc starting positions matched to a balanced Mindly composition
  {
    id: 'metallic-top',
    angleOffset: -18,
    tier: -1,
    tone: 'metallic',
    size: 'lg',
  },
  {
    id: 'games',
    angleOffset: 24,
    tier: -1,
    label: '160+ Games',
    subtitle: 'Play & earn XP.',
    icon: Gamepad2,
    tone: 'lime',
    size: 'lg',
  },
  {
    id: 'cefr',
    angleOffset: -6,
    tier: 1,
    label: 'CEFR Test',
    subtitle: 'Track progress.',
    icon: Sparkles,
    tone: 'pink',
    size: 'lg',
  },
  {
    id: 'live',
    angleOffset: 54,
    tier: 0,
    label: 'Live Classes',
    subtitle: 'Meet & Zoom.',
    icon: Video,
    tone: 'blue',
    size: 'md',
  },
  {
    id: 'blank-r1',
    angleOffset: 84,
    tier: 1,
    tone: 'glass',
    size: 'md',
  },
  {
    id: 'blank-l1',
    angleOffset: -58,
    tier: 0,
    tone: 'glass',
    size: 'md',
  },
  {
    id: 'upi',
    angleOffset: -90,
    tier: 1,
    label: 'PhonePe QR',
    subtitle: 'Instant UPI pay.',
    icon: QrCode,
    tone: 'teal',
    size: 'md',
  },
  {
    id: 'whatsapp',
    angleOffset: 118,
    tier: -1,
    label: 'WhatsApp',
    subtitle: '1-tap alerts.',
    icon: MessageCircle,
    tone: 'green',
    size: 'md',
  },
  {
    id: 'receipts',
    angleOffset: 148,
    tier: 0,
    label: 'Receipts',
    subtitle: 'A4 PDF copy.',
    icon: Receipt,
    tone: 'orange',
    size: 'md',
  },
  {
    id: 'certs',
    angleOffset: 178,
    tier: -1,
    label: 'Certificates',
    subtitle: 'Story cards.',
    icon: Award,
    tone: 'violet',
    size: 'md',
  },
  {
    id: 'materials',
    angleOffset: -152,
    tier: 0,
    label: 'PDF Packs',
    subtitle: '100+ lessons.',
    icon: BookOpen,
    tone: 'blue',
    size: 'md',
  },
  {
    id: 'portals',
    angleOffset: -124,
    tier: -1,
    label: '4 Portals',
    subtitle: 'Synced live.',
    icon: ShieldCheck,
    tone: 'dark',
    size: 'md',
  },
  {
    id: 'blank-b1',
    angleOffset: 102,
    tier: 1,
    tone: 'glass',
    size: 'sm',
  },
  {
    id: 'blank-b2',
    angleOffset: -102,
    tier: 1,
    tone: 'glass',
    size: 'sm',
  },
];

const ICON_TONE_CLASS: Record<CardTone, string> = {
  lime: 'bg-gradient-to-br from-[#D9F99D] via-[#84CC16] to-[#3F6212] text-white',
  violet: 'bg-gradient-to-br from-[#DDD6FE] via-[#8B5CF6] to-[#5B21B6] text-white',
  orange: 'bg-gradient-to-br from-[#FED7AA] via-[#F97316] to-[#C2410C] text-white',
  blue: 'bg-gradient-to-br from-[#BFDBFE] via-[#3B82F6] to-[#1D4ED8] text-white',
  pink: 'bg-gradient-to-br from-[#FBCFE8] via-[#EC4899] to-[#BE185D] text-white',
  teal: 'bg-gradient-to-br from-[#99F6E4] via-[#14B8A6] to-[#0F766E] text-white',
  green: 'bg-gradient-to-br from-[#A7F3D0] via-[#10B981] to-[#0F5132] text-white',
  dark: 'bg-[#171717] text-white',
  metallic: 'bg-[#2C2C2C] text-white',
  glass: 'bg-[#E5E3DD] text-[#5C5B57]',
};

const RING_SECONDS = 42;

export default function OrbitCardsHero({ onOpenEnquiry }: OrbitCardsHeroProps) {
  const [spinDeg, setSpinDeg] = useState(0);
  const [viewportMode, setViewportMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  useEffect(() => {
    const updateMode = () => {
      const w = window.innerWidth;
      if (w < 640) setViewportMode('mobile');
      else if (w < 1024) setViewportMode('tablet');
      else setViewportMode('desktop');
    };
    updateMode();
    window.addEventListener('resize', updateMode, { passive: true });
    return () => window.removeEventListener('resize', updateMode);
  }, []);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    let rafId = 0;
    let last = performance.now();
    const degPerMs = 360 / (RING_SECONDS * 1000);

    const tick = (now: number) => {
      const dt = Math.min(now - last, 64);
      last = now;
      setSpinDeg((prev) => (prev + dt * degPerMs) % 360);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const isMobile = viewportMode === 'mobile';
  const isTablet = viewportMode === 'tablet';

  // Cylindrical orbit radii tuned closely around the head & shoulders
  const radiusX = isMobile ? 168 : isTablet ? 245 : 300;
  const radiusZ = isMobile ? 115 : isTablet ? 165 : 205;
  const tierStepY = isMobile ? 54 : isTablet ? 74 : 88;
  const tiltSlope = isMobile ? 16 : 26;
  const centerTop = isMobile ? '54%' : '52%';

  // Project every card in 3D space and split strictly into back (behind portrait) & front (in front of portrait)
  const projected = ORBIT_ITEMS.map((item) => {
    const totalDeg = ((item.angleOffset + spinDeg) % 360 + 360) % 360;
    const rad = (totalDeg * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);

    const x = sin * radiusX;
    const z = cos * radiusZ;
    // Slight cylinder tilt so upper/lower tiers arc naturally around the portrait head
    const y = item.tier * tierStepY - sin * tiltSlope + cos * (isMobile ? 16 : 24);
    const rotateY = sin * 62;
    const rotateZ = item.tier * 2.2 - 2.2;
    const scale = 0.74 + (cos + 1) * 0.16;
    const isFront = cos > -0.02;

    return { item, sin, cos, x, y, z, rotateY, rotateZ, scale, isFront };
  });

  const backCards = projected
    .filter((p) => !p.isFront)
    .sort((a, b) => a.cos - b.cos);
  const frontCards = projected
    .filter((p) => p.isFront)
    .sort((a, b) => a.cos - b.cos);

  const renderCard = (p: (typeof projected)[number], faceFront: boolean) => {
    const { item, cos, x, y, z, rotateY, rotateZ, scale } = p;
    const Icon = item.icon;
    const isMetallic = item.tone === 'metallic';
    const isBlankGlass = item.tone === 'glass';

    const dims =
      item.size === 'lg'
        ? isMobile
          ? 'w-[116px] h-[68px]'
          : isTablet
          ? 'w-[144px] h-[82px]'
          : 'w-[162px] h-[94px]'
        : item.size === 'md'
        ? isMobile
          ? 'w-[100px] h-[60px]'
          : isTablet
          ? 'w-[126px] h-[74px]'
          : 'w-[142px] h-[82px]'
        : isMobile
        ? 'w-[76px] h-[48px]'
        : 'w-[108px] h-[66px]';

    const frontOpacity = Math.min(1, 0.72 + Math.max(0, cos) * 0.34);
    const backOpacity = 0.42 + (cos + 1) * 0.25;

    return (
      <div
        key={item.id}
        style={{
          position: 'absolute',
          left: '50%',
          top: centerTop,
          opacity: faceFront ? frontOpacity : backOpacity,
          transform: `translate(-50%, -50%) perspective(1750px) translate3d(${x.toFixed(
            1
          )}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${rotateY.toFixed(
            1
          )}deg) rotateZ(${rotateZ.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
          willChange: 'transform, opacity',
        }}
      >
        {faceFront ? (
          <div
            className={`${dims} rounded-[18px] border flex items-center justify-center px-3 transition-shadow ${
              isMetallic
                ? 'bg-gradient-to-br from-[#232323] via-[#5F5F5F] to-[#D8D8D4] border-white/40 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.5)]'
                : isBlankGlass
                ? 'bg-white/62 backdrop-blur-md border-white/80 shadow-[0_14px_30px_-18px_rgba(20,20,20,0.2)]'
                : 'bg-white/88 backdrop-blur-md border-white shadow-[0_20px_42px_-20px_rgba(20,20,20,0.28)] ring-1 ring-black/[0.05]'
            }`}
          >
            {!isMetallic && !isBlankGlass && Icon && (
              <div className="flex items-center gap-2.5 w-full min-w-0">
                <span
                  className={`w-7 h-7 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                    ICON_TONE_CLASS[item.tone]
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px]" />
                </span>
                <div className="min-w-0 text-left">
                  <p className="text-[11px] sm:text-[13px] font-semibold leading-tight text-[#141414] truncate">
                    {item.label}
                  </p>
                  {item.subtitle && (
                    <p className="hidden sm:block text-[10px] leading-tight text-[#7D7C79] mt-0.5 truncate">
                      {item.subtitle}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Back hemisphere muted stone silhouette behind portrait — no mirrored text */
          <div
            className={`${dims} rounded-[18px] bg-[#E9E9E6] border border-[#DDDCD8]/80`}
          />
        )}
      </div>
    );
  };

  return (
    <section
      aria-label="Fuzion Academy overview"
      className="relative w-full overflow-hidden bg-[#FBFAF7] text-[#141414] pt-24 sm:pt-28 lg:pt-32 pb-6 sm:pb-10"
    >
      {/* Upper-right rotating circular academy stamp (visible on md+) */}
      <div
        aria-hidden="true"
        className="hidden md:flex items-center justify-center absolute top-28 right-6 lg:right-12 xl:right-16 w-[86px] h-[86px] lg:w-24 lg:h-24 z-30 pointer-events-none select-none"
      >
        <svg viewBox="0 0 120 120" className="w-full h-full oh-spin-slow">
          <defs>
            <path
              id="fuzion-stamp-circle"
              d="M 60, 60 m -44, 0 a 44,44 0 1,1 88,0 a 44,44 0 1,1 -88,0"
            />
          </defs>
          <text
            fill="#4B4A46"
            fontSize="8.8"
            fontWeight="600"
            letterSpacing="2.0"
            className="uppercase"
          >
            <textPath href="#fuzion-stamp-circle">
              FUZION ACADEMY &bull; PRATAP VIHAR &bull;
            </textPath>
          </text>
        </svg>
        <svg
          viewBox="0 0 24 24"
          className="w-4 h-4 text-[#141414] absolute oh-twinkle"
          fill="currentColor"
        >
          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
        </svg>
      </div>

      {/* Hero Editorial Copy */}
      <div className="relative z-30 mx-auto max-w-4xl px-4 sm:px-6 text-center">
        <h1
          className="font-editorial text-[2.95rem] sm:text-[4.6rem] lg:text-[5.8rem] leading-[0.93] tracking-[-0.04em] text-[#141414] oh-rise"
          style={{ animationDelay: '0.06s' }}
        >
          <span className="block font-medium">Speak with clarity</span>
          <span className="block italic font-normal text-[#141414] mt-1">
            for a brighter future.
          </span>
        </h1>

        <p
          className="mx-auto mt-4 sm:mt-5 max-w-[54ch] text-sm sm:text-base lg:text-[17px] leading-relaxed text-[#6E6D69] oh-rise"
          style={{ animationDelay: '0.2s' }}
        >
          {ACADEMY_CONFIG.name} unites live coaching in Pratap Vihar with 160+ interactive ESL games, CEFR level testing, WhatsApp parent reports, and instant PDF fee receipts.
        </p>

        <div
          className="mt-6 sm:mt-7 flex flex-wrap items-center justify-center gap-3 oh-rise"
          style={{ animationDelay: '0.34s' }}
        >
          <Link
            href="/level-test"
            className="group inline-flex items-center gap-2 h-11 sm:h-12 px-5 sm:px-6 rounded-full bg-[#141414] hover:bg-[#0F5132] text-white text-xs sm:text-sm font-medium transition-colors duration-200 shadow-[0_14px_28px_-14px_rgba(20,20,20,0.6)]"
          >
            <span>Take Free Level Test</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>

          <button
            type="button"
            onClick={onOpenEnquiry}
            className="inline-flex items-center gap-2.5 h-11 sm:h-12 px-4 sm:px-5 rounded-full bg-[#FDFCFA] hover:bg-white border border-[#E5E3DD] text-[#141414] text-xs sm:text-sm font-medium transition-colors cursor-pointer"
          >
            <span className="w-6 h-6 rounded-full bg-[#141414] text-white flex items-center justify-center">
              <Play className="w-3 h-3 fill-current ml-0.5" />
            </span>
            <span>Book Free Demo</span>
          </button>
        </div>
      </div>

      {/* Centerpiece 3D Cylindrical Orbit Stage */}
      <div className="relative mx-auto max-w-[1440px] h-[360px] sm:h-[470px] lg:h-[540px] mt-0 px-4">
        {/* Delicate curved SVG connector lines linking floating cards toward the orbit ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 540"
          fill="none"
          className="hidden md:block absolute inset-0 w-full h-full pointer-events-none z-10"
        >
          <path
            d="M 190 112 C 180 250, 290 295, 445 280"
            stroke="#CFCBC3"
            strokeWidth="1.2"
            className="oh-draw-path"
          />
          <path
            d="M 190 112 C 180 250, 290 295, 445 280"
            stroke="#0F5132"
            strokeWidth="1.8"
            strokeLinecap="round"
            className="oh-pulse-path"
          />
          <path
            d="M 1245 130 C 1255 255, 1140 295, 995 280"
            stroke="#CFCBC3"
            strokeWidth="1.2"
            className="oh-draw-path"
          />
        </svg>

        {/* Left tilted floating feature card (visible on md+) */}
        <div className="hidden md:block absolute left-5 lg:left-14 xl:left-24 -top-12 lg:-top-16 w-[178px] lg:w-[205px] rounded-2xl bg-[#FDFDFC] border border-[#E8E6E0] shadow-[0_24px_48px_-30px_rgba(20,20,20,0.3)] p-3.5 lg:p-4 z-30 oh-float-a">
          <div className="w-9 h-9 rounded-full bg-[#F3F2EE] flex items-center justify-center gap-0.5 mb-2.5">
            {[10, 18, 13, 20, 11].map((h, idx) => (
              <span
                key={idx}
                className="w-[3px] rounded-full bg-[#0F5132] oh-eq-bar"
                style={{ height: `${h}px`, animationDelay: `${-idx * 0.18}s` }}
              />
            ))}
          </div>
          <p className="text-[13px] lg:text-sm font-semibold leading-snug text-[#141414]">
            Turn practice into fluency.
          </p>
          <p className="text-[11px] lg:text-xs leading-relaxed text-[#7D7C79] mt-1">
            Speak, play 160+ games, and track real XP daily.
          </p>
        </div>

        {/* Right tilted floating portals card (visible on md+) */}
        <div className="hidden md:block absolute right-5 lg:right-14 xl:right-24 -top-4 lg:-top-6 w-[178px] lg:w-[205px] rounded-2xl bg-[#FDFDFC] border border-[#E8E6E0] shadow-[0_24px_48px_-30px_rgba(20,20,20,0.3)] p-3.5 lg:p-4 z-30 oh-float-b">
          <div className="flex items-center -space-x-2 mb-2.5">
            {['S', 'T', 'P', 'A'].map((letter, idx) => (
              <span
                key={letter}
                className={`w-7 h-7 lg:w-8 lg:h-8 rounded-full border-2 border-white flex items-center justify-center text-[10px] lg:text-[11px] font-bold text-white ${
                  idx === 0
                    ? 'bg-[#0F5132]'
                    : idx === 1
                    ? 'bg-[#1D4ED8]'
                    : idx === 2
                    ? 'bg-[#0F766E]'
                    : 'bg-[#141414]'
                }`}
              >
                {letter}
              </span>
            ))}
            <span className="w-7 h-7 lg:w-8 lg:h-8 rounded-full border-2 border-white bg-[#F3F2EE] text-[#141414] flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-[13px] lg:text-sm font-semibold leading-snug text-[#141414]">
            Four connected portals.
          </p>
          <p className="text-[11px] lg:text-xs leading-relaxed text-[#7D7C79] mt-1">
            Student, Teacher, Parent &amp; Admin synced live.
          </p>
        </div>

        {/* LAYER 1 (z-10): Back-hemisphere orbit cards behind portrait */}
        <div className="absolute inset-0 z-10 pointer-events-none" aria-hidden="true">
          {backCards.map((p) => renderCard(p, false))}
        </div>

        {/* LAYER 2 (z-20): Dead-center B&W Editorial Portrait (outer wrapper keeps -translate-x-1/2 intact!) */}
        <div
          className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[270px] sm:w-[370px] lg:w-[430px] h-[335px] sm:h-[445px] lg:h-[515px] z-20 pointer-events-none select-none"
          style={{ mixBlendMode: 'multiply' }}
        >
          <div
            className="relative w-full h-full oh-head"
            style={{
              WebkitMaskImage:
                'radial-gradient(ellipse 76% 90% at 50% 58%, #000 58%, transparent 100%)',
              maskImage:
                'radial-gradient(ellipse 76% 90% at 50% 58%, #000 58%, transparent 100%)',
            }}
          >
            <Image
              src="/landing/hero-portrait.jpg"
              alt="Confident Fuzion Academy learner looking ahead"
              fill
              priority
              unoptimized
              className="object-cover object-top contrast-110"
            />
          </div>
        </div>

        {/* LAYER 3 (z-30): Front-hemisphere curved frosted-glass cards passing in front of portrait */}
        <div className="absolute inset-0 z-30 pointer-events-none" aria-hidden="true">
          {frontCards.map((p) => renderCard(p, true))}
        </div>

        {/* Bottom-left & bottom-right editorial callouts (visible on md+) */}
        <div className="hidden md:block absolute left-6 lg:left-14 xl:left-20 bottom-6 lg:bottom-8 z-30 space-y-2.5">
          <span className="block w-6 h-px bg-[#C7C5BE]" />
          <p className="text-[11px] lg:text-xs leading-snug text-[#7D7C79] max-w-[20ch]">
            {ACADEMY_CONFIG.location} &bull; Live Hybrid Batches
          </p>
          <div className="flex items-center -space-x-1.5 pt-0.5">
            {['R', 'K', 'A', 'P'].map((ch, idx) => (
              <span
                key={ch}
                className={`w-7 h-7 rounded-full border-2 border-[#FBFAF7] text-[10px] font-bold text-white flex items-center justify-center ${
                  idx % 2 === 0 ? 'bg-[#0F5132]' : 'bg-[#2C2C2C]'
                }`}
              >
                {ch}
              </span>
            ))}
            <span className="w-7 h-7 rounded-full border-2 border-[#FBFAF7] bg-white text-[10px] font-bold text-[#141414] flex items-center justify-center shadow-xs">
              +
            </span>
          </div>
        </div>

        <div className="hidden md:block absolute right-6 lg:right-14 xl:right-20 bottom-6 lg:bottom-8 z-30 text-right space-y-2">
          <svg
            viewBox="0 0 24 24"
            className="w-4 h-4 text-[#141414] ml-auto oh-twinkle"
            fill="currentColor"
          >
            <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
          </svg>
          <span className="block w-6 h-px bg-[#C7C5BE] ml-auto" />
          <p className="text-[11px] lg:text-xs leading-snug text-[#7D7C79]">
            Less hesitation.<br />More fluency.
          </p>
        </div>
      </div>
    </section>
  );
}
