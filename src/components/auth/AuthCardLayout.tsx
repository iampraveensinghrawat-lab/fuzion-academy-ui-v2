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
  ArrowLeft,
  Phone,
  MapPin,
  Gamepad2,
  FileText,
  TrendingUp,
  Users,
  CalendarCheck,
  Award,
  ShieldCheck,
  Lock,
  BookOpen,
} from 'lucide-react';

interface AuthCardLayoutProps {
  role: 'student' | 'teacher' | 'admin' | 'parent';
  portalTitle: string;
  portalSubtitle: string;
  heroHeadline: string;
  heroDescription: string;
  badgeText: string;
  minimalCard?: boolean;
  children: React.ReactNode;
}

const ROLE_HIGHLIGHTS = {
  student: [
    { icon: Gamepad2, label: '200+ Interactive Learning Games' },
    { icon: FileText, label: '120+ Study Library PDFs' },
    { icon: TrendingUp, label: 'Live XP, Streaks & Attendance' },
  ],
  teacher: [
    { icon: Users, label: 'Batch & Student Records Control' },
    { icon: BookOpen, label: 'Quizzes, Homework & PDF Uploads' },
    { icon: CalendarCheck, label: 'Live Attendance & Fee Tracking' },
  ],
  parent: [
    { icon: CalendarCheck, label: 'Real-Time Attendance Oversight' },
    { icon: Award, label: 'Verified Certificates & Marks' },
    { icon: TrendingUp, label: 'Time Spent, Games & Quiz Scores' },
  ],
  admin: [
    { icon: ShieldCheck, label: 'Full Control Room & Approvals' },
    { icon: Users, label: 'Supabase Accounts & Role Security' },
    { icon: Lock, label: 'Audit Logs, Fees & AI CRM Access' },
  ],
};

export default function AuthCardLayout({
  role,
  portalTitle,
  portalSubtitle,
  heroHeadline,
  heroDescription,
  badgeText,
  minimalCard = false,
  children,
}: AuthCardLayoutProps) {
  const highlights = ROLE_HIGHLIGHTS[role];
  const brand = useTenantBranding();

  React.useEffect(() => {
    if (typeof document !== 'undefined' && !brand.isDefault && brand.slug) {
      document.title = `${portalTitle} | ${brand.name}`;
    }
  }, [brand.isDefault, brand.slug, brand.name, portalTitle]);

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
          <Link href={withAcademyParam('/auth', brand.slug)} className="inline-flex items-center gap-3 group">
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
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[10px] font-bold uppercase tracking-wider text-white">
              {badgeText}
            </span>
            <h2 className="text-2xl sm:text-3xl xl:text-[36px] font-bold tracking-tight leading-[1.15] text-white">
              {heroHeadline}
            </h2>
            <p className="text-xs sm:text-sm text-white/80 font-normal max-w-md leading-relaxed">
              {heroDescription}
            </p>
          </div>

          <div className="space-y-2.5 max-w-sm">
            {highlights.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={idx}
                  className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-xs text-xs sm:text-sm font-medium text-white/95"
                >
                  <Icon className="w-4 h-4 shrink-0 text-white" />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Bottom Campus & Helpline Info */}
        <div className="relative z-10 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs text-white/80">
          {brand.location ? (
            brand.googleBusinessUrl ? (
              <a
                href={brand.googleBusinessUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-white hover:underline transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>{brand.location}</span>
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>{brand.location}</span>
              </span>
            )
          ) : (
            <span />
          )}
          {brand.helpline && (
            <a
              href={brand.helplineTel}
              className="inline-flex items-center gap-1.5 font-semibold text-white hover:underline"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" />
              <span>
                {brand.helpline}
                {brand.founderName ? ` • ${brand.founderName}` : ''}
              </span>
            </a>
          )}
        </div>
      </aside>

      {/* RIGHT PANEL — FORM WORKSPACE (7/12 cols) */}
      <main className="lg:col-span-7 flex flex-col justify-between px-5 py-6 sm:px-10 sm:py-8 lg:px-14 lg:py-10">
        {/* Top Utility Row */}
        <div className="flex items-center justify-end gap-3">
          <Link
            href={withAcademyParam('/auth', brand.slug)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#172019] border border-[#E3E7E4] dark:border-[#243029] text-xs font-semibold hover:opacity-85 transition-opacity shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Switch User Portal</span>
          </Link>
        </div>

        {/* Centered Form Card */}
        {minimalCard ? (
          <div className="my-auto py-6 sm:py-8 w-full">
            {children}
          </div>
        ) : (
          <div className="my-auto py-6 sm:py-8">
            <div className="max-w-md w-full mx-auto rounded-3xl bg-white dark:bg-[#172019] border border-[#E3E7E4] dark:border-[#243029] p-6 sm:p-8 shadow-sm">
              <div className="mb-6">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#131A15] dark:text-[#E7EEE9]">
                  {portalTitle}
                </h1>
                <p className="text-xs sm:text-sm text-[#646D67] dark:text-[#9BA69F] mt-1">
                  {portalSubtitle}
                </p>
              </div>

              {children}
            </div>
          </div>
        )}

        {/* Subtle Footer Note */}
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
