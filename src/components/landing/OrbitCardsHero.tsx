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

interface OrbitItem {
  id: string;
  label?: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: 'green' | 'blue' | 'violet' | 'amber' | 'teal' | 'rose' | 'dark' | 'soft';
}

const ORBIT_ITEMS: OrbitItem[] = [
  { id: 'games', label: '160+ Games', subtitle: 'Play & earn XP daily.', icon: Gamepad2, tone: 'green' },
  { id: 'spacer-1', tone: 'soft' },
  { id: 'live', label: 'Live Classes', subtitle: 'Meet & Zoom synced.', icon: Video, tone: 'blue' },
  { id: 'cefr', label: 'CEFR Test', subtitle: 'Instant A1–C1 score.', icon: Sparkles, tone: 'violet' },
  { id: 'spacer-2', tone: 'dark' },
  { id: 'upi', label: 'PhonePe QR', subtitle: 'One-tap UPI fee pay.', icon: QrCode, tone: 'teal' },
  { id: 'whatsapp', label: 'WhatsApp', subtitle: '1-tap parent alerts.', icon: MessageCircle, tone: 'green' },
  { id: 'spacer-3', tone: 'soft' },
  { id: 'receipts', label: 'PDF Receipts', subtitle: 'A4 verified records.', icon: Receipt, tone: 'amber' },
  { id: 'certs', label: 'Certificates', subtitle: 'Story cards & PDF.', icon: Award, tone: 'rose' },
  { id: 'materials', label: 'PDF Library', subtitle: '100+ study packs.', icon: BookOpen, tone: 'blue' },
  { id: 'portals', label: '4 Portals', subtitle: 'Student to Admin.', icon: ShieldCheck, tone: 'dark' },
];

const TONE_ICON_STYLES: Record<NonNullable<OrbitItem['tone']>, string> = {
  green: 'bg-gradient-to-br from-[#A7F3D0] to-[#0F5132] text-white',
  blue: 'bg-gradient-to-br from-[#BFDBFE] to-[#1D4ED8] text-white',
  violet: 'bg-gradient-to-br from-[#DDD6FE] to-[#6D28D9] text-white',
  amber: 'bg-gradient-to-br from-[#FDE68A] to-[#B45309] text-white',
  teal: 'bg-gradient-to-br from-[#99F6E4] to-[#0F766E] text-white',
  rose: 'bg-gradient-to-br from-[#FECDD3] to-[#BE123C] text-white',
  dark: 'bg-[#1C1C1C] text-white',
  soft: 'bg-[#E5E3DD] text-[#5C5B57]',
};

const RING_SECONDS = 44;

export default function OrbitCardsHero({ onOpenEnquiry }: OrbitCardsHeroProps) {
  const [angle, setAngle] = useState(14);
  const [compactViewport, setCompactViewport] = useState(false);

  useEffect(() => {
    const checkWidth = () => {
      setCompactViewport(window.innerWidth < 768);
    };
    checkWidth();
    window.addEventListener('resize', checkWidth, { passive: true });
    return () => window.removeEventListener('resize', checkWidth);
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
      setAngle((prev) => (prev + dt * degPerMs) % 360);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const radiusX = compactViewport ? 185 : 355;
  const radiusZ = compactViewport ? 115 : 225;
  const verticalTilt = compactViewport ? 22 : 46;

  return (
    <section
      aria-label="Fuzion Academy overview"
      className="relative w-full overflow-hidden bg-[#FBFAF7] text-[#141414] pt-28 sm:pt-32 lg:pt-36 pb-10 sm:pb-14"
    >
      {/* Upper-right rotating circular academy stamp */}
      <div
        aria-hidden="true"
        className="hidden lg:flex items-center justify-center absolute top-28 right-10 xl:right-16 w-24 h-24 z-20 pointer-events-none select-none"
      >
        <svg viewBox="0 0 120 120" className="w-full h-full oh-spin-slow">
          <defs>
            <path
              id="fuzion-stamp-circle"
              d="M 60, 60 m -44, 0 a 44,44 0 1,1 88,0 a 44,44 0 1,1 -88,0"
            />
          </defs>
          <text
            fill="#5C5B57"
            fontSize="8.8"
            fontWeight="600"
            letterSpacing="2.1"
            className="uppercase"
          >
            <textPath href="#fuzion-stamp-circle">
              FUZION ACADEMY &bull; PRATAP VIHAR &bull;
            </textPath>
          </text>
        </svg>
        <svg
          viewBox="0 0 24 24"
          className="w-4 h-4 text-[#0F5132] absolute oh-twinkle"
          fill="currentColor"
        >
          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
        </svg>
      </div>

      {/* Hero Editorial Copy */}
      <div className="relative z-20 mx-auto max-w-4xl px-4 sm:px-6 text-center">
        <h1
          className="font-editorial text-[3.1rem] sm:text-[4.8rem] lg:text-[6rem] leading-[0.94] tracking-[-0.04em] text-[#141414] oh-rise"
          style={{ animationDelay: '0.08s' }}
        >
          <span className="block font-medium">Speak with clarity</span>
          <span className="block italic font-normal text-[#141414] mt-1">
            for a brighter future.
          </span>
        </h1>

        <p
          className="mx-auto mt-5 sm:mt-6 max-w-[54ch] text-sm sm:text-base lg:text-[17px] leading-relaxed text-[#6E6D69] oh-rise"
          style={{ animationDelay: '0.24s' }}
        >
          {ACADEMY_CONFIG.name} unites live coaching in Pratap Vihar with 160+ interactive ESL games, CEFR level testing, WhatsApp parent reports, and instant PDF fee receipts.
        </p>

        <div
          className="mt-7 sm:mt-8 flex flex-wrap items-center justify-center gap-3 oh-rise"
          style={{ animationDelay: '0.38s' }}
        >
          <Link
            href="/level-test"
            className="group inline-flex items-center gap-2 h-12 px-6 rounded-full bg-[#141414] hover:bg-[#0F5132] text-white text-sm font-medium transition-colors duration-200 shadow-[0_14px_28px_-14px_rgba(20,20,20,0.6)]"
          >
            <span>Take Free Level Test</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>

          <button
            type="button"
            onClick={onOpenEnquiry}
            className="inline-flex items-center gap-2.5 h-12 px-5 rounded-full bg-[#FDFCFA] hover:bg-white border border-[#E5E3DD] text-[#141414] text-sm font-medium transition-colors cursor-pointer"
          >
            <span className="w-6 h-6 rounded-full bg-[#141414] text-white flex items-center justify-center">
              <Play className="w-3 h-3 fill-current ml-0.5" />
            </span>
            <span>Book Free Demo</span>
          </button>
        </div>
      </div>

      {/* Centerpiece 3D Orbit Stage */}
      <div className="relative mx-auto max-w-[1380px] h-[360px] sm:h-[440px] lg:h-[500px] mt-4 sm:mt-2 px-4">
        {/* Delicate curved SVG connector lines linking side cards toward the orbit ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1380 500"
          fill="none"
          className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none z-10"
        >
          <path
            d="M 215 110 C 205 225, 295 275, 425 268"
            stroke="#CFCBC3"
            strokeWidth="1.2"
            className="oh-draw-path"
          />
          <path
            d="M 215 110 C 205 225, 295 275, 425 268"
            stroke="#0F5132"
            strokeWidth="1.8"
            strokeLinecap="round"
            className="oh-pulse-path"
          />
          <path
            d="M 1165 135 C 1175 245, 1085 280, 955 268"
            stroke="#CFCBC3"
            strokeWidth="1.2"
            className="oh-draw-path"
          />
        </svg>

        {/* Left tilted floating feature card */}
        <div
          className="hidden lg:block absolute left-10 xl:left-20 top-0 w-[205px] rounded-2xl bg-[#FDFDFC] border border-[#E8E6E0] shadow-[0_24px_48px_-30px_rgba(20,20,20,0.3)] p-4 z-30 oh-float-a"
        >
          <div className="w-10 h-10 rounded-full bg-[#F3F2EE] flex items-center justify-center gap-0.5 mb-3">
            {[10, 18, 14, 20, 12].map((h, idx) => (
              <span
                key={idx}
                className="w-[3px] rounded-full bg-[#0F5132] oh-eq-bar"
                style={{ height: `${h}px`, animationDelay: `${-idx * 0.18}s` }}
              />
            ))}
          </div>
          <p className="text-sm font-semibold leading-snug text-[#141414]">
            Turn practice into fluency.
          </p>
          <p className="text-xs leading-relaxed text-[#7D7C79] mt-1">
            Speak, play 160+ games, and track real XP daily.
          </p>
        </div>

        {/* Right tilted floating portals card */}
        <div
          className="hidden lg:block absolute right-10 xl:right-20 top-6 w-[205px] rounded-2xl bg-[#FDFDFC] border border-[#E8E6E0] shadow-[0_24px_48px_-30px_rgba(20,20,20,0.3)] p-4 z-30 oh-float-b"
        >
          <div className="flex items-center -space-x-2 mb-3">
            {['S', 'T', 'P', 'A'].map((letter, idx) => (
              <span
                key={letter}
                className={`w-8 h-8 rounded-full border-2 border-white flex items-center justify-center text-[11px] font-bold text-white ${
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
            <span className="w-8 h-8 rounded-full border-2 border-white bg-[#F3F2EE] text-[#141414] flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-sm font-semibold leading-snug text-[#141414]">
            Four connected portals.
          </p>
          <p className="text-xs leading-relaxed text-[#7D7C79] mt-1">
            Student, Teacher, Parent &amp; Admin synced live.
          </p>
        </div>

        {/* Central B&W Editorial Portrait */}
        <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[250px] sm:w-[320px] lg:w-[360px] h-[310px] sm:h-[395px] lg:h-[445px] z-20 pointer-events-none select-none oh-head">
          <div
            className="relative w-full h-full"
            style={{
              WebkitMaskImage:
                'radial-gradient(ellipse 74% 88% at 50% 56%, #000 58%, transparent 100%)',
              maskImage:
                'radial-gradient(ellipse 74% 88% at 50% 56%, #000 58%, transparent 100%)',
            }}
          >
            <Image
              src="/landing/hero-portrait.jpg"
              alt="Confident Fuzion Academy learner looking ahead"
              fill
              priority
              unoptimized
              className="object-cover object-top mix-blend-multiply contrast-105"
            />
          </div>
        </div>

        {/* Thin curved orbit floor guide */}
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-[58%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#DFDDD6] pointer-events-none z-10"
          style={{
            width: `${radiusX * 2}px`,
            height: `${verticalTilt * 2.1}px`,
            transform: 'translate(-50%, -50%) rotate(-2.5deg)',
          }}
        />

        {/* True 3D Orbiting Cards Ring */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ perspective: '1600px' }}
          aria-hidden="true"
        >
          {ORBIT_ITEMS.map((item, idx) => {
            const baseDeg = (360 / ORBIT_ITEMS.length) * idx + angle;
            const rad = (baseDeg * Math.PI) / 180;
            const sin = Math.sin(rad);
            const cos = Math.cos(rad);

            const x = sin * radiusX;
            const z = cos * radiusZ;
            const y = -sin * 16 + cos * verticalTilt - 8;

            const isFront = cos > 0.02;
            const scale = 0.72 + (cos + 1) * 0.16;
            const rotateY = sin * 28;
            const opacity = isFront ? 0.88 + cos * 0.12 : 0.42 + (cos + 1) * 0.24;
            const Icon = item.icon;
            const isDarkTile = item.tone === 'dark' && !item.label;
            const isSpacer = !item.label;

            return (
              <div
                key={item.id}
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: compactViewport ? '54%' : '56%',
                  zIndex: isFront ? 30 + Math.round(cos * 10) : 5 + Math.round((cos + 1) * 5),
                  opacity,
                  transform: `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${rotateY.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
                  willChange: 'transform, opacity',
                }}
              >
                {isFront ? (
                  <div
                    className={`rounded-2xl border backdrop-blur-md transition-colors ${
                      isSpacer
                        ? compactViewport
                          ? 'w-20 h-14'
                          : 'w-28 h-20'
                        : compactViewport
                        ? 'w-[122px] p-2.5'
                        : 'w-[154px] p-3.5'
                    } ${
                      isDarkTile
                        ? 'bg-gradient-to-br from-[#2A2A2A] via-[#686868] to-[#D4D4D0] border-white/40 shadow-[0_18px_36px_-20px_rgba(0,0,0,0.45)]'
                        : 'bg-white/82 border-white shadow-[0_18px_36px_-20px_rgba(20,20,20,0.22)] ring-1 ring-black/[0.04]'
                    }`}
                  >
                    {!isSpacer && Icon && (
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                            TONE_ICON_STYLES[item.tone || 'green']
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[11px] sm:text-[13px] font-semibold leading-tight text-[#141414] truncate">
                            {item.label}
                          </p>
                          <p className="hidden sm:block text-[10px] leading-tight text-[#7D7C79] mt-0.5">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Back hemisphere muted silhouette behind portrait */
                  <div
                    className={`rounded-2xl bg-[#EBEBE9] border border-[#E0DFDC] ${
                      isSpacer
                        ? compactViewport
                          ? 'w-16 h-12'
                          : 'w-24 h-16'
                        : compactViewport
                        ? 'w-24 h-14'
                        : 'w-32 h-20'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Subtle bottom-left & bottom-right editorial callouts */}
        <div className="hidden lg:block absolute left-8 xl:left-16 bottom-6 z-20 space-y-2.5">
          <span className="block w-6 h-px bg-[#C7C5BE]" />
          <p className="text-xs leading-snug text-[#7D7C79] max-w-[20ch]">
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

        <div className="hidden lg:block absolute right-8 xl:right-16 bottom-6 z-20 text-right space-y-2">
          <svg
            viewBox="0 0 24 24"
            className="w-4 h-4 text-[#0F5132] ml-auto oh-twinkle"
            fill="currentColor"
          >
            <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
          </svg>
          <span className="block w-6 h-px bg-[#C7C5BE] ml-auto" />
          <p className="text-xs leading-snug text-[#7D7C79]">
            Less hesitation.<br />More fluency.
          </p>
        </div>
      </div>
    </section>
  );
}
