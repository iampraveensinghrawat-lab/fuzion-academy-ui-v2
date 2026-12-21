'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  Check,
  Copy,
  Download,
  Gamepad2,
  MessageCircle,
  Printer,
  Share2,
  Sparkles,
  Video,
} from 'lucide-react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';
import {
  ACADEMY_UPI_ID,
  ACADEMY_UPI_PAYEE,
  ACADEMY_UPI_QR_PATH,
} from '@/components/AcademyUpiPaymentCard';

type GameCategory = 'All' | 'Speaking' | 'Grammar' | 'Vocabulary' | 'Interview';

interface ShowcaseGame {
  title: string;
  category: Exclude<GameCategory, 'All'>;
  cefr: string;
  xp: string;
  description: string;
}

const GAME_CATEGORIES: GameCategory[] = ['All', 'Speaking', 'Grammar', 'Vocabulary', 'Interview'];

const SHOWCASE_GAMES: ShowcaseGame[] = [
  {
    title: 'Grammar Galaxy',
    category: 'Grammar',
    cefr: 'A2–B1',
    xp: '+45 XP',
    description: 'Correct tense missions as the Alien Ambassador across interactive stages.',
  },
  {
    title: 'Scenario Quest Studio',
    category: 'Speaking',
    cefr: 'B1–B2',
    xp: '+50 XP',
    description: 'Real-world English roleplay studio for cafes, offices, travel, and calls.',
  },
  {
    title: 'InterviewPro Studio',
    category: 'Interview',
    cefr: 'B2–C1',
    xp: '+60 XP',
    description: 'Structured HR and behavioral question rounds for job-ready confidence.',
  },
  {
    title: 'Interstellar Diplomat',
    category: 'Speaking',
    cefr: 'B2',
    xp: '+55 XP',
    description: 'Negotiate, persuade, and express nuanced opinions under timed turns.',
  },
  {
    title: 'Verb Voltage',
    category: 'Grammar',
    cefr: 'A1–A2',
    xp: '+35 XP',
    description: 'High-tempo verb form drills built to sharpen everyday sentence accuracy.',
  },
  {
    title: 'English Scrabble Duel',
    category: 'Vocabulary',
    cefr: 'A2–C1',
    xp: '+40 XP',
    description: 'Fast lexical challenges expanding active recall and spelling speed.',
  },
  {
    title: '60-Second Time Bomb',
    category: 'Speaking',
    cefr: 'B1',
    xp: '+40 XP',
    description: 'Beat the countdown with spontaneous speaking prompts and no hesitation.',
  },
  {
    title: 'Word Weaver Challenge',
    category: 'Vocabulary',
    cefr: 'A2–B2',
    xp: '+35 XP',
    description: 'Connect roots, collocations, and idioms through tactile word puzzles.',
  },
  {
    title: 'The Alibi Game',
    category: 'Interview',
    cefr: 'B1–B2',
    xp: '+50 XP',
    description: 'Question-and-answer fluency drill testing consistency and sharp listening.',
  },
];

interface CefrBand {
  code: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
  title: string;
  progress: number;
  summary: string;
  batch: string;
  material: string;
}

const CEFR_BANDS: CefrBand[] = [
  {
    code: 'A1',
    title: 'Beginner Foundation',
    progress: 24,
    summary: 'Core everyday sentences, introductions, daily habits, and clear pronunciation basics.',
    batch: 'Foundation Morning',
    material: 'Present Simple & Daily Habits PDF Pack',
  },
  {
    code: 'A2',
    title: 'Elementary Confidence',
    progress: 42,
    summary: 'Smooth past and future conversations, shopping, travel, and short storytelling.',
    batch: 'A2-Morning',
    material: 'Comparatives & Conversation Cards',
  },
  {
    code: 'B1',
    title: 'Intermediate Fluency',
    progress: 64,
    summary: 'Workplace discussions, opinions, conditional phrasing, and hesitation-free speaking.',
    batch: 'B1-Evening',
    material: 'Conditionals & Debate Warm-Ups',
  },
  {
    code: 'B2',
    title: 'Upper-Intermediate Mastery',
    progress: 82,
    summary: 'Persuasive presentations, nuanced interviews, structured arguments, and active idioms.',
    batch: 'B2-Advanced',
    material: '10 Ways to Start a Presentation',
  },
  {
    code: 'C1',
    title: 'Executive & IELTS Pro',
    progress: 96,
    summary: 'High-band IELTS precision, leadership communication, and natural idiomatic range.',
    batch: 'IELTS-Batch',
    material: 'Autumn Debate Cafe & Vocabulary Bank',
  },
];

export default function FeatureShowcaseSections() {
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>('All');
  const [selectedCefr, setSelectedCefr] = useState<CefrBand['code']>('B1');
  const [upiCopied, setUpiCopied] = useState(false);

  const visibleGames =
    selectedCategory === 'All'
      ? SHOWCASE_GAMES
      : SHOWCASE_GAMES.filter((g) => g.category === selectedCategory);

  const currentBand = CEFR_BANDS.find((b) => b.code === selectedCefr) ?? CEFR_BANDS[2];

  const handleCopyUpi = () => {
    navigator.clipboard
      ?.writeText(ACADEMY_UPI_ID)
      .then(() => {
        setUpiCopied(true);
        window.setTimeout(() => setUpiCopied(false), 1800);
      })
      .catch(() => {});
  };

  return (
    <>
      {/* DEEP FOREST GAMES HUB BAND */}
      <section
        id="games"
        className="scroll-mt-20 py-20 sm:py-24 px-4 sm:px-6 lg:px-8 bg-[#082F1E] text-white"
      >
        <div className="mx-auto max-w-7xl space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] leading-[1.08] text-balance text-white">
                160+ interactive ESL games that earn real XP
              </h2>
              <p className="text-base sm:text-lg leading-relaxed text-[#C7E6D5] max-w-[60ch]">
                No passive worksheets alone. Learners practice speaking, grammar, vocabulary, and job interviews inside full-screen browser games synced straight to the academy leaderboard.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Filter games by category"
              className="inline-flex flex-wrap items-center gap-1 rounded-full bg-white/10 p-1 self-start"
            >
              {GAME_CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(category)}
                    className={`relative px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      active ? 'text-[#082F1E]' : 'text-[#D7EFE1] hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="landing-games-pill"
                        transition={{ type: 'spring', stiffness: 430, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#ECFDF5]"
                      />
                    )}
                    <span className="relative z-10">{category}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <motion.div layout className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <AnimatePresence mode="popLayout">
              {visibleGames.map((game) => (
                <motion.article
                  key={game.title}
                  layout
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-2xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.11] transition-colors p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A7F3D0]">
                        <Gamepad2 className="w-3.5 h-3.5" />
                        {game.category}
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-white tabular-nums">
                        {game.xp}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold tracking-tight text-white">{game.title}</h3>
                    <p className="text-sm leading-relaxed text-[#C7E6D5]">{game.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
                    <span className="font-semibold text-[#D7EFE1]">CEFR {game.cefr}</span>
                    <Link
                      href="/auth/student/signup"
                      className="inline-flex items-center gap-1 font-bold text-[#6EE7B7] hover:text-white transition-colors"
                    >
                      Play in Hub
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </motion.article>
              ))}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      {/* INTERACTIVE CEFR LEVEL EXPLORER */}
      <section
        id="cefr"
        className="scroll-mt-20 py-20 sm:py-24 px-4 sm:px-6 lg:px-8"
        style={{ backgroundColor: 'var(--fernly-surface)' }}
      >
        <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-5 space-y-5">
            <h2
              className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] leading-[1.08] text-balance"
              style={{ color: 'var(--fernly-text)' }}
            >
              Know your exact English level in three minutes
            </h2>
            <p
              className="text-base leading-relaxed"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              Our public CEFR assessment checks grammar, vocabulary, spoken usage, and professional clarity — then maps you directly to the right Fuzion Academy batch and study pack.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/level-test"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold bg-[#0F5132] hover:bg-[#0A3622] text-white transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>Start Free Level Test</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div
              className="rounded-2xl border p-6 sm:p-8 space-y-6"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="CEFR levels">
                {CEFR_BANDS.map((band) => {
                  const active = band.code === selectedCefr;
                  return (
                    <button
                      key={band.code}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCefr(band.code)}
                      className={`relative px-4 py-2 rounded-full text-sm font-extrabold transition-colors cursor-pointer ${
                        active ? 'text-white' : ''
                      }`}
                      style={active ? undefined : { color: 'var(--fernly-text-muted)' }}
                    >
                      {active && (
                        <motion.span
                          layoutId="landing-cefr-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-[#0F5132]"
                        />
                      )}
                      <span className="relative z-10">{band.code}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span style={{ color: 'var(--fernly-text-muted)' }}>Fluency progression</span>
                  <span className="tabular-nums text-[#0F5132] dark:text-emerald-400">
                    {currentBand.code} &bull; {currentBand.progress}%
                  </span>
                </div>
                <div className="h-3 rounded-full bg-[#E6E4DD] dark:bg-[#242B28] overflow-hidden">
                  <motion.div
                    initial={false}
                    animate={{ width: `${currentBand.progress}%` }}
                    transition={{ type: 'spring', stiffness: 200, damping: 28 }}
                    className="h-full rounded-full bg-[#0F5132] dark:bg-emerald-400"
                  />
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={currentBand.code}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22 }}
                  className="space-y-4"
                >
                  <div>
                    <h3
                      className="text-xl sm:text-2xl font-bold tracking-tight"
                      style={{ color: 'var(--fernly-text)' }}
                    >
                      {currentBand.code} — {currentBand.title}
                    </h3>
                    <p
                      className="text-sm leading-relaxed mt-1.5"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      {currentBand.summary}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div
                      className="rounded-xl border p-3.5 flex items-start gap-3"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <CalendarDays className="w-4 h-4 text-[#0F5132] dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          Recommended Batch
                        </p>
                        <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
                          {currentBand.batch}
                        </p>
                      </div>
                    </div>

                    <div
                      className="rounded-xl border p-3.5 flex items-start gap-3"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <BookOpen className="w-4 h-4 text-[#0F5132] dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          Starter PDF Pack
                        </p>
                        <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
                          {currentBand.material}
                        </p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* ASYMMETRIC OPERATIONS SHOWCASE */}
      <section
        id="operations"
        className="scroll-mt-20 py-20 sm:py-24 px-4 sm:px-6 lg:px-8"
        style={{ backgroundColor: 'var(--fernly-canvas)' }}
      >
        <div className="mx-auto max-w-7xl space-y-10">
          <div className="max-w-2xl space-y-3">
            <h2
              className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] leading-[1.08] text-balance"
              style={{ color: 'var(--fernly-text)' }}
            >
              Every daily academy operation, streamlined
            </h2>
            <p
              className="text-base sm:text-lg leading-relaxed max-w-[60ch]"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              Built specifically for hybrid English academies in India — from WhatsApp parent alerts and live classes to PhonePe UPI QR payments and printable PDF receipts.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Live Classes & Calendar */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-7 rounded-2xl border p-6 sm:p-8 flex flex-col justify-between gap-6"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#0F5132] dark:text-emerald-300 flex items-center justify-center">
                  <Video className="w-5 h-5" />
                </div>
                <h3
                  className="text-xl sm:text-2xl font-bold tracking-tight"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  Interactive Online Classes Calendar
                </h3>
                <p
                  className="text-sm leading-relaxed max-w-[56ch]"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  Month, Week, and Day views keep every Google Meet and Zoom session organized. Teachers share links with selected students or batches while keeping host links private.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className="rounded-xl border p-4 space-y-1.5"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Google Meet
                    </span>
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--fernly-text-muted)' }}>
                      6:00 PM IST
                    </span>
                  </div>
                  <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
                    B1 Spoken Fluency Lab
                  </p>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    Assigned to B1-Evening &bull; Join Class ready
                  </p>
                </div>

                <div
                  className="rounded-xl border p-4 space-y-1.5"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300">
                      Zoom
                    </span>
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--fernly-text-muted)' }}>
                      7:30 PM IST
                    </span>
                  </div>
                  <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
                    IELTS Speaking Mock
                  </p>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    Assigned to IELTS-Batch &bull; Host link protected
                  </p>
                </div>
              </div>
            </motion.div>

            {/* 1-Tap WhatsApp Alerts */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-5 rounded-2xl border p-6 sm:p-8 flex flex-col justify-between gap-6"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#0F5132] dark:text-emerald-300 flex items-center justify-center">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <h3
                  className="text-xl sm:text-2xl font-bold tracking-tight"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  1-Tap WhatsApp Reports
                </h3>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  Teachers and admins launch pre-filled parent messages for absent alerts, weekly progress summaries, and fee reminders in a single tap.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {['Absent Alert', 'Weekly Report', 'Fee Reminder'].map((chip) => (
                  <span
                    key={chip}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    <Check className="w-3.5 h-3.5 text-[#0F5132] dark:text-emerald-400" />
                    {chip}
                  </span>
                ))}
              </div>
            </motion.div>

            {/* Official Fee Receipts + Live PhonePe UPI QR */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-7 rounded-2xl border p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-6"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="shrink-0 self-start rounded-2xl border border-[#E6E4DD] bg-white p-2 shadow-[0_14px_30px_-20px_rgba(8,47,30,0.45)]">
                <Image
                  src={ACADEMY_UPI_QR_PATH}
                  alt="Fuzion Academy PhonePe UPI QR Code"
                  width={128}
                  height={148}
                  unoptimized
                  className="w-28 h-32 sm:w-32 sm:h-36 object-contain rounded-xl"
                />
              </div>

              <div className="space-y-3 min-w-0">
                <h3
                  className="text-xl sm:text-2xl font-bold tracking-tight"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  PDF Fee Receipts &amp; PhonePe UPI QR
                </h3>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  Parents and students download clean A4 PDF receipts, zoom or download the academy QR, copy the UPI ID, or launch their UPI app directly with the student code included.
                </p>

                <div className="text-xs space-y-0.5">
                  <p style={{ color: 'var(--fernly-text-muted)' }}>
                    Payee:{' '}
                    <span className="font-bold" style={{ color: 'var(--fernly-text)' }}>
                      {ACADEMY_UPI_PAYEE}
                    </span>
                  </p>
                  <p style={{ color: 'var(--fernly-text-muted)' }}>
                    UPI ID:{' '}
                    <span className="font-mono font-bold text-[#0F5132] dark:text-emerald-400 break-all">
                      {ACADEMY_UPI_ID}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border cursor-pointer hover:border-[#0F5132]/40 transition-colors"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    {upiCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#0F5132] dark:text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy UPI ID</span>
                      </>
                    )}
                  </button>
                  <a
                    href={ACADEMY_UPI_QR_PATH}
                    download="Fuzion-Academy-UPI-QR.jpg"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-[#0F5132] hover:bg-[#0A3622] text-white transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download QR</span>
                  </a>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-semibold"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    A4 PDF ready
                  </span>
                </div>
              </div>
            </motion.div>

            {/* Shareable Achievement Cards & Certificates */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-5 rounded-2xl border p-6 sm:p-8 flex flex-col justify-between gap-6"
              style={{
                backgroundColor: 'var(--fernly-surface)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#0F5132] dark:text-emerald-300 flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <h3
                  className="text-xl sm:text-2xl font-bold tracking-tight"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  Certificates &amp; Story Cards
                </h3>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  Turn earned streaks, XP milestones, and course completion certificates into branded social story cards or printable PDF diplomas with one tap.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border p-4"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate" style={{ color: 'var(--fernly-text)' }}>
                    Spoken English &amp; Fluency
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Signed by {ACADEMY_CONFIG.founder}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-[#0F5132] text-white shrink-0">
                  <Share2 className="w-3 h-3" />
                  Share
                </span>
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    </>
  );
}
