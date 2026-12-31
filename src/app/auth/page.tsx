'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  getAcademyInitials,
  useTenantBranding,
  withAcademyParam,
} from '@/lib/useTenantBranding';
import {
  GraduationCap,
  BookOpen,
  ShieldCheck,
  Users,
  ArrowLeft,
  ArrowRight,
  Phone,
  MapPin,
  Lock,
  Gamepad2,
  FileText,
  TrendingUp,
  Briefcase,
  Star,
} from 'lucide-react';

const HIGHLIGHTS = [
  { icon: Gamepad2, label: '200+ Interactive Games' },
  { icon: FileText, label: '120+ Study Library PDFs' },
  { icon: TrendingUp, label: 'Real-Time Progress Tracking' },
];

export default function AuthPortalsPage() {
  const brand = useTenantBranding();
  const homeHref =
    brand.isDefault || !brand.slug ? '/' : `/c/${encodeURIComponent(brand.slug)}`;
  const highlights = HIGHLIGHTS.filter(
    (item) => brand.gamesLibraryEnabled || item.label !== '200+ Interactive Games'
  );

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 font-sans antialiased bg-[#F8F7F4] dark:bg-[#0A0E0B] text-[#131A15] dark:text-[#E7EEE9] selection:bg-[#0F5132] selection:text-white">
      {/* LEFT PANEL — DEEP BOTANICAL BRAND PANEL (5/12 cols) */}
      <aside
        className="lg:col-span-5 relative overflow-hidden text-white flex flex-col justify-between px-7 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-12"
        style={{
          background:
            'linear-gradient(155deg, var(--accent, #0F5132) 0%, var(--accent-dark, #072819) 100%)',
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
          <Link href={homeHref} className="inline-flex items-center gap-3 group">
            <div
              className="w-10 h-10 rounded-xl p-1 shadow-sm flex items-center justify-center overflow-hidden shrink-0 group-hover:scale-105 transition-transform font-extrabold text-xs"
              style={{
                backgroundColor: brand.logoUrl ? 'rgba(255,255,255,0.95)' : brand.primaryHex,
                color: '#FFFFFF',
                border: brand.logoUrl ? undefined : '1px solid rgba(255,255,255,0.35)',
              }}
            >
              {brand.logoUrl ? (
                <img
                  src={brand.logoUrl}
                  alt={brand.name}
                  className="w-full h-full object-contain"
                />
              ) : (
                getAcademyInitials(brand.name)
              )}
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white block leading-tight">
                {brand.name}
              </span>
              <span className="text-[11px] font-medium text-white/80 block">
                Online Learning ERP &amp; LMS
              </span>
            </div>
          </Link>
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
              {brand.name}
            </h1>
            <p className="text-sm sm:text-base text-white/80 font-normal max-w-md leading-relaxed">
              {brand.tagline}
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
        <div className="relative z-10 pt-4 border-t border-white/15 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-white/75">
          {brand.location &&
            (brand.googleBusinessUrl ? (
              <a
                href={brand.googleBusinessUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-white hover:underline transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                {brand.location}
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                {brand.location}
              </span>
            ))}
          {brand.location && brand.helpline && <span className="opacity-40">&bull;</span>}
          {brand.helpline && (
            <a
              href={brand.helplineTel}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors font-medium"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" />
              Helpline: {brand.helpline}
            </a>
          )}
          {brand.googleReviewUrl && (
            <>
              <span className="opacity-40">&bull;</span>
              <a
                href={brand.googleReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-white hover:underline transition-colors font-medium"
              >
                <Star className="w-3.5 h-3.5 shrink-0 fill-amber-300 text-amber-300" />
                Google Reviews
              </a>
            </>
          )}
        </div>
      </aside>

      {/* RIGHT PANEL — WARM IVORY PORTAL SELECTOR (7/12 cols) */}
      <main className="lg:col-span-7 flex flex-col justify-between px-5 py-7 sm:px-10 sm:py-10 lg:px-14 lg:py-12">
        {/* Top Bar with Free Level Test & Back Home Pills */}
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {brand.features.admissionsTest && (
            <Link
              href={withAcademyParam('/level-test', brand.slug)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white shadow-2xs transition-opacity hover:opacity-95"
              style={{ backgroundColor: 'var(--accent, #0F5132)' }}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Free English Level Test</span>
            </Link>
          )}
          <Link
            href={homeHref}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white dark:bg-[#172019] border border-[#E3E7E4] dark:border-[#243029] text-xs font-semibold text-[#131A15] dark:text-[#E7EEE9] hover:border-[#0F5132] dark:hover:border-emerald-500/40 shadow-2xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to {brand.isDefault || !brand.slug ? 'Home' : brand.name}</span>
          </Link>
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
              style={{ borderColor: 'color-mix(in srgb, var(--accent, #0F5132) 40%, transparent)' }}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--accent-soft, #ECFDF5)',
                        color: 'var(--accent, #0F5132)',
                      }}
                    >
                      <GraduationCap className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold">Student Login</h3>
                  </div>
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'var(--accent-soft, #ECFDF5)',
                      color: 'var(--accent, #0F5132)',
                    }}
                  >
                    Learners
                  </span>
                </div>
                <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
                  Access 200+ English games, study PDFs, quizzes, homework, and progress reports.
                </p>
              </div>

              <div className="space-y-2.5">
                <Link
                  href={withAcademyParam('/auth/student/login', brand.slug)}
                  style={{
                    background:
                      'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #082F1E) 100%)',
                  }}
                  className="w-full py-2.5 px-4 rounded-xl text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs hover:opacity-95 transition-opacity"
                >
                  <span>Student Login</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href={withAcademyParam('/auth/student/signup', brand.slug)}
                  className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-center block transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                  style={{ color: 'var(--accent, #0F5132)' }}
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
                  href={withAcademyParam('/auth/teacher/login', brand.slug)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#131A15] hover:bg-black dark:bg-white dark:text-[#131A15] dark:hover:bg-slate-200 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors"
                >
                  <span>Teacher Login</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href={withAcademyParam('/auth/teacher/signup', brand.slug)}
                  className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-center block text-[#131A15] dark:text-[#E7EEE9] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  Teacher Registration
                </Link>
              </div>
            </motion.div>

            {/* 3. PARENT LOGIN */}
            {brand.features.parentPortal && (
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
                        style={{
                          backgroundColor: 'var(--accent-soft, #ECFDF5)',
                          color: 'var(--accent, #0F5132)',
                        }}
                      >
                        <Users className="w-5 h-5" />
                      </div>
                      <h3 className="text-base font-bold">Parent Login</h3>
                    </div>
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--accent-soft, #ECFDF5)',
                        color: 'var(--accent, #0F5132)',
                      }}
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
                    href={withAcademyParam('/auth/parent/login', brand.slug)}
                    className="w-full py-2.5 px-4 rounded-xl border-[1.5px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors hover:opacity-85"
                    style={{
                      borderColor: 'var(--accent, #0F5132)',
                      color: 'var(--accent, #0F5132)',
                    }}
                  >
                    <span>Parent Login</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href={withAcademyParam('/auth/parent/signup', brand.slug)}
                    className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-center block transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ color: 'var(--accent, #0F5132)' }}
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
                  href={withAcademyParam('/auth/admin/login', brand.slug)}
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
            {brand.features.aiCrm && (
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
                        style={{
                          backgroundColor: 'var(--accent-soft, #ECFDF5)',
                          color: 'var(--accent, #0F5132)',
                        }}
                      >
                        <Briefcase className="w-5 h-5" />
                      </div>
                      <h3 className="text-base font-bold">Admissions &amp; CRM Portal</h3>
                    </div>
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--accent-soft, #ECFDF5)',
                        color: 'var(--accent, #0F5132)',
                      }}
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
                    href={withAcademyParam('/auth/crm/login', brand.slug)}
                    className="w-full sm:w-auto py-2.5 px-5 rounded-xl border-[1.5px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap hover:opacity-85"
                    style={{
                      borderColor: 'var(--accent, #0F5132)',
                      color: 'var(--accent, #0F5132)',
                    }}
                  >
                    <span>Counselor / CRM Login</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </motion.div>
            )}
          </div>
        </div>

        {/* Bottom Subtle Note */}
        <p className="text-[11px] text-[#646D67] dark:text-[#9BA69F] text-center lg:text-left">
          {brand.founderName ? `Directed by ${brand.founderName}` : brand.name}
          {brand.helpline && (
            <>
              {' '}&bull; Need help signing in? Call{' '}
              <a href={brand.helplineTel} className="font-semibold underline">
                {brand.helpline}
              </a>
            </>
          )}
        </p>
      </main>
    </div>
  );
}
