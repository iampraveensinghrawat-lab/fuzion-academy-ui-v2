'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Gamepad2,
  MessageSquare,
  Mic,
  Pause,
  Play,
  Presentation,
  ReceiptText,
  Search,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { HERO_BUBBLE_STAGES, PORTAL_LINKS, type PortalLink } from '@/data/marketing/home';

function BubbleIcon({ icon }: { icon: (typeof HERO_BUBBLE_STAGES)[number]['icon'] }) {
  switch (icon) {
    case 'schedule':
      return <Clock className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'receipt_long':
      return <ReceiptText className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'record_voice_over':
      return <Mic className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'account_balance_wallet':
      return <Wallet className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'search':
      return <Search className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'verified':
      return <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />;
  }
}

function PortalChipIcon({ icon }: { icon: PortalLink['icon'] }) {
  switch (icon) {
    case 'games':
      return <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'teacher':
      return <Presentation className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'parent':
      return <Users className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'admin':
      return <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'classes':
      return <Video className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'crm':
      return <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'fees':
      return <ReceiptText className="w-3.5 h-3.5" aria-hidden="true" />;
  }
}

const SEARCH_QUERY = 'Best Coaching ERP & LMS';

const FINALE_FEATURES = [
  { label: '200+ Games', dotClass: 'bg-sys-module-student' },
  { label: 'Auto UPI PDFs', dotClass: 'bg-sys-module-fees' },
  { label: 'Parent Alerts', dotClass: 'bg-sys-module-crm' },
  { label: 'Net Profit', dotClass: 'bg-sys-module-admin' },
];

export function HeroScrollStage() {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stageIdx, setStageIdx] = useState(0);
  const [stageProgress, setStageProgress] = useState(0);
  const [isFinale, setIsFinale] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    const hero = sectionRef.current;
    if (!video || !hero) return;

    video.muted = true;
    video.defaultMuted = true;

    const tryPlay = () => {
      if (!isPaused && video.paused) {
        video.play().catch(() => {});
      }
    };

    tryPlay();
    video.addEventListener('canplay', tryPlay);

    function syncBubble() {
      if (!video) return;
      const dur = video.duration && isFinite(video.duration) ? video.duration : 24.04;
      const pct = Math.min(1, Math.max(0, (video.currentTime || 0) / dur));
      setIsFinale(pct >= 0.915);
      const found = HERO_BUBBLE_STAGES.findIndex(
        (s) => pct >= s.startPct && pct < s.endPct
      );
      if (found === -1) {
        setStageIdx(-1);
        setStageProgress(0);
        return;
      }
      const stage = HERO_BUBBLE_STAGES[found];
      const span = Math.max(0.01, Math.min(1, stage.endPct) - stage.startPct);
      const localPct = Math.min(1, Math.max(0, (pct - stage.startPct) / span));
      setStageIdx(found);
      setStageProgress(localPct);
    }

    let ticking = false;
    function syncVideoOnScroll() {
      ticking = false;
      if (!hero || !video) return;
      const rect = hero.getBoundingClientRect();
      const isScrolledPast = rect.bottom < window.innerHeight * 0.3;
      if (isScrolledPast) {
        if (!video.paused) video.pause();
      } else {
        if (video.paused && !isPaused) video.play().catch(() => {});
      }
    }

    function onScroll() {
      if (!ticking) {
        window.requestAnimationFrame(syncVideoOnScroll);
        ticking = true;
      }
    }

    video.addEventListener('timeupdate', syncBubble);
    video.addEventListener('seeked', syncBubble);
    window.addEventListener('scroll', onScroll, { passive: true });
    syncBubble();

    return () => {
      video.removeEventListener('canplay', tryPlay);
      video.removeEventListener('timeupdate', syncBubble);
      video.removeEventListener('seeked', syncBubble);
      window.removeEventListener('scroll', onScroll);
    };
  }, [isPaused]);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      setIsPaused(false);
    } else {
      video.pause();
      setIsPaused(true);
    }
  }

  const activeStage = stageIdx >= 0 ? HERO_BUBBLE_STAGES[stageIdx] : null;
  const typedLen = activeStage?.showSearch
    ? Math.min(
        SEARCH_QUERY.length,
        Math.max(1, Math.round(Math.min(1, stageProgress / 0.62) * SEARCH_QUERY.length))
      )
    : 0;
  const typedQuery = SEARCH_QUERY.slice(0, typedLen);
  const isSelected = Boolean(
    activeStage?.showSearch && typedLen >= SEARCH_QUERY.length
  );

  const topAccentClass = activeStage?.positive
    ? 'bg-gradient-to-r from-sys-success via-sys-success/70 to-transparent'
    : activeStage?.showSearch
    ? 'bg-gradient-to-r from-sys-primary via-sys-module-fees to-transparent'
    : 'bg-gradient-to-r from-sys-module-fees via-sys-module-fees/50 to-transparent';

  const progressFillClass = activeStage?.positive
    ? 'bg-sys-success'
    : activeStage?.showSearch
    ? 'bg-sys-primary'
    : 'bg-sys-module-fees';

  return (
    <section
      id="hero-section"
      ref={sectionRef}
      className="relative bg-sys-night-ground text-sys-on-night-ground"
    >
      <div id="hero-scroll-track" className="relative">
        <div className="relative min-h-[560px] lg:h-[calc(100vh-72px)] lg:min-h-[680px] lg:max-h-[820px] w-full overflow-hidden flex items-center">
          {/* Full-Bleed 3D Video Backdrop */}
          <video
            id="hero-3d-video"
            ref={videoRef}
            src="/marketing/images/hero_3d_clean.mp4"
            poster="/marketing/images/hero_video_poster.jpg"
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.02] transition-transform duration-150 ease-out will-change-transform"
          />

          {/* Cinematic Contrast Scrims */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B0F1E]/95 via-[#0B0F1E]/75 via-45% to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0B0F1E]/85 via-[#0B0F1E]/30 to-transparent"
          />

          {/* High-Contrast Dark-Glass Video-Synced Story Overlay */}
          {activeStage && (
            <div
              key={stageIdx}
              id="hero-phone-bubble"
              aria-hidden="false"
              style={{
                left: `min(${activeStage.leftPct}%, calc(100% - 284px))`,
                top: `min(${activeStage.topPct}%, calc(100% - 190px))`,
              }}
              className="hidden md:block pointer-events-none md:absolute w-[260px] lg:w-[268px] z-20 animate-bubble-in"
            >
              <div className="relative overflow-hidden bg-[#0B0F1E]/95 backdrop-blur-md border border-white/15 rounded-2xl shadow-lg text-white">
                {/* Top Semantic Accent Hairline */}
                <div className={`h-[2px] w-full ${topAccentClass}`} aria-hidden="true" />

                <div className="p-3 flex flex-col gap-2">
                  {/* Header Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors duration-state-change ${
                          activeStage.positive
                            ? 'bg-[#4ADE80]/15 text-[#4ADE80]'
                            : activeStage.showSearch
                            ? 'bg-sys-primary/20 text-white'
                            : 'bg-[#FBBF24]/15 text-[#FBBF24]'
                        }`}
                      >
                        <BubbleIcon icon={activeStage.icon} />
                      </span>
                      <span
                        className={`font-label text-label-sm truncate transition-colors duration-state-change ${
                          activeStage.positive
                            ? 'text-[#4ADE80]'
                            : activeStage.showSearch
                            ? 'text-white'
                            : 'text-[#FBBF24]'
                        }`}
                      >
                        {activeStage.label}
                      </span>
                    </div>

                    {activeStage.dotIndex >= 0 && (
                      <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                        {[0, 1, 2].map((d) => (
                          <span
                            key={d}
                            className={`h-1.5 rounded-full transition-colors duration-state-change ${
                              d === activeStage.dotIndex
                                ? 'w-4 bg-[#FBBF24]'
                                : 'w-1.5 bg-white/25'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Spotlight-Style Typing Search UI (Typing Beat: 14.3s–18.5s) */}
                  {activeStage.showSearch && (
                    <div className="flex flex-col gap-2 pt-0.5">
                      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/10 border border-white/20 min-h-[40px]">
                        <Search
                          className="w-4 h-4 text-white/75 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-body text-body-sm font-medium text-white truncate">
                          {typedQuery}
                          <span
                            aria-hidden="true"
                            className="inline-block w-[2px] h-3.5 bg-[#FBBF24] animate-cursor-blink align-middle ml-0.5"
                          />
                        </span>
                      </div>

                      <div
                        className={`flex items-center justify-between gap-2 p-2 rounded-lg border transition-colors duration-state-change ${
                          isSelected
                            ? 'bg-[#4ADE80]/10 border-[#4ADE80]/60'
                            : 'bg-white/[0.06] border-white/15'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-sys-night-surface border border-white/20 p-1 shrink-0 flex items-center justify-center">
                            <img
                              src="/brand/shine-your-skill/svg/symbol/sys-symbol-white-reversed.svg"
                              alt="Shine Your Skill"
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="min-w-0">
                            <span
                              className={`font-label text-[11px] block leading-tight transition-colors duration-state-change ${
                                isSelected ? 'text-[#4ADE80]' : 'text-white/60'
                              }`}
                            >
                              shineyourskill.com
                            </span>
                            <span className="font-headline text-body-sm font-medium text-white truncate block leading-tight">
                              Shine Your Skill
                            </span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-[11px] font-medium shrink-0 transition-colors duration-state-change ${
                            isSelected
                              ? 'bg-[#16A34A] text-white'
                              : 'bg-white text-[#0B0F1E]'
                          }`}
                        >
                          {isSelected ? 'Selected ✓' : 'Selected'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Quote Copy */}
                  {activeStage.text && (
                    <p className="font-body text-body-sm font-medium text-white/95 text-pretty leading-5">
                      {activeStage.text}
                    </p>
                  )}

                  {/* Smile Beat Hairline Meta Footer (18.5s–22.0s) */}
                  {activeStage.positive && !activeStage.showBadges && (
                    <div className="pt-2 border-t border-white/10 flex items-center gap-1.5 text-[11px] font-normal text-white/85">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" aria-hidden="true" />
                      <span className="truncate">100% white-label · your brand</span>
                    </div>
                  )}

                  {/* Relaxed Finale 2×2 Feature Matrix (22.0s–24.04s) */}
                  {activeStage.showBadges && (
                    <div className="grid grid-cols-2 gap-1 pt-0.5">
                      {FINALE_FEATURES.map((feat) => (
                        <div
                          key={feat.label}
                          className="flex items-center gap-1.5 px-2 py-1.5 rounded-md bg-white/[0.08] border border-white/15 min-w-0"
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${feat.dotClass}`}
                            aria-hidden="true"
                          />
                          <span className="font-label text-[11px] font-medium text-white truncate">
                            {feat.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live Stage Progress Hairline */}
                <div className="h-[3px] w-full bg-white/15" aria-hidden="true">
                  <div
                    className={`h-full transition-[width] duration-150 ease-linear ${progressFillClass}`}
                    style={{ width: `${Math.round(stageProgress * 100)}%` }}
                  />
                </div>
              </div>

              {/* Thought-Bubble Connector Dots */}
              {!activeStage.showSearch &&
                !activeStage.showBadges &&
                !activeStage.positive &&
                activeStage.pointerSide && (
                <div
                  aria-hidden="true"
                  className={`hidden md:flex flex-col gap-1.5 mt-1.5 ${
                    activeStage.pointerSide === 'right'
                      ? 'items-end -mr-5'
                      : 'items-start -ml-5'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full bg-[#0B0F1E]/95 border border-white/25 shadow-lg ${
                      activeStage.pointerSide === 'right' ? 'mr-3' : 'ml-3'
                    }`}
                  />
                  <span className="w-2 h-2 rounded-full bg-[#0B0F1E]/90 border border-white/25 shadow-md" />
                </div>
              )}
            </div>
          )}

          {/* Overlaid Hero Content */}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-page-margin w-full h-full flex items-center py-8 sm:py-gutter-xl">
            {/* Refined Left Hero Column */}
            <div className="w-full max-w-md lg:max-w-[468px] flex flex-col gap-4 items-start">
              <span className="font-label text-label-sm text-[#FBBF24]">
                {isFinale
                  ? 'Your own branded platform'
                  : 'Shine Your Skill · Coaching ERP & LMS'}
              </span>

              <h1 className="font-display text-display-lg-mobile sm:text-[36px] sm:leading-[42px] md:text-[44px] md:leading-[50px] tracking-[-0.025em] font-semibold text-white text-balance">
                {isFinale ? (
                  <>
                    Turn your coaching into a
                    <span className="text-[#FBBF24] block">recognized brand</span>
                  </>
                ) : (
                  <>
                    Run your coaching institute
                    <span className="text-[#FBBF24] block">under your own brand</span>
                  </>
                )}
              </h1>

              <div className="flex flex-col sm:flex-row w-full sm:w-auto items-stretch sm:items-center gap-3 pt-1">
                <Link
                  href="/demo"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-sys-primary text-white hover:bg-sys-primary-hover transition-colors duration-state-change ease-state-change font-label text-label-lg whitespace-nowrap"
                >
                  <span>{isFinale ? 'Book a free demo' : 'Request a demo'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
                <Link
                  href="/customers"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg border border-white/25 bg-[#0B0F1E]/75 backdrop-blur-sm text-white hover:bg-white/10 transition-colors duration-state-change ease-state-change font-label text-label-lg whitespace-nowrap"
                >
                  See pricing →
                </Link>
              </div>

              {/* Mobile Inline Video-Synced Story Card (shows below buttons on < md) */}
              {activeStage && (
                <div
                  key={`mobile-${stageIdx}`}
                  className="md:hidden w-full overflow-hidden bg-[#0B0F1E]/95 backdrop-blur-xl border border-white/25 rounded-xl shadow-lg text-white animate-bubble-in"
                >
                  <div className={`h-[2px] w-full ${topAccentClass}`} aria-hidden="true" />
                  <div className="p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                            activeStage.positive
                              ? 'bg-[#4ADE80]/20 text-[#4ADE80]'
                              : activeStage.showSearch
                              ? 'bg-sys-primary/25 text-white'
                              : 'bg-[#FBBF24]/20 text-[#FBBF24]'
                          }`}
                        >
                          <BubbleIcon icon={activeStage.icon} />
                        </span>
                        <span
                          className={`font-label text-[11px] font-bold tracking-[0.01em] truncate ${
                            activeStage.positive
                              ? 'text-[#4ADE80]'
                              : activeStage.showSearch
                              ? 'text-white'
                              : 'text-[#FBBF24]'
                          }`}
                        >
                          {activeStage.label}
                        </span>
                      </div>
                      {activeStage.dotIndex >= 0 && (
                        <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                          {[0, 1, 2].map((d) => (
                            <span
                              key={d}
                              className={`h-1.5 rounded-full ${
                                d === activeStage.dotIndex ? 'w-4 bg-[#FBBF24]' : 'w-1.5 bg-white/30'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {activeStage.showSearch && (
                      <div
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors duration-300 ${
                          isSelected
                            ? 'bg-[#4ADE80]/10 border-[#4ADE80]/60'
                            : 'bg-white/10 border-white/20'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Search className="w-3.5 h-3.5 text-white/80 shrink-0" aria-hidden="true" />
                          <span className="font-body text-[12px] font-semibold text-white truncate">
                            {typedQuery}
                            <span
                              aria-hidden="true"
                              className="inline-block w-[2px] h-3 bg-[#FBBF24] animate-cursor-blink align-middle ml-0.5"
                            />
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-[10px] font-bold shrink-0 transition-colors duration-300 ${
                            isSelected
                              ? 'bg-[#16A34A] text-white'
                              : 'bg-white text-[#0B0F1E]'
                          }`}
                        >
                          {isSelected ? 'Shine ✓' : 'Shine'}
                        </span>
                      </div>
                    )}

                    {activeStage.text && (
                      <p className="font-body text-[13px] leading-[19px] font-semibold text-white">
                        {activeStage.text}
                      </p>
                    )}

                    {activeStage.showBadges && (
                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        {FINALE_FEATURES.map((feat) => (
                          <div
                            key={feat.label}
                            className="flex items-center gap-1.5 px-2 py-1 rounded bg-white/10 border border-white/15"
                          >
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${feat.dotClass}`} />
                            <span className="font-label text-[11px] font-semibold text-white truncate">
                              {feat.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="h-[2px] w-full bg-white/15" aria-hidden="true">
                    <div
                      className={`h-full transition-[width] duration-150 ease-linear ${progressFillClass}`}
                      style={{ width: `${Math.round(stageProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Symmetrical 4×2 Dark-Glass Portal Launcher Grid */}
              <div
                id="card-elevated"
                className="w-full max-w-[468px] mt-1 bg-[#0B0F1E]/90 backdrop-blur-md border border-white/15 rounded-2xl p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="font-label text-label-sm text-white/85">
                    Find your portal
                  </span>
                  <span className="font-label text-label-sm text-[#FBBF24]">
                    7 modules · 1 OS
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PORTAL_LINKS.map((item) => (
                    <Link
                      key={item.title}
                      href={item.to}
                      className="group flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 min-h-[64px] rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 hover:border-white/25 transition-colors duration-state-change text-center min-w-0"
                    >
                      <span
                        className={`w-7 h-7 rounded-md ${item.bgClass} ${item.iconColorClass} flex items-center justify-center shrink-0`}
                      >
                        <PortalChipIcon icon={item.icon} />
                      </span>
                      <span className="font-label text-[12px] font-medium text-white/95 leading-tight truncate w-full">
                        {item.shortTitle}
                      </span>
                    </Link>
                  ))}

                  {/* 8th tile balances the 4×2 grid cleanly (neutral glass so crimson owns the primary CTA) */}
                  <Link
                    href="/products"
                    className="group flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 min-h-[64px] rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/20 hover:border-white/35 transition-colors duration-state-change text-center"
                  >
                    <span className="w-7 h-7 rounded-md bg-white/15 text-white flex items-center justify-center shrink-0">
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span className="font-label text-[12px] font-medium text-white leading-tight whitespace-nowrap">
                      All 7 →
                    </span>
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Subtle WCAG Pause / Play Control */}
          <button
            type="button"
            onClick={togglePlayback}
            aria-label={isPaused ? 'Play background video' : 'Pause background video'}
            className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#0B0F1E]/75 backdrop-blur-sm border border-white/20 text-white/80 hover:text-white hover:border-white/40 transition-colors duration-state-change absolute right-4 bottom-4 z-30"
          >
            {isPaused ? (
              <Play className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Pause className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
