'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  Gamepad2,
  GraduationCap,
  LayoutGrid,
  MessageCircle,
  Receipt,
  ShieldCheck,
  Sparkles,
  Trophy,
  Upload,
  Users,
  Video,
} from 'lucide-react';
import { ACADEMY_UPI_ID, ACADEMY_UPI_PAYEE } from '@/components/AcademyUpiPaymentCard';

type PortalId = 'student' | 'teacher' | 'parent' | 'admin';

interface PortalDefinition {
  id: PortalId;
  label: string;
  title: string;
  description: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  highlights: Array<{ icon: React.ComponentType<{ className?: string }>; label: string }>;
}

const PORTALS: PortalDefinition[] = [
  {
    id: 'student',
    label: 'Students',
    title: 'A learning workspace you arrange your way',
    description:
      'Drag and resize dashboard widgets, launch 160+ interactive ESL games, read curated PDF packs, join live classes, climb the XP leaderboard, and download official certificates and fee receipts.',
    primaryCta: { label: 'Student Login', href: '/auth/student/login' },
    secondaryCta: { label: 'Sign Up with Google', href: '/auth/student/signup' },
    highlights: [
      { icon: LayoutGrid, label: 'Drag-and-drop resizable dashboard widgets' },
      { icon: Gamepad2, label: '160+ HTML speaking, grammar & vocabulary games' },
      { icon: BookOpen, label: 'Curated CEFR A1–C1 PDF study materials' },
      { icon: Trophy, label: 'XP streaks, leaderboard & shareable story cards' },
    ],
  },
  {
    id: 'teacher',
    label: 'Teachers',
    title: 'Run batches, upload games, and update parents in one tap',
    description:
      'Manage attendance, test marks, homework tasks, and custom HTML activities inside one calm faculty workspace. Send pre-filled WhatsApp absent alerts and weekly progress reports directly to parents.',
    primaryCta: { label: 'Teacher Login', href: '/auth/teacher/login' },
    secondaryCta: { label: 'Join as Faculty', href: '/auth/teacher/signup' },
    highlights: [
      { icon: MessageCircle, label: '1-tap WhatsApp absent & weekly progress alerts' },
      { icon: Upload, label: 'Upload custom HTML games straight to Supabase' },
      { icon: Video, label: 'Schedule live classes & assign to specific batches' },
      { icon: CheckCircle2, label: 'Attendance, marks & structured speaking remarks' },
    ],
  },
  {
    id: 'parent',
    label: 'Parents',
    title: 'Clear, read-only visibility into attendance, growth, and fees',
    description:
      'Link one or multiple children with instant oversight of attendance rates, latest marks, time spent learning, official PDF fee receipts, and a scannable PhonePe UPI QR card ready anytime.',
    primaryCta: { label: 'Parent Login', href: '/auth/parent/login' },
    secondaryCta: { label: 'Create Parent Account', href: '/auth/parent/signup' },
    highlights: [
      { icon: Users, label: 'Multi-child switcher with verified student codes' },
      { icon: BarChart3, label: 'Real-time attendance, marks & activity breakdown' },
      { icon: Receipt, label: 'Downloadable A4 PDF fee receipts on demand' },
      { icon: ShieldCheck, label: 'Scannable PhonePe QR & one-tap UPI payment' },
    ],
  },
  {
    id: 'admin',
    label: 'Admin & CRM',
    title: 'Command every batch, lead, invite code, and fee ledger',
    description:
      'Review leads captured by the public CEFR English Level Test and enquiry widget, oversee every scheduled online class across faculty, manage teacher invitation codes, and issue WhatsApp fee reminders.',
    primaryCta: { label: 'Admin Portal', href: '/auth/admin/login' },
    secondaryCta: { label: 'CRM Desk', href: '/auth/crm/login' },
    highlights: [
      { icon: Sparkles, label: 'AI-assisted CRM pipeline fed by /level-test leads' },
      { icon: Calendar, label: 'Master view of all live & upcoming online classes' },
      { icon: FileSpreadsheet, label: 'Full student fee ledger & receipt generation' },
      { icon: GraduationCap, label: 'Role-gated teacher invite codes & security audits' },
    ],
  },
];

function StudentPreview() {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
            Student Workspace
          </p>
          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
            Drag handles active &bull; B1 Evening Batch
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#0F5132] dark:bg-emerald-950 dark:text-emerald-300 tabular-nums">
          1,420 XP
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div
          className="rounded-xl border p-3"
          style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
        >
          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
            Attendance
          </p>
          <p className="text-xl font-bold tabular-nums mt-0.5" style={{ color: 'var(--fernly-text)' }}>
            94%
          </p>
        </div>
        <div
          className="rounded-xl border p-3"
          style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
        >
          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
            Active Streak
          </p>
          <p className="text-xl font-bold tabular-nums mt-0.5 text-[#0F5132] dark:text-emerald-400">
            12 days
          </p>
        </div>
      </div>

      <div
        className="rounded-xl border p-3 space-y-2"
        style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
      >
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold" style={{ color: 'var(--fernly-text)' }}>
            Weekly Practice Goal
          </span>
          <span className="tabular-nums font-semibold text-[#0F5132] dark:text-emerald-400">
            82%
          </span>
        </div>
        <div className="h-2 rounded-full bg-[#E6E4DD] dark:bg-[#242B28] overflow-hidden">
          <motion.div
            initial={{ width: '0%' }}
            animate={{ width: '82%' }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="h-full rounded-full bg-[#0F5132] dark:bg-emerald-400"
          />
        </div>
      </div>

      <div
        className="rounded-xl border p-3 flex items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-[#0F5132] text-white flex items-center justify-center shrink-0">
            <Gamepad2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate" style={{ color: 'var(--fernly-text)' }}>
              Scenario Quest Studio
            </p>
            <p className="text-[10px]" style={{ color: 'var(--fernly-text-muted)' }}>
              Roleplay &bull; B1 Intermediate
            </p>
          </div>
        </div>
        <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-[#ECFDF5] text-[#0F5132] dark:bg-emerald-950 dark:text-emerald-300 shrink-0">
          +40 XP
        </span>
      </div>
    </div>
  );
}

function TeacherPreview() {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
            Faculty Batch Console
          </p>
          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
            Evening Spoken English &bull; 12 learners
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#0F5132] dark:bg-emerald-950 dark:text-emerald-300">
          Live Sync
        </span>
      </div>

      {[
        { name: 'Aarav Verma', status: 'Present', action: 'Weekly Report' },
        { name: 'Priya Nair', status: 'Absent', action: 'Absent Alert' },
        { name: 'Rohan Sharma', status: 'Present', action: 'Fee Reminder' },
      ].map((row) => (
        <div
          key={row.name}
          className="rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
        >
          <div className="min-w-0">
            <p className="text-xs font-bold truncate" style={{ color: 'var(--fernly-text)' }}>
              {row.name}
            </p>
            <p
              className={`text-[10px] font-semibold ${
                row.status === 'Absent'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-[#0F5132] dark:text-emerald-400'
              }`}
            >
              {row.status}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#0F5132] text-white shrink-0">
            <MessageCircle className="w-3 h-3" />
            {row.action}
          </span>
        </div>
      ))}

      <div
        className="rounded-xl border p-3 flex items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
      >
        <div className="flex items-center gap-2">
          <Upload className="w-4 h-4 text-[#0F5132] dark:text-emerald-400" />
          <span className="text-xs font-semibold" style={{ color: 'var(--fernly-text)' }}>
            100+ HTML ESL Games Library Ready
          </span>
        </div>
        <span className="text-[10px] font-bold text-[#0F5132] dark:text-emerald-400">Synced</span>
      </div>
    </div>
  );
}

function ParentPreview() {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
            Guardian Oversight
          </p>
          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
            Read-only tuition &amp; progress ledger
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#0F5132] dark:bg-emerald-950 dark:text-emerald-300">
          Verified
        </span>
      </div>

      <div
        className="rounded-xl border p-3 flex items-center gap-3.5"
        style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
      >
        <div className="shrink-0 rounded-xl bg-white border border-[#E6E4DD] p-1.5">
          <Image
            src="/upi-qr.jpg"
            alt="Fuzion Academy PhonePe UPI QR"
            width={68}
            height={80}
            unoptimized
            className="w-16 h-[74px] object-contain rounded-lg"
          />
        </div>
        <div className="min-w-0 space-y-1 text-xs">
          <p className="font-bold" style={{ color: 'var(--fernly-text)' }}>
            Scan &amp; Pay via PhonePe / UPI
          </p>
          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
            {ACADEMY_UPI_PAYEE}
          </p>
          <p className="font-mono text-[11px] font-bold text-[#0F5132] dark:text-emerald-400 break-all">
            {ACADEMY_UPI_ID}
          </p>
        </div>
      </div>

      <div
        className="rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
      >
        <div className="min-w-0">
          <p className="text-xs font-bold" style={{ color: 'var(--fernly-text)' }}>
            Monthly Tuition Receipt
          </p>
          <p className="text-[10px]" style={{ color: 'var(--fernly-text-muted)' }}>
            A4 print-ready PDF &bull; Sample layout
          </p>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#0F5132] dark:bg-emerald-950 dark:text-emerald-300 shrink-0">
          <Receipt className="w-3 h-3" />
          Receipt PDF
        </span>
      </div>
    </div>
  );
}

function AdminPreview() {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
            Admissions &amp; Operations
          </p>
          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
            Illustrative CRM pipeline snapshot
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#0F5132] text-white">
          AI CRM
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Level Test', value: 'New', sub: 'Auto-tagged' },
          { label: 'Follow-Up', value: 'Call', sub: '1-tap WA' },
          { label: 'Enrolled', value: 'Batch', sub: 'Verified ID' },
        ].map((stage) => (
          <div
            key={stage.label}
            className="rounded-xl border p-2.5"
            style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
          >
            <p className="text-[10px]" style={{ color: 'var(--fernly-text-muted)' }}>
              {stage.label}
            </p>
            <p className="text-sm font-bold mt-0.5" style={{ color: 'var(--fernly-text)' }}>
              {stage.value}
            </p>
            <p className="text-[10px] text-[#0F5132] dark:text-emerald-400 font-semibold">
              {stage.sub}
            </p>
          </div>
        ))}
      </div>

      <div
        className="rounded-xl border p-3 space-y-2"
        style={{ backgroundColor: 'var(--fernly-canvas)', borderColor: 'var(--fernly-border)' }}
      >
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold" style={{ color: 'var(--fernly-text)' }}>
            Master Online Classes Schedule
          </span>
          <span className="text-[10px] font-semibold text-[#0F5132] dark:text-emerald-400">
            All Faculty
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            Google Meet &bull; 6:00 PM
          </span>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300">
            Zoom &bull; 7:30 PM
          </span>
        </div>
      </div>
    </div>
  );
}

export default function PortalShowcase() {
  const [activePortal, setActivePortal] = useState<PortalId>('student');
  const current = PORTALS.find((p) => p.id === activePortal) ?? PORTALS[0];

  return (
    <section
      id="portals"
      className="scroll-mt-20 py-20 sm:py-24 px-4 sm:px-6 lg:px-8"
      style={{ backgroundColor: 'var(--fernly-canvas)' }}
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <h2
              className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] leading-[1.08] text-balance"
              style={{ color: 'var(--fernly-text)' }}
            >
              Four dedicated portals, connected in real time
            </h2>
            <p
              className="text-base sm:text-lg leading-relaxed max-w-[60ch]"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              Every role sees exactly what it needs — secured by session authentication, role-based access, and instant cloud sync.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Academy portals"
            className="inline-flex flex-wrap items-center gap-1 rounded-full border p-1 self-start"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            {PORTALS.map((portal) => {
              const active = portal.id === activePortal;
              return (
                <button
                  key={portal.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActivePortal(portal.id)}
                  className={`relative px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    active ? 'text-white' : ''
                  }`}
                  style={active ? undefined : { color: 'var(--fernly-text-muted)' }}
                >
                  {active && (
                    <motion.span
                      layoutId="landing-portal-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-full bg-[#0F5132]"
                    />
                  )}
                  <span className="relative z-10">{portal.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="rounded-2xl border p-6 sm:p-8 lg:p-10"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
            >
              <div className="lg:col-span-6 space-y-6">
                <div className="space-y-3">
                  <h3
                    className="text-2xl sm:text-3xl font-extrabold tracking-[-0.02em] leading-tight text-balance"
                    style={{ color: 'var(--fernly-text)' }}
                  >
                    {current.title}
                  </h3>
                  <p
                    className="text-sm sm:text-base leading-relaxed"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    {current.description}
                  </p>
                </div>

                <ul className="space-y-3">
                  {current.highlights.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.label} className="flex items-start gap-3 text-sm">
                        <span className="w-7 h-7 rounded-lg bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#0F5132] dark:text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="w-4 h-4" />
                        </span>
                        <span
                          className="font-medium leading-snug pt-0.5"
                          style={{ color: 'var(--fernly-text)' }}
                        >
                          {item.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href={current.primaryCta.href}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold bg-[#0F5132] hover:bg-[#0A3622] text-white transition-colors"
                  >
                    <span>{current.primaryCta.label}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href={current.secondaryCta.href}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold border transition-colors hover:border-[#0F5132]/40"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    <span>{current.secondaryCta.label}</span>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div
                  className="rounded-2xl border p-5 sm:p-6 shadow-[0_24px_60px_-34px_rgba(8,47,30,0.45)]"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  {current.id === 'student' && <StudentPreview />}
                  {current.id === 'teacher' && <TeacherPreview />}
                  {current.id === 'parent' && <ParentPreview />}
                  {current.id === 'admin' && <AdminPreview />}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
