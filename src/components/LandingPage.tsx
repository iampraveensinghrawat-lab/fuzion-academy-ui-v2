'use client';

import React, { useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { MotionConfig, motion, useScroll, useSpring, useTransform } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Gamepad2,
  MapPin,
  MessageCircle,
  Phone,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Video,
} from 'lucide-react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';
import { ACADEMY_UPI_ID, ACADEMY_UPI_QR_PATH } from '@/components/AcademyUpiPaymentCard';
import LandingNavbar from '@/components/landing/LandingNavbar';
import PortalShowcase from '@/components/landing/PortalShowcase';
import FeatureShowcaseSections from '@/components/landing/FeatureShowcaseSections';

const PublicEnquiryWidget = dynamic(() => import('@/components/PublicEnquiryWidget'), {
  ssr: false,
});
const PwaInstallPrompt = dynamic(() => import('@/components/PwaInstallPrompt'), {
  ssr: false,
});

const MARQUEE_ROW_ONE = [
  '160+ Interactive ESL Games',
  'Free CEFR A1–C1 Level Test',
  'Google Sign-In for Learners',
  'Drag & Resize Dashboard Widgets',
  'Live Online Classes Calendar',
  '1-Tap WhatsApp Parent Alerts',
  'Downloadable A4 PDF Receipts',
  'PhonePe UPI QR Payments',
] as const;

const MARQUEE_ROW_TWO = [
  'Shareable Achievement Story Cards',
  'Installable PWA Mobile App',
  'Faculty HTML Game Uploader',
  'AI-Assisted Admissions CRM',
  'Multi-Child Parent Oversight',
  '100+ Curated PDF Study Packs',
  'Verified Completion Certificates',
  'Light & Dark Circular Theme Ripple',
] as const;

export default function LandingPage() {
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const heroStageRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroStageRef,
    offset: ['start start', 'end start'],
  });
  const mainCardY = useTransform(heroScroll, [0, 1], [0, -28]);
  const topChipY = useTransform(heroScroll, [0, 1], [0, -52]);
  const bottomChipY = useTransform(heroScroll, [0, 1], [0, 34]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="min-h-screen w-full overflow-x-clip"
        style={{ backgroundColor: 'var(--fernly-canvas)', color: 'var(--fernly-text)' }}
      >
        {/* Top scroll-linked progress hairline */}
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
          className="fixed top-0 left-0 right-0 h-[3px] z-50 bg-[#0F5132] dark:bg-emerald-400 pointer-events-none"
        />

        <LandingNavbar onOpenEnquiry={() => setEnquiryOpen(true)} />

        <main>
          {/* HERO SECTION */}
          <section
            ref={heroStageRef}
            className="relative pt-10 sm:pt-14 lg:pt-16 pb-16 sm:pb-24 px-4 sm:px-6 lg:px-8"
          >
            <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
              <div className="lg:col-span-6 space-y-6">
                <motion.h1
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
                  className="text-4xl sm:text-5xl lg:text-[3.75rem] font-extrabold tracking-[-0.035em] leading-[1.04] text-balance"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  Speak English with real confidence, backed by one smart academy hub.
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className="text-base sm:text-lg leading-relaxed max-w-[56ch]"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  {ACADEMY_CONFIG.name} unites live classroom coaching in Pratap Vihar with 160+ interactive ESL games, curated CEFR PDF packs, parent oversight, WhatsApp updates, and instant PDF fee receipts.
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-wrap items-center gap-3 pt-1"
                >
                  <Link
                    href="/level-test"
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-sm font-bold bg-[#0F5132] hover:bg-[#0A3622] text-white transition-colors shadow-[0_14px_28px_-14px_rgba(15,81,50,0.65)]"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Take Free Level Test</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => setEnquiryOpen(true)}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-sm font-bold border transition-colors hover:border-[#0F5132]/45 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    <span>Book Free Demo</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.55, delay: 0.24 }}
                  className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs sm:text-sm font-medium"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#0F5132] dark:text-emerald-400" />
                    {ACADEMY_CONFIG.location}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#0F5132] dark:text-emerald-400" />
                    Led by {ACADEMY_CONFIG.founder}
                  </span>
                </motion.div>
              </div>

              {/* Scroll-parallax interactive product stage */}
              <div className="lg:col-span-6 relative pt-4 pb-8 sm:px-4">
                <motion.div
                  style={{ y: mainCardY, backgroundColor: 'var(--fernly-surface)', borderColor: 'var(--fernly-border)' }}
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.62, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-2xl border p-5 sm:p-6 shadow-[0_32px_70px_-36px_rgba(8,47,30,0.48)] space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-xl bg-white border border-[#E6E4DD] flex items-center justify-center shrink-0">
                        <Image
                          src="/logo/Icon.svg"
                          alt={`${ACADEMY_CONFIG.name} icon`}
                          width={26}
                          height={26}
                          unoptimized
                          className="w-6 h-6 object-contain"
                        />
                      </span>
                      <div>
                        <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
                          Fuzion Learning Hub
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          Live snapshot &bull; Sample learner view
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#0F5132] dark:bg-emerald-950 dark:text-emerald-300 tabular-nums">
                      CEFR B1
                    </span>
                  </div>

                  {/* Animated CEFR fluency bar */}
                  <div
                    className="rounded-xl border p-4 space-y-2.5"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold" style={{ color: 'var(--fernly-text)' }}>
                        Fluency &amp; Speaking Readiness
                      </span>
                      <span className="font-bold tabular-nums text-[#0F5132] dark:text-emerald-400">
                        68%
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#E6E4DD] dark:bg-[#242B28] overflow-hidden">
                      <motion.div
                        initial={{ width: '12%' }}
                        animate={{ width: '68%' }}
                        transition={{ duration: 1.1, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full rounded-full bg-[#0F5132] dark:bg-emerald-400"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                      <div>
                        <p style={{ color: 'var(--fernly-text-muted)' }}>Games</p>
                        <p className="font-bold tabular-nums" style={{ color: 'var(--fernly-text)' }}>
                          160+ HTML
                        </p>
                      </div>
                      <div>
                        <p style={{ color: 'var(--fernly-text-muted)' }}>PDF Packs</p>
                        <p className="font-bold tabular-nums" style={{ color: 'var(--fernly-text)' }}>
                          100+ Files
                        </p>
                      </div>
                      <div>
                        <p style={{ color: 'var(--fernly-text-muted)' }}>Portals</p>
                        <p className="font-bold tabular-nums" style={{ color: 'var(--fernly-text)' }}>
                          4 Roles
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div
                      className="rounded-xl border p-3.5 space-y-1"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F5132] dark:text-emerald-400">
                        <Video className="w-3.5 h-3.5" />
                        Next Live Class
                      </div>
                      <p className="text-xs font-bold" style={{ color: 'var(--fernly-text)' }}>
                        Spoken English Lab
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                        Google Meet &bull; 6:00 PM
                      </p>
                    </div>

                    <div
                      className="rounded-xl border p-3.5 space-y-1"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F5132] dark:text-emerald-400">
                        <Receipt className="w-3.5 h-3.5" />
                        Quick Fee Receipt
                      </div>
                      <p className="text-xs font-bold" style={{ color: 'var(--fernly-text)' }}>
                        PhonePe UPI QR
                      </p>
                      <p className="text-[11px] truncate font-mono" style={{ color: 'var(--fernly-text-muted)' }}>
                        {ACADEMY_UPI_ID}
                      </p>
                    </div>
                  </div>
                </motion.div>

                {/* Parallax floating chip top-right */}
                <motion.div
                  style={{ y: topChipY }}
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.55, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="hidden sm:flex items-center gap-2.5 absolute -top-2 right-0 rounded-full border bg-[#082F1E] border-[#0F5132] text-white px-4 py-2 shadow-[0_14px_28px_-14px_rgba(8,47,30,0.7)]"
                >
                  <Gamepad2 className="w-4 h-4 text-[#6EE7B7]" />
                  <span className="text-xs font-bold">+45 XP earned &bull; Grammar Galaxy</span>
                </motion.div>

                {/* Parallax floating chip bottom-left */}
                <motion.div
                  style={{ y: bottomChipY, backgroundColor: 'var(--fernly-surface)', borderColor: 'var(--fernly-border)' }}
                  initial={{ opacity: 0, x: -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.55, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
                  className="hidden sm:flex items-center gap-2.5 absolute bottom-1 -left-2 rounded-full border px-4 py-2 shadow-[0_16px_30px_-18px_rgba(8,47,30,0.45)]"
                >
                  <MessageCircle className="w-4 h-4 text-[#0F5132] dark:text-emerald-400" />
                  <span className="text-xs font-bold" style={{ color: 'var(--fernly-text)' }}>
                    Weekly WhatsApp report ready
                  </span>
                </motion.div>
              </div>
            </div>
          </section>

          {/* DUAL-ROW KINETIC FEATURE MARQUEE */}
          <section
            aria-label="Platform capabilities ticker"
            className="landing-marquee-wrapper py-6 border-y overflow-hidden space-y-3"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div className="landing-marquee-track landing-marquee-left gap-3 pr-3">
              {[...MARQUEE_ROW_ONE, ...MARQUEE_ROW_ONE].map((item, idx) => (
                <span
                  key={`r1-${idx}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0F5132] dark:text-emerald-400 shrink-0" />
                  {item}
                </span>
              ))}
            </div>

            <div className="landing-marquee-track landing-marquee-right gap-3 pr-3">
              {[...MARQUEE_ROW_TWO, ...MARQUEE_ROW_TWO].map((item, idx) => (
                <span
                  key={`r2-${idx}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 bg-[#ECFDF5] text-[#0F5132] dark:bg-emerald-950/60 dark:text-emerald-200"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  {item}
                </span>
              ))}
            </div>
          </section>

          {/* 4-PORTAL INTERACTIVE SWITCHER */}
          <PortalShowcase />

          {/* GAMES HUB, CEFR EXPLORER & OPERATIONS SHOWCASE */}
          <FeatureShowcaseSections />

          {/* HYBRID CAMPUS & INSTALLABLE PWA SECTION */}
          <section
            id="campus"
            className="scroll-mt-20 py-20 sm:py-24 px-4 sm:px-6 lg:px-8 border-t"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-7 space-y-6">
                <div className="space-y-3">
                  <h2
                    className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] leading-[1.08] text-balance"
                    style={{ color: 'var(--fernly-text)' }}
                  >
                    Visit our Pratap Vihar campus or install the app on any phone
                  </h2>
                  <p
                    className="text-base sm:text-lg leading-relaxed max-w-[58ch]"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    Learn face-to-face at {ACADEMY_CONFIG.location}, join live online sessions from anywhere, or add {ACADEMY_CONFIG.name} to your home screen as an installable Progressive Web App.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <a
                    href={ACADEMY_CONFIG.helplineTel}
                    className="rounded-xl border p-4 flex items-center gap-3 transition-colors hover:border-[#0F5132]/45"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <span className="w-9 h-9 rounded-lg bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#0F5132] dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                        Academy Helpline
                      </p>
                      <p className="text-sm font-bold tabular-nums" style={{ color: 'var(--fernly-text)' }}>
                        {ACADEMY_CONFIG.helpline}
                      </p>
                    </div>
                  </a>

                  <a
                    href={ACADEMY_CONFIG.helplineWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl border p-4 flex items-center gap-3 transition-colors hover:border-[#0F5132]/45"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <span className="w-9 h-9 rounded-lg bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#0F5132] dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <MessageCircle className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                        WhatsApp Admissions
                      </p>
                      <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
                        Chat with {ACADEMY_CONFIG.name}
                      </p>
                    </div>
                  </a>

                  <a
                    href={ACADEMY_CONFIG.googleBusinessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl border p-4 flex items-center justify-between gap-3 transition-colors hover:border-[#0F5132]/45"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#0F5132] dark:text-emerald-300 flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          Google Maps Profile
                        </p>
                        <p className="text-sm font-bold truncate" style={{ color: 'var(--fernly-text)' }}>
                          Sector-11, Pratap Vihar
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 shrink-0" style={{ color: 'var(--fernly-text-muted)' }} />
                  </a>

                  <a
                    href={ACADEMY_CONFIG.googleReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl border p-4 flex items-center justify-between gap-3 transition-colors hover:border-[#0F5132]/45"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Star className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          Google Reviews
                        </p>
                        <p className="text-sm font-bold truncate" style={{ color: 'var(--fernly-text)' }}>
                          Read &amp; Leave a Review
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 shrink-0" style={{ color: 'var(--fernly-text-muted)' }} />
                  </a>
                </div>
              </div>

              {/* Animated PWA mobile preview */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="lg:col-span-5 flex justify-center"
              >
                <div className="w-full max-w-[300px] rounded-[28px] border-2 border-[#082F1E] dark:border-emerald-900 bg-[#082F1E] p-3 shadow-[0_32px_64px_-32px_rgba(8,47,30,0.65)]">
                  <div className="rounded-[20px] bg-[#F7F6F3] dark:bg-[#131715] p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-lg bg-white border border-[#E6E4DD] flex items-center justify-center">
                          <Image
                            src="/logo/Icon.svg"
                            alt="Fuzion app icon"
                            width={20}
                            height={20}
                            unoptimized
                            className="w-5 h-5"
                          />
                        </span>
                        <span className="text-xs font-extrabold text-[#141816] dark:text-white">
                          Fuzion App
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] dark:bg-emerald-950 dark:text-emerald-300">
                        <Smartphone className="w-3 h-3" />
                        PWA
                      </span>
                    </div>

                    <div className="space-y-2">
                      {[
                        { icon: Gamepad2, label: 'Games Hub & XP' },
                        { icon: CalendarDays, label: 'Live Online Classes' },
                        { icon: BookOpen, label: 'CEFR PDF Library' },
                        { icon: Award, label: 'Certificates & Receipts' },
                      ].map((row) => {
                        const Icon = row.icon;
                        return (
                          <div
                            key={row.label}
                            className="rounded-xl bg-white dark:bg-[#0B0E0D] border border-[#E6E4DD] dark:border-[#242B28] px-3 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-[#141816] dark:text-[#F1F5F3]"
                          >
                            <Icon className="w-4 h-4 text-[#0F5132] dark:text-emerald-400 shrink-0" />
                            <span>{row.label}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="rounded-xl bg-white dark:bg-[#0B0E0D] border border-[#E6E4DD] dark:border-[#242B28] p-2.5 flex items-center gap-2.5">
                      <Image
                        src={ACADEMY_UPI_QR_PATH}
                        alt="PhonePe QR inside Fuzion App"
                        width={42}
                        height={48}
                        unoptimized
                        className="w-10 h-11 object-contain rounded-md bg-white border border-[#E6E4DD] p-0.5 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#141816] dark:text-white truncate">
                          Instant UPI &amp; Receipt
                        </p>
                        <p className="text-[10px] text-[#5C635F] dark:text-[#9CA6A0]">
                          Install to Home Screen
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </section>

          {/* FINAL CONVERSION BANNER */}
          <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 bg-[#0F5132] text-white">
            <div className="mx-auto max-w-5xl text-center space-y-6">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] leading-[1.08] text-balance text-white">
                Start speaking with clarity this week
              </h2>
              <p className="text-base sm:text-lg text-[#D1FAE5] max-w-[54ch] mx-auto">
                Take the free 3-minute CEFR level assessment or book a live demo session at {ACADEMY_CONFIG.location}.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link
                  href="/level-test"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-sm font-bold bg-white text-[#0F5132] hover:bg-[#ECFDF5] transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Start Free Level Test</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setEnquiryOpen(true)}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-sm font-bold border border-white/35 text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <span>Book Free Demo</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>
        </main>

        {/* FOOTER */}
        <footer
          className="border-t py-14 px-4 sm:px-6 lg:px-8"
          style={{
            backgroundColor: 'var(--fernly-canvas)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="mx-auto max-w-7xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-white border border-[#E6E4DD] flex items-center justify-center">
                  <Image
                    src="/logo/Icon.svg"
                    alt={`${ACADEMY_CONFIG.name} emblem`}
                    width={22}
                    height={22}
                    unoptimized
                    className="w-5 h-5"
                  />
                </span>
                <span className="font-extrabold" style={{ color: 'var(--fernly-text)' }}>
                  {ACADEMY_CONFIG.name}
                </span>
              </div>
              <p className="text-xs leading-relaxed max-w-[30ch]" style={{ color: 'var(--fernly-text-muted)' }}>
                {ACADEMY_CONFIG.tagline}
              </p>
              <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                {ACADEMY_CONFIG.location}
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fernly-text)' }}>
                Learners
              </h3>
              <ul className="space-y-2 text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                <li><Link href="/level-test" className="hover:underline">Free CEFR Level Test</Link></li>
                <li><Link href="/auth/student/login" className="hover:underline">Student Login</Link></li>
                <li><Link href="/auth/student/signup" className="hover:underline">Student Sign Up</Link></li>
                <li><Link href="/auth/parent/login" className="hover:underline">Parent Portal</Link></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fernly-text)' }}>
                Faculty &amp; Desk
              </h3>
              <ul className="space-y-2 text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                <li><Link href="/auth/teacher/login" className="hover:underline">Teacher Login</Link></li>
                <li><Link href="/auth/admin/login" className="hover:underline">Admin Dashboard</Link></li>
                <li><Link href="/auth/crm/login" className="hover:underline">AI Admissions CRM</Link></li>
                <li><Link href="/auth" className="hover:underline">All Sign-In Options</Link></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fernly-text)' }}>
                Connect
              </h3>
              <ul className="space-y-2 text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                <li><a href={ACADEMY_CONFIG.helplineTel} className="hover:underline">Call {ACADEMY_CONFIG.helpline}</a></li>
                <li><a href={ACADEMY_CONFIG.helplineWhatsappUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">WhatsApp Support</a></li>
                <li><a href={ACADEMY_CONFIG.googleBusinessUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">Google Business Profile</a></li>
                <li><a href={ACADEMY_CONFIG.googleReviewUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">Leave a Google Review</a></li>
              </ul>
            </div>
          </div>

          <div
            className="mx-auto max-w-7xl mt-10 pt-6 border-t flex flex-col sm:flex-row items-center justify-between gap-2 text-xs"
            style={{ borderColor: 'var(--fernly-border)', color: 'var(--fernly-text-muted)' }}
          >
            <p>&copy; {new Date().getFullYear()} {ACADEMY_CONFIG.name}. Founded by {ACADEMY_CONFIG.founder}.</p>
            <p>All features &amp; portals operate live on {ACADEMY_CONFIG.name}.</p>
          </div>
        </footer>

        <PublicEnquiryWidget open={enquiryOpen} onOpenChange={setEnquiryOpen} />
        <PwaInstallPrompt />
      </div>
    </MotionConfig>
  );
}
