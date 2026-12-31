'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Clock,
  GraduationCap,
  Loader2,
  Lock,
  MessageCircle,
  PauseCircle,
  Phone,
  RotateCcw,
  ShieldOff,
  Sparkles,
  Target,
  Wrench,
} from 'lucide-react';
import {
  getAcademyInitials,
  useTenantBranding,
  withAcademyParam,
} from '@/lib/useTenantBranding';
import {
  LEVEL_TEST_GOALS,
  LEVEL_TEST_QUESTIONS,
  LevelTestGoalOption,
  evaluateLevelTest,
} from '@/lib/levelTestData';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Step = 'intro' | 'quiz' | 'lead' | 'result';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export default function EnglishLevelTestPage() {
  const brand = useTenantBranding();
  const [step, setStep] = useState<Step>('intro');

  useEffect(() => {
    if (typeof document === 'undefined' || !brand.slug || brand.name === 'Learning Portal') return;
    document.title = `Free English Level Test (CEFR A1–C1) | ${brand.name}`;
  }, [brand.slug, brand.name]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [goalId, setGoalId] = useState<LevelTestGoalOption['id']>('spoken');

  // Lead Capture Form State
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [leadSavedId, setLeadSavedId] = useState<string | null>(null);

  const currentQuestion = LEVEL_TEST_QUESTIONS[questionIndex];
  const selectedOption = answers[currentQuestion.id];
  const answeredCount = Object.keys(answers).length;
  const progressPct = Math.round(((questionIndex + 1) / LEVEL_TEST_QUESTIONS.length) * 100);

  const result = useMemo(() => evaluateLevelTest(answers, goalId), [answers, goalId]);

  const selectedGoal =
    LEVEL_TEST_GOALS.find((g) => g.id === goalId) || LEVEL_TEST_GOALS[0];

  const handleSelectOption = (optionIdx: number) => {
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: optionIdx,
    }));
  };

  const handleNextQuestion = () => {
    if (selectedOption === undefined) return;
    if (questionIndex < LEVEL_TEST_QUESTIONS.length - 1) {
      setQuestionIndex((idx) => idx + 1);
    } else {
      setFormError('');
      setStep('lead');
    }
  };

  const handlePrevQuestion = () => {
    if (questionIndex > 0) {
      setQuestionIndex((idx) => idx - 1);
    } else {
      setStep('intro');
    }
  };

  const handleUnlockReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');

    const cleanName = fullName.trim();
    const digits = phone.replace(/\D/g, '');
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (digits.length < 10 || digits.length > 15) {
      setFormError('Please enter a valid 10-digit WhatsApp / mobile number.');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Please enter a valid email address or leave it blank.');
      return;
    }

    setSubmitting(true);
    try {
      const skillSummary = result.skillScores
        .map((s) => `${s.skill}: ${s.percentage}%`)
        .join(', ');

      const academySlug =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('academy')?.trim() || undefined
          : undefined;

      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          phone: digits,
          email: cleanEmail || undefined,
          course: result.recommendedCourse,
          source: 'English Level Test',
          ...(academySlug ? { academySlug } : {}),
          background: `CEFR Level Test: ${result.cefrTitle} (${result.rawScore}/${result.totalQuestions}) • Goal: ${selectedGoal.label}`,
          notes: `Recommended Batch: ${result.recommendedBatch} | Weighted Score: ${result.percentage}% | Skills — ${skillSummary}`,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data?.error || 'Could not save your report right now. Please try again.');
        setSubmitting(false);
        return;
      }

      if (data?.enquiry?.id) {
        setLeadSavedId(String(data.enquiry.id));
      }
      setSubmitting(false);
      setStep('result');
    } catch {
      setFormError('Network error while generating your report. Please check your connection and retry.');
      setSubmitting(false);
    }
  };

  const handleRetake = () => {
    setAnswers({});
    setQuestionIndex(0);
    setFormError('');
    setLeadSavedId(null);
    setStep('intro');
  };

  const whatsappDemoText = encodeURIComponent(
    `Hi ${brand.name}! I just completed the Free English Level Test.\n` +
      `Name: ${fullName.trim() || 'Student'}\n` +
      `Result: ${result.cefrTitle} (${result.rawScore}/${result.totalQuestions}, ${result.percentage}%)\n` +
      `Recommended Batch: ${result.recommendedBatch} (${result.recommendedCourse})\n` +
      `I would like to book a free demo class!`
  );
  const whatsappDemoHref = brand.whatsappUrl
    ? `${brand.whatsappUrl}?text=${whatsappDemoText}`
    : '';

  const homeHref = brand.slug && !brand.isDefault ? `/c/${brand.slug}` : '/';
  const portalsHref = withAcademyParam('/auth', brand.slug);

  if (brand.isSuspended || !brand.features.admissionsTest) {
    const isServiceOnly = !brand.isSuspended && !brand.features.admissionsTest;
    const reason = brand.suspensionReason || 'paused';
    const accentHex = brand.primaryHex || '#334155';
    const centerName = brand.name || 'This learning center';
    const statusMeta = isServiceOnly
      ? {
          badge: 'English Level Test Paused',
          heading: 'Service Temporarily Paused',
          description: `The English Level Test is temporarily unavailable for ${centerName}. Other enabled portal features remain accessible.`,
          Icon: Wrench,
        }
      : reason === 'portal_disabled'
        ? {
            badge: 'Access Disabled',
            heading: 'Portal Access Disabled',
            description: `Student, teacher, and parent portal access for ${centerName} is currently turned off. Please contact the center office directly for assistance.`,
            Icon: ShieldOff,
          }
        : reason === 'subscription_expired'
          ? {
              badge: 'Renewal Required',
              heading: 'Subscription Renewal Required',
              description: `Access to ${centerName} is temporarily on hold while the center's subscription renewal is completed. Please reach out to the center office for updates.`,
              Icon: CalendarClock,
            }
          : reason === 'archived'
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
                description: `${centerName} is temporarily paused right now. Please contact the center office directly for further details.`,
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
                  backgroundColor: brand.logoUrl ? '#FFFFFF' : accentHex,
                  border: brand.logoUrl ? '1px solid #E3E7E4' : undefined,
                }}
              >
                {brand.logoUrl ? (
                  <img
                    src={brand.logoUrl}
                    alt={brand.name}
                    className="w-full h-full object-contain p-0.5"
                  />
                ) : (
                  getAcademyInitials(brand.name)
                )}
              </div>
              <div className="text-left min-w-0">
                <p className="text-sm font-bold leading-tight truncate">{brand.name}</p>
                {brand.location && (
                  <p className="text-[11px] text-[#646D67] dark:text-[#9BA69F] truncate">
                    {brand.location}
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

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2.5 pt-1">
              {isServiceOnly && brand.slug && (
                <Link
                  href={homeHref}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white transition-opacity hover:opacity-90"
                  style={{ backgroundColor: accentHex }}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Portal</span>
                </Link>
              )}
              {brand.helplineTel && (
                <a
                  href={brand.helplineTel}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-opacity hover:opacity-90"
                  style={
                    isServiceOnly && brand.slug
                      ? { border: '1px solid #D5DBD7', color: 'inherit' }
                      : { backgroundColor: accentHex, color: '#FFFFFF' }
                  }
                >
                  <Phone className="w-4 h-4" />
                  <span>Call Office</span>
                </a>
              )}
              {brand.whatsappUrl && (
                <a
                  href={brand.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-[#D5DBD7] dark:border-[#2C3A31] bg-[#F8F7F4] dark:bg-white/5 text-xs sm:text-sm font-semibold text-[#131A15] dark:text-[#E7EEE9] hover:opacity-90 transition-opacity"
                >
                  <MessageCircle className="w-4 h-4" style={{ color: accentHex }} />
                  <span>WhatsApp Office</span>
                </a>
              )}
            </div>

            {brand.helpline && (
              <p className="text-xs text-[#646D67] dark:text-[#9BA69F]">
                Office Helpline:{' '}
                <a
                  href={brand.helplineTel}
                  className="font-semibold underline text-[#131A15] dark:text-[#E7EEE9]"
                >
                  {brand.helpline}
                </a>
              </p>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col font-sans antialiased"
      style={{
        backgroundColor: 'var(--fernly-canvas, #F7F6F3)',
        color: 'var(--fernly-text, #141816)',
      }}
    >
      {/* Top Bar */}
      <header
        className="sticky top-0 z-20 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--fernly-surface, #FFFFFF) 90%, transparent)',
          borderColor: 'var(--fernly-border, #E6E4DD)',
        }}
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href={homeHref} className="inline-flex items-center gap-2.5 min-w-0">
            {brand.logoUrl ? (
              <img
                src={brand.logoUrl}
                alt={brand.name}
                className="w-8 h-8 rounded-lg object-contain bg-white border border-[#E5E4DE] dark:border-[#242C27] p-0.5 shrink-0"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center font-extrabold text-xs text-white shrink-0"
                style={{ backgroundColor: brand.primaryHex || '#0F5132' }}
              >
                {getAcademyInitials(brand.name)}
              </div>
            )}
            <div className="min-w-0">
              <span className="text-sm sm:text-base font-bold tracking-tight block leading-tight truncate">
                {brand.name}
              </span>
              <span
                className="text-[10px] font-medium block truncate"
                style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
              >
                Free CEFR Placement Test
              </span>
            </div>
          </Link>

          <Link
            href={portalsHref}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold hover:opacity-85 transition-opacity shrink-0"
            style={{
              backgroundColor: 'var(--fernly-surface, #FFFFFF)',
              borderColor: 'var(--fernly-border, #E6E4DD)',
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Portals</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col justify-center">
        <AnimatePresence mode="wait">
          {/* STEP 1: INTRO */}
          {step === 'intro' && (
            <motion.section
              key="intro"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
              className="rounded-3xl border overflow-hidden shadow-sm"
              style={{
                backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                borderColor: 'var(--fernly-border, #E6E4DD)',
              }}
            >
              <div
                className="relative overflow-hidden text-white p-6 sm:p-10 space-y-4"
                style={{
                  background:
                    'linear-gradient(145deg, var(--accent, #0F5132) 0%, var(--accent-dark, #072819) 100%)',
                }}
              >
                <svg
                  className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.12]"
                  viewBox="0 0 600 240"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="520" cy="60" r="70" stroke="white" strokeWidth="1.2" />
                  <circle cx="520" cy="60" r="125" stroke="white" strokeWidth="1.1" />
                  <circle cx="70" cy="210" r="85" stroke="white" strokeWidth="1" />
                </svg>

                <span className="relative z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5" />
                  Free 3-Minute Assessment
                </span>

                <h1 className="relative z-10 text-3xl sm:text-4xl font-bold tracking-tight leading-[1.15]">
                  Check Your English Level
                  <br />
                  (CEFR A1–C1)
                </h1>

                <p className="relative z-10 text-sm sm:text-base text-white/85 max-w-xl leading-relaxed">
                  Answer 10 quick questions across grammar, vocabulary, spoken fluency, and workplace English to get your exact level and recommended batch.
                </p>
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { icon: Clock, label: 'Takes ~3 minutes', desc: '10 smart questions' },
                    { icon: Target, label: '4 core skills', desc: 'Grammar to IELTS' },
                    { icon: Award, label: 'Instant CEFR report', desc: 'Batch match & tips' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className="rounded-2xl border p-4 flex items-start gap-3"
                        style={{
                          backgroundColor: 'var(--fernly-canvas, #F7F6F3)',
                          borderColor: 'var(--fernly-border, #E6E4DD)',
                        }}
                      >
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                            color: 'var(--fernly-accent-text, #0F5132)',
                          }}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold">{item.label}</p>
                          <p
                            className="text-[11px] mt-0.5"
                            style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
                          >
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => setStep('quiz')}
                    className="w-full sm:w-auto px-8 rounded-full font-bold"
                  >
                    <span>Start Free Test</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                  <p
                    className="text-xs text-center sm:text-left"
                    style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
                  >
                    No login required &bull; Instant personalized feedback
                  </p>
                </div>
              </div>
            </motion.section>
          )}

          {/* STEP 2: QUIZ */}
          {step === 'quiz' && (
            <motion.section
              key={`quiz-${currentQuestion.id}`}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.22 }}
              className="rounded-3xl border p-6 sm:p-8 shadow-sm space-y-6"
              style={{
                backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                borderColor: 'var(--fernly-border, #E6E4DD)',
              }}
            >
              {/* Progress Bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span style={{ color: 'var(--fernly-text-muted, #5C635F)' }}>
                    Question {questionIndex + 1} of {LEVEL_TEST_QUESTIONS.length}
                  </span>
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                      color: 'var(--fernly-accent-text, #0F5132)',
                    }}
                  >
                    {currentQuestion.skill}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                    initial={false}
                    animate={{ width: `${progressPct}%` }}
                    transition={{ duration: 0.3 }}
                  />
                </div>
              </div>

              {/* Prompt */}
              <h2 className="text-lg sm:text-2xl font-bold tracking-tight leading-snug">
                {currentQuestion.prompt}
              </h2>

              {/* Options */}
              <div className="space-y-2.5">
                {currentQuestion.options.map((opt, idx) => {
                  const isSelected = selectedOption === idx;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleSelectOption(idx)}
                      className="w-full text-left p-4 rounded-2xl border transition-all flex items-center gap-3.5 cursor-pointer"
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                              borderColor: 'var(--accent, #0F5132)',
                              boxShadow: '0 0 0 1px var(--accent, #0F5132)',
                            }
                          : {
                              backgroundColor: 'var(--fernly-canvas, #F7F6F3)',
                              borderColor: 'var(--fernly-border, #E6E4DD)',
                            }
                      }
                    >
                      <span
                        className="w-8 h-8 rounded-xl text-xs font-bold flex items-center justify-center shrink-0 transition-colors"
                        style={
                          isSelected
                            ? { backgroundColor: 'var(--accent, #0F5132)', color: '#FFFFFF' }
                            : {
                                backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                                border: '1px solid var(--fernly-border, #E6E4DD)',
                              }
                        }
                      >
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="text-sm font-medium leading-snug">{opt}</span>
                    </button>
                  );
                })}
              </div>

              {/* Navigation */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--fernly-border, #E6E4DD)' }}>
                <button
                  type="button"
                  onClick={handlePrevQuestion}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                  style={{ borderColor: 'var(--fernly-border, #E6E4DD)' }}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>

                <Button
                  type="button"
                  onClick={handleNextQuestion}
                  disabled={selectedOption === undefined}
                  className="rounded-full px-6 font-bold"
                >
                  <span>
                    {questionIndex === LEVEL_TEST_QUESTIONS.length - 1
                      ? 'See My Level'
                      : 'Next Question'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </motion.section>
          )}

          {/* STEP 3: UNLOCK REPORT (LEAD CAPTURE -> AI CRM) */}
          {step === 'lead' && (
            <motion.section
              key="lead"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
              className="rounded-3xl border p-6 sm:p-8 shadow-sm space-y-6"
              style={{
                backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                borderColor: 'var(--fernly-border, #E6E4DD)',
              }}
            >
              <div className="text-center space-y-2 max-w-md mx-auto">
                <div
                  className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                    color: 'var(--fernly-accent-text, #0F5132)',
                  }}
                >
                  <Lock className="w-5 h-5" />
                </div>
                <h2 className="text-2xl font-bold tracking-tight">
                  Your CEFR Report Is Ready!
                </h2>
                <p
                  className="text-xs sm:text-sm leading-relaxed"
                  style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
                >
                  You completed {answeredCount}/{LEVEL_TEST_QUESTIONS.length} questions. Enter your details below to unlock your full score, skill breakdown, and personalized batch match.
                </p>
              </div>

              <form onSubmit={handleUnlockReport} noValidate className="space-y-4 max-w-lg mx-auto">
                {formError && (
                  <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="lt-name" className="block text-xs font-semibold mb-1">
                      Full Name *
                    </label>
                    <Input
                      id="lt-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Riya Sharma"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="lt-phone" className="block text-xs font-semibold mb-1">
                      WhatsApp / Mobile Number *
                    </label>
                    <Input
                      id="lt-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. 9876543210"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="lt-email" className="block text-xs font-semibold mb-1">
                    Email Address <span className="font-normal opacity-70">(optional)</span>
                  </label>
                  <Input
                    id="lt-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gmail.com"
                  />
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold">Primary Learning Goal</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {LEVEL_TEST_GOALS.map((g) => {
                      const active = goalId === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setGoalId(g.id)}
                          className="text-left p-3 rounded-xl border transition-all cursor-pointer"
                          style={
                            active
                              ? {
                                  backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                                  borderColor: 'var(--accent, #0F5132)',
                                }
                              : {
                                  backgroundColor: 'var(--fernly-canvas, #F7F6F3)',
                                  borderColor: 'var(--fernly-border, #E6E4DD)',
                                }
                          }
                        >
                          <p className="text-xs font-bold">{g.label}</p>
                          <p
                            className="text-[11px] mt-0.5"
                            style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
                          >
                            {g.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 flex flex-col gap-2.5">
                  <Button
                    type="submit"
                    size="lg"
                    disabled={submitting}
                    className="w-full rounded-full font-bold"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Unlocking Your Report...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Unlock My Full CEFR Report</span>
                      </>
                    )}
                  </Button>

                  <button
                    type="button"
                    onClick={() => setStep('quiz')}
                    className="text-xs font-semibold hover:underline py-1 cursor-pointer"
                    style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
                  >
                    &larr; Review my answers
                  </button>
                </div>
              </form>
            </motion.section>
          )}

          {/* STEP 4: FULL RESULT */}
          {step === 'result' && (
            <motion.section
              key="result"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3 }}
              className="space-y-5"
            >
              {/* Hero Result Card */}
              <div
                className="relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-sm space-y-4"
                style={{
                  background:
                    'linear-gradient(145deg, var(--accent, #0F5132) 0%, var(--accent-dark, #072819) 100%)',
                }}
              >
                <svg
                  className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.12]"
                  viewBox="0 0 600 220"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="520" cy="40" r="80" stroke="white" strokeWidth="1.2" />
                  <circle cx="520" cy="40" r="140" stroke="white" strokeWidth="1" />
                </svg>

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Report Saved{leadSavedId ? ` • Ref ${leadSavedId}` : ''}
                  </span>
                  <span className="text-xs font-semibold text-white/85 tabular-nums">
                    Score: {result.rawScore}/{result.totalQuestions} ({result.percentage}%)
                  </span>
                </div>

                <div className="relative z-10 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/75">
                    Your Estimated CEFR Level
                  </p>
                  <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                    {result.cefrTitle}
                  </h2>
                  <p className="text-sm text-white/85 leading-relaxed max-w-2xl">
                    {result.summary}
                  </p>
                </div>
              </div>

              {/* Breakdown & Recommendation Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Skill Breakdown */}
                <div
                  className="rounded-3xl border p-5 sm:p-6 space-y-4"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E6E4DD)',
                  }}
                >
                  <h3 className="text-base font-bold">Skill Breakdown</h3>
                  <div className="space-y-3.5">
                    {result.skillScores.map((s) => (
                      <div key={s.skill} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span>{s.skill}</span>
                          <span className="tabular-nums" style={{ color: 'var(--fernly-text-muted, #5C635F)' }}>
                            {s.correct}/{s.total} ({s.percentage}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.max(6, s.percentage)}%`,
                              backgroundColor: 'var(--accent, #0F5132)',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recommended Plan */}
                <div
                  className="rounded-3xl border p-5 sm:p-6 space-y-4 flex flex-col justify-between"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E6E4DD)',
                  }}
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="w-5 h-5" style={{ color: 'var(--accent, #0F5132)' }} />
                      <h3 className="text-base font-bold">Recommended for You</h3>
                    </div>

                    <div
                      className="rounded-2xl border p-3.5 space-y-1"
                      style={{
                        backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
                        borderColor: 'var(--fernly-accent-border, #A7F3D0)',
                      }}
                    >
                      <p className="text-sm font-bold" style={{ color: 'var(--fernly-accent-text, #0F5132)' }}>
                        {result.recommendedCourse}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--fernly-text-muted, #5C635F)' }}>
                        Suggested Batch: <strong className="text-[#141816] dark:text-white">{result.recommendedBatch}</strong>
                      </p>
                    </div>

                    <ul className="space-y-2 text-xs leading-relaxed">
                      {result.focusAreas.map((area) => (
                        <li key={area} className="flex items-start gap-2">
                          <CheckCircle2
                            className="w-3.5 h-3.5 shrink-0 mt-0.5"
                            style={{ color: 'var(--accent, #0F5132)' }}
                          />
                          <span>{area}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2.5 pt-2">
                    {whatsappDemoHref && (
                      <a
                        href={whatsappDemoHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Book Free Demo on WhatsApp</span>
                      </a>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href="/auth/student/signup"
                        className="inline-flex items-center justify-center px-3 py-2 rounded-full border text-xs font-semibold hover:opacity-85 transition-opacity"
                        style={{ borderColor: 'var(--fernly-border, #E6E4DD)' }}
                      >
                        Join Academy
                      </Link>
                      <button
                        type="button"
                        onClick={handleRetake}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full border text-xs font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                        style={{ borderColor: 'var(--fernly-border, #E6E4DD)' }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Retake Test</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
