'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  Copy,
  Download,
  Gamepad2,
  LayoutGrid,
  MapPin,
  MessageCircle,
  QrCode,
  Receipt,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';
import {
  ACADEMY_UPI_ID,
  ACADEMY_UPI_PAYEE,
  ACADEMY_UPI_QR_PATH,
} from '@/components/AcademyUpiPaymentCard';
import { useModalEscape } from '@/lib/useModalEscape';

export interface FeatureGalleryShowcaseProps {
  onOpenEnquiry: () => void;
}

type CategoryId =
  | 'all'
  | 'students'
  | 'teachers'
  | 'parents'
  | 'admin'
  | 'games'
  | 'payments'
  | 'campus';

interface FeatureCardItem {
  id: string;
  title: string;
  shortDesc: string;
  fullDesc: string;
  badge: string;
  categories: CategoryId[];
  popularity: number;
  bullets: string[];
  primaryHref?: string;
  primaryLabel?: string;
  anchorId?: string;
  isUpiCard?: boolean;
  isEnquiryAction?: boolean;
}

const SIDEBAR_CATEGORIES: Array<{ id: CategoryId; label: string }> = [
  { id: 'all', label: 'All Features' },
  { id: 'students', label: 'Student Portal' },
  { id: 'teachers', label: 'Teacher Portal' },
  { id: 'parents', label: 'Parent Portal' },
  { id: 'admin', label: 'Admin & CRM' },
  { id: 'games', label: '160+ ESL Games' },
  { id: 'payments', label: 'Fees & PhonePe QR' },
  { id: 'campus', label: 'Campus & PWA' },
];

const FEATURE_ITEMS: FeatureCardItem[] = [
  {
    id: 'games-hub',
    title: '160+ Interactive ESL Games',
    shortDesc: 'Grammar, speaking, vocabulary & interview games synced with XP.',
    fullDesc:
      'Learners play full-screen browser games like Grammar Galaxy, Scenario Quest Studio, InterviewPro Studio, Verb Voltage, and Scrabble Duel — earning XP that feeds straight into the academy leaderboard.',
    badge: 'STUDENTS',
    categories: ['students', 'games', 'teachers'],
    popularity: 100,
    anchorId: 'games-filter',
    bullets: [
      '160+ interactive HTML games ready on desktop & mobile',
      '1-click full-screen modal runner with XP tracking',
      'Teachers can upload custom HTML games directly',
      'Covers A1 Beginner through C1 Advanced fluency',
    ],
    primaryHref: '/auth/student/signup',
    primaryLabel: 'Start Playing in Hub',
  },
  {
    id: 'cefr-test',
    title: 'Free 3-Min CEFR Level Test',
    shortDesc: 'Adaptive grammar, vocab & spoken check that recommends a batch.',
    fullDesc:
      'Visitors discover their exact CEFR band (A1 to C1) in under 3 minutes, receive a tailored course recommendation, and automatically feed their enquiry into the AI Admissions CRM.',
    badge: 'PUBLIC',
    categories: ['students', 'admin'],
    popularity: 98,
    bullets: [
      'Evaluates Grammar, Vocabulary, Spoken Usage & IELTS',
      'Instant CEFR score breakdown & starter batch match',
      'Zero login required to take the assessment',
      'Direct lead handoff into the Fuzion AI CRM desk',
    ],
    primaryHref: '/level-test',
    primaryLabel: 'Take Free Level Test',
  },
  {
    id: 'upi-receipts',
    title: 'PDF Fee Receipts & PhonePe QR',
    shortDesc: 'Official A4 receipts with live PhonePe QR, zoom & download.',
    fullDesc:
      'Both Parent and Student dashboards display the official Fuzion Academy PhonePe QR code with Payee Name, UPI ID copy button, Download QR, Open UPI App deep link, and printable A4 PDF fee receipts.',
    badge: 'PAYMENTS',
    categories: ['parents', 'students', 'payments'],
    popularity: 96,
    anchorId: 'payments-filter',
    isUpiCard: true,
    bullets: [
      `Official Payee: ${ACADEMY_UPI_PAYEE}`,
      `UPI ID: ${ACADEMY_UPI_ID}`,
      'Click-to-zoom & Download QR image button',
      'Clean A4 print-ready PDF receipt format',
    ],
    primaryHref: '/auth/parent/login',
    primaryLabel: 'Open Parent Portal',
  },
  {
    id: 'online-classes',
    title: 'Online Classes Calendar',
    shortDesc: 'Month, week & day views for Google Meet and Zoom sessions.',
    fullDesc:
      'Teachers schedule and share live online classes with specific students or batches. Host links stay private while students see clean one-tap Join Class buttons in their dashboard.',
    badge: 'LIVE',
    categories: ['students', 'teachers', 'admin'],
    popularity: 92,
    bullets: [
      'Month, Week & Day interactive calendar views',
      'Color-coded Google Meet and Zoom class badges',
      'Private teacher host links hidden from learners',
      'Master admin schedule across all faculty',
    ],
    primaryHref: '/auth/teacher/login',
    primaryLabel: 'Open Faculty Portal',
  },
  {
    id: 'whatsapp-alerts',
    title: '1-Tap WhatsApp Parent Alerts',
    shortDesc: 'Pre-filled absent alerts, weekly reports & fee reminders.',
    fullDesc:
      'Teachers and admins launch personalized WhatsApp messages in one click — notifying parents about absences, sharing weekly progress summaries, or sending polite fee reminders.',
    badge: 'TEACHERS',
    categories: ['teachers', 'parents', 'admin'],
    popularity: 90,
    bullets: [
      'Instant Absent Alert template with date & batch',
      'Weekly Student Progress Report with attendance & marks',
      'Polite Tuition Fee Reminder template',
      'Launches directly in WhatsApp with pre-filled details',
    ],
    primaryHref: '/auth/teacher/login',
    primaryLabel: 'View Teacher Portal',
  },
  {
    id: 'custom-dashboard',
    title: 'Customizable Student Dashboard',
    shortDesc: 'Drag, reorder, resize, hide or reset widgets per student.',
    fullDesc:
      'Every student shapes their own learning workspace — dragging KPIs, activity charts, focus timer, upcoming classes, quick tasks, and campus cards into their preferred order and width.',
    badge: 'STUDENTS',
    categories: ['students'],
    popularity: 88,
    bullets: [
      'Smooth drag-and-drop widget reordering on desktop',
      'Mobile up/down controls with instant adjustment',
      'Cycle widths (1/3, 1/2, Full) or hide/restore cards',
      'Saved automatically per user account',
    ],
    primaryHref: '/auth/student/login',
    primaryLabel: 'Student Login',
  },
  {
    id: 'certificates-story',
    title: 'Certificates & Story Cards',
    shortDesc: 'Printable diplomas and shareable social achievement cards.',
    fullDesc:
      'Celebrate milestones with branded vertical story cards and official course completion certificates signed by founder Praveen Singh Rawat — ready to download as PDF or share on WhatsApp/Instagram.',
    badge: 'GROWTH',
    categories: ['students', 'parents'],
    popularity: 86,
    bullets: [
      'Branded achievement story cards for XP & streaks',
      'Official Course Completion Certificate PDF download',
      'Founder-signed record with student CEFR level',
      'Built-in Google Review CTA after earned milestones',
    ],
    primaryHref: '/auth/student/login',
    primaryLabel: 'Preview in Portal',
  },
  {
    id: 'parent-oversight',
    title: 'Multi-Child Parent Portal',
    shortDesc: 'Read-only attendance, marks, time spent & fee oversight.',
    fullDesc:
      'Guardians link one or multiple students using verified academy codes and switch cleanly between children to inspect real-time attendance, assessment marks, activity time, and tuition status.',
    badge: 'PARENTS',
    categories: ['parents'],
    popularity: 84,
    bullets: [
      'Switch smoothly between multiple linked children',
      'Verified student-code security linking',
      'Tracks attendance, test marks & website study time',
      'Direct access to PDF receipts & PhonePe UPI QR',
    ],
    primaryHref: '/auth/parent/login',
    primaryLabel: 'Parent Login',
  },
  {
    id: 'ai-crm',
    title: 'AI Admissions CRM & Admin',
    shortDesc: 'Manage leads, batches, teacher invites & full fee ledgers.',
    fullDesc:
      'Every enquiry and free level test funnels into one clean admissions desk with counselor assignments, batch management, teacher invitation codes, and centralized fee & class oversight.',
    badge: 'ADMIN',
    categories: ['admin', 'teachers'],
    popularity: 82,
    bullets: [
      'Auto-captures leads from /level-test & enquiry widget',
      'Teacher invitation code management with role gating',
      'Complete fee ledger & online classes master view',
      'Dedicated Admin and Counselor CRM sign-in portals',
    ],
    primaryHref: '/auth/crm/login',
    primaryLabel: 'Open CRM Desk',
  },
  {
    id: 'campus-pwa',
    title: 'Installable PWA & Campus Hub',
    shortDesc: 'Add Fuzion to any phone screen + Pratap Vihar campus links.',
    fullDesc:
      'Install Fuzion Academy directly onto Android, iOS, or desktop like a native app via Web App Manifest & Service Worker — backed by our hybrid classroom center in Sector-11, Pratap Vihar, Ghaziabad.',
    badge: 'MOBILE',
    categories: ['campus', 'students', 'parents'],
    popularity: 80,
    bullets: [
      'One-tap Install App prompt with offline shell support',
      'Google Business Profile & verified student reviews',
      'Direct Helpline call & WhatsApp admissions desk',
      '100+ curated CEFR A1–C1 PDF study packs inside',
    ],
    isEnquiryAction: true,
    primaryLabel: 'Book Campus Demo',
  },
];

function FeatureThumbnail({ item }: { item: FeatureCardItem }) {
  switch (item.id) {
    case 'games-hub':
      return (
        <div className="h-full w-full bg-[#082F1E] p-4 flex flex-col justify-between text-white">
          <div className="flex items-center justify-between text-[10px]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#A7F3D0]">
              <Gamepad2 className="w-3.5 h-3.5" />
              Games Hub
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/15 font-bold tabular-nums">160+</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {['Grammar Galaxy', 'Scenario Quest', 'Verb Voltage', 'Scrabble Duel'].map((g) => (
              <div
                key={g}
                className="rounded-xl bg-white/10 border border-white/10 px-2.5 py-2 text-[10px] font-semibold truncate"
              >
                {g}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between text-[10px] text-[#A7F3D0]">
            <span>A1–C1 Interactive HTML</span>
            <span className="font-bold">+50 XP</span>
          </div>
        </div>
      );
    case 'cefr-test':
      return (
        <div className="h-full w-full bg-[#F5F9F4] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-bold text-[#0F5132] inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              CEFR Assessment
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#0F5132] text-white font-bold">3 min</span>
          </div>
          <div className="flex items-end gap-1.5 h-16">
            {[
              { l: 'A1', h: '34%', on: false },
              { l: 'A2', h: '50%', on: false },
              { l: 'B1', h: '72%', on: true },
              { l: 'B2', h: '86%', on: false },
              { l: 'C1', h: '100%', on: false },
            ].map((bar) => (
              <div key={bar.l} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                <div
                  className={`w-full rounded-t-md ${bar.on ? 'bg-[#0F5132]' : 'bg-[#CFE4D8]'}`}
                  style={{ height: bar.h }}
                />
                <span className={`text-[9px] font-bold ${bar.on ? 'text-[#0F5132]' : 'text-[#6E6D69]'}`}>
                  {bar.l}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[10px] font-semibold text-[#141414]">Match: B1-Evening Batch</p>
        </div>
      );
    case 'upi-receipts':
      return (
        <div className="h-full w-full bg-[#FBFAF7] p-4 flex items-center gap-3.5">
          <div className="shrink-0 rounded-xl bg-white border border-[#E6E4DD] p-1.5 shadow-sm">
            <Image
              src={ACADEMY_UPI_QR_PATH}
              alt="Fuzion Academy PhonePe UPI QR"
              width={84}
              height={96}
              unoptimized
              className="w-[74px] h-[86px] object-contain rounded-lg"
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0F5132] bg-[#ECFDF5] px-2 py-0.5 rounded-full">
              <QrCode className="w-3 h-3" />
              PhonePe UPI
            </span>
            <p className="text-xs font-bold text-[#141414] leading-tight">
              {ACADEMY_UPI_PAYEE}
            </p>
            <p className="font-mono text-[10px] text-[#5C5B57] break-all">{ACADEMY_UPI_ID}</p>
            <p className="text-[10px] font-semibold text-[#0F5132] inline-flex items-center gap-1">
              <Receipt className="w-3 h-3" />
              A4 PDF Receipt Ready
            </p>
          </div>
        </div>
      );
    case 'online-classes':
      return (
        <div className="h-full w-full bg-[#F4F7FA] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-bold text-[#141414] inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#0F5132]" />
              Live Schedule
            </span>
            <span className="text-[#5C5B57] font-semibold">Month / Week</span>
          </div>
          <div className="space-y-2">
            <div className="rounded-xl bg-white border border-[#E4E8EE] p-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-[11px] font-bold text-[#141414] truncate">B1 Fluency Lab</span>
              </div>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 shrink-0">
                Meet
              </span>
            </div>
            <div className="rounded-xl bg-white border border-[#E4E8EE] p-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                <span className="text-[11px] font-bold text-[#141414] truncate">IELTS Mock</span>
              </div>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 shrink-0">
                Zoom
              </span>
            </div>
          </div>
        </div>
      );
    case 'whatsapp-alerts':
      return (
        <div className="h-full w-full bg-[#ECFDF5] p-4 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#0F5132]">
            <MessageCircle className="w-3.5 h-3.5" />
            1-Tap WhatsApp Dispatch
          </div>
          <div className="rounded-2xl rounded-bl-sm bg-white border border-[#C6EBD8] p-3 text-[11px] text-[#141414] shadow-xs space-y-1">
            <p className="font-bold text-[#0F5132]">Weekly Progress Report</p>
            <p className="text-[10px] text-[#5C5B57] leading-snug">
              Attendance 94% &bull; 3 games completed &bull; Speaking score improving steadily.
            </p>
          </div>
          <div className="flex gap-1.5">
            {['Absent', 'Weekly', 'Fee Due'].map((t) => (
              <span
                key={t}
                className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#0F5132] text-white"
              >
                {t}
              </span>
            ))}
          </div>
        </div>
      );
    case 'custom-dashboard':
      return (
        <div className="h-full w-full bg-[#F7F6F3] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-bold text-[#141414] inline-flex items-center gap-1">
              <LayoutGrid className="w-3.5 h-3.5 text-[#0F5132]" />
              Reorder Layout
            </span>
            <span className="text-[#0F5132] font-bold">1/3 &bull; 1/2 &bull; Full</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2 h-11 rounded-xl bg-white border border-[#E6E4DD] p-2 flex flex-col justify-center">
              <div className="h-1.5 w-16 rounded-full bg-[#0F5132]" />
              <div className="h-1.5 w-24 rounded-full bg-[#E6E4DD] mt-1.5" />
            </div>
            <div className="col-span-1 h-11 rounded-xl bg-[#0F5132] text-white p-2 flex items-center justify-center text-[10px] font-bold">
              94%
            </div>
            <div className="col-span-1 h-10 rounded-xl bg-white border border-[#E6E4DD] p-2 text-[9px] font-semibold text-[#5C5B57] flex items-center justify-center">
              Timer
            </div>
            <div className="col-span-2 h-10 rounded-xl bg-white border border-[#E6E4DD] p-2 text-[9px] font-semibold text-[#5C5B57] flex items-center justify-between">
              <span>Upcoming Classes</span>
              <span className="w-2 h-2 rounded-full bg-[#0F5132]" />
            </div>
          </div>
        </div>
      );
    case 'certificates-story':
      return (
        <div className="h-full w-full bg-[#11241B] p-4 flex items-center justify-between gap-3 text-white">
          <div className="space-y-1.5">
            <Award className="w-6 h-6 text-[#FDE68A]" />
            <p className="text-xs font-bold leading-snug">Spoken English Certificate</p>
            <p className="text-[10px] text-[#A7F3D0]">Signed &amp; PDF Ready</p>
          </div>
          <div className="w-[74px] h-[108px] rounded-xl bg-gradient-to-b from-[#0F5132] to-[#082F1E] border border-white/25 p-2 flex flex-col justify-between shrink-0 shadow-lg">
            <span className="text-[8px] font-bold uppercase tracking-wider text-[#A7F3D0]">Story</span>
            <p className="text-[10px] font-extrabold leading-tight">12 Day Streak</p>
            <span className="inline-flex items-center gap-0.5 text-[8px] font-bold text-[#FDE68A]">
              <Share2 className="w-2.5 h-2.5" />
              Share
            </span>
          </div>
        </div>
      );
    case 'parent-oversight':
      return (
        <div className="h-full w-full bg-[#F7F6F3] p-4 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#0F5132]">
            <Users className="w-3.5 h-3.5" />
            Linked Children
          </div>
          <div className="flex gap-1.5">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#0F5132] text-white">
              Child 1
            </span>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white border border-[#E6E4DD] text-[#5C5B57]">
              Child 2
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-white border border-[#E6E4DD] p-2">
              <p className="text-[9px] text-[#5C5B57]">Attendance</p>
              <p className="text-sm font-bold text-[#141414] tabular-nums">94%</p>
            </div>
            <div className="rounded-xl bg-white border border-[#E6E4DD] p-2">
              <p className="text-[9px] text-[#5C5B57]">Fee Ledger</p>
              <p className="text-xs font-bold text-[#0F5132]">Verified</p>
            </div>
          </div>
        </div>
      );
    case 'ai-crm':
      return (
        <div className="h-full w-full bg-[#141816] p-4 flex flex-col justify-between text-white">
          <div className="flex items-center justify-between text-[10px]">
            <span className="inline-flex items-center gap-1 font-bold text-[#6EE7B7]">
              <ShieldCheck className="w-3.5 h-3.5" />
              AI CRM Pipeline
            </span>
            <span className="text-[#9CA6A0]">Role-Gated</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            {[
              { k: 'New', v: 'Level Test' },
              { k: 'Call', v: '1-Tap WA' },
              { k: 'Joined', v: 'Batch ID' },
            ].map((s) => (
              <div key={s.k} className="rounded-lg bg-white/10 border border-white/10 py-2 px-1">
                <p className="text-[10px] font-bold">{s.k}</p>
                <p className="text-[8px] text-[#9CA6A0] mt-0.5">{s.v}</p>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-[#A7F3D0]">Invite codes &amp; master schedule</p>
        </div>
      );
    default:
      return (
        <div className="h-full w-full bg-[#F5F9F4] p-4 flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0F5132]">
              <MapPin className="w-3.5 h-3.5" />
              Pratap Vihar
            </span>
            <p className="text-xs font-bold text-[#141414] leading-snug">
              Hybrid Campus + Mobile App
            </p>
            <p className="text-[10px] text-[#5C5B57]">100+ PDF packs inside</p>
          </div>
          <div className="w-16 h-24 rounded-2xl bg-[#082F1E] p-1.5 shrink-0 flex flex-col justify-between text-white shadow-md">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-white/15">
              <Smartphone className="w-3.5 h-3.5" />
            </span>
            <span className="text-[9px] font-bold leading-tight">Install PWA</span>
          </div>
        </div>
      );
  }
}

export default function FeatureGalleryShowcase({ onOpenEnquiry }: FeatureGalleryShowcaseProps) {
  const [activeCategory, setActiveCategory] = useState<CategoryId>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'az'>('popular');
  const [selectedItem, setSelectedItem] = useState<FeatureCardItem | null>(null);
  const [upiCopied, setUpiCopied] = useState(false);

  useModalEscape(Boolean(selectedItem), () => setSelectedItem(null));

  useEffect(() => {
    setUpiCopied(false);
  }, [selectedItem?.id]);

  const counts = useMemo(() => {
    const map: Record<CategoryId, number> = {
      all: FEATURE_ITEMS.length,
      students: 0,
      teachers: 0,
      parents: 0,
      admin: 0,
      games: 0,
      payments: 0,
      campus: 0,
    };
    for (const item of FEATURE_ITEMS) {
      for (const cat of item.categories) {
        map[cat] += 1;
      }
    }
    return map;
  }, []);

  const visibleItems = useMemo(() => {
    const base =
      activeCategory === 'all'
        ? [...FEATURE_ITEMS]
        : FEATURE_ITEMS.filter((item) => item.categories.includes(activeCategory));
    if (sortBy === 'az') {
      base.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      base.sort((a, b) => b.popularity - a.popularity);
    }
    return base;
  }, [activeCategory, sortBy]);

  const activeCategoryLabel =
    SIDEBAR_CATEGORIES.find((c) => c.id === activeCategory)?.label ?? 'All Features';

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
    <section
      id="features"
      className="scroll-mt-20 py-14 sm:py-20 px-4 sm:px-6 lg:px-8 bg-[#F4F5F2]"
    >
      {/* Anchor targets for smooth pill nav links */}
      <span id="games-filter" className="sr-only" />
      <span id="payments-filter" className="sr-only" />

      <div className="mx-auto max-w-[1220px]">
        {/* Section Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
          <div className="space-y-1.5">
            <h2 className="font-editorial text-3xl sm:text-4xl lg:text-[2.85rem] font-medium tracking-[-0.03em] leading-[1.06] text-[#141414]">
              Explore every academy feature
            </h2>
            <p className="text-sm sm:text-base text-[#6E6D69] max-w-[54ch]">
              Filter by portal or workflow, then click any card to preview what students, teachers, and parents get inside {ACADEMY_CONFIG.name}.
            </p>
          </div>
          <Link
            href="/level-test"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F5132] hover:underline shrink-0"
          >
            <BookOpen className="w-4 h-4" />
            Try Free CEFR Level Test
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* nicomade.ai-style Rounded White Showcase Catalog Frame */}
        <div className="rounded-[28px] bg-white border border-[#E6E4DD] shadow-[0_28px_70px_-42px_rgba(17,24,20,0.3)] p-4 sm:p-6 lg:p-7 flex flex-col lg:flex-row gap-6 lg:gap-8">
          {/* Left Category Sidebar */}
          <aside className="lg:w-[210px] shrink-0 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8B8A87] px-2.5">
                Collections
              </p>

              <nav
                aria-label="Filter academy features"
                className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0"
              >
                {SIDEBAR_CATEGORIES.map((cat) => {
                  const active = cat.id === activeCategory;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      className={`shrink-0 flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs sm:text-[13px] font-medium transition-colors cursor-pointer text-left ${
                        active
                          ? 'bg-[#0F5132] text-white font-semibold'
                          : 'text-[#5C5B57] hover:bg-[#F3F2EE] hover:text-[#141414]'
                      }`}
                    >
                      <span className="whitespace-nowrap">{cat.label}</span>
                      <span
                        className={`text-[11px] tabular-nums ${
                          active ? 'text-[#A7F3D0]' : 'text-[#8B8A87]'
                        }`}
                      >
                        {counts[cat.id]}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="hidden lg:block pt-5 border-t border-[#ECEAE3] space-y-2.5 px-2">
              <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#0F5132]" fill="currentColor">
                <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
              </svg>
              <p className="text-xs leading-relaxed text-[#6E6D69]">
                Built for {ACADEMY_CONFIG.name} learners, teachers &amp; families in {ACADEMY_CONFIG.location}.
              </p>
            </div>
          </aside>

          {/* Right 3-Column Interactive Showcase Grid */}
          <div className="flex-1 min-w-0 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFECE6]">
              <div>
                <h3 className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#141414]">
                  {activeCategoryLabel}{' '}
                  <span className="text-sm font-medium text-[#8B8A87] tabular-nums">
                    {visibleItems.length}
                  </span>
                </h3>
                <p className="text-xs text-[#7D7C79]">
                  Hover to preview &bull; Click any card for live details
                </p>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#6E6D69]">
                <span>Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'popular' | 'az')}
                  className="rounded-full border border-[#E6E4DD] bg-[#FBFAF7] px-3 py-1.5 text-xs font-semibold text-[#141414] focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                >
                  <option value="popular">Popular</option>
                  <option value="az">A – Z</option>
                </select>
              </label>
            </div>

            <motion.div
              layout
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
            >
              <AnimatePresence mode="popLayout">
                {visibleItems.map((item) => (
                  <motion.article
                    key={item.id}
                    layout
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="group rounded-2xl border border-[#ECEAE3] bg-[#FDFDFC] overflow-hidden flex flex-col hover:border-[#0F5132]/35 hover:shadow-[0_18px_36px_-24px_rgba(15,81,50,0.35)] transition-all cursor-pointer"
                    onClick={() => setSelectedItem(item)}
                  >
                    <div className="relative h-[164px] w-full overflow-hidden border-b border-[#ECEAE3]">
                      <div className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]">
                        <FeatureThumbnail item={item} />
                      </div>

                      {/* nicomade.ai hover floating overlay pill */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200">
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#141414]/90 backdrop-blur-sm text-white text-[11px] font-semibold shadow-md">
                          <span>Preview feature</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>

                    <div className="p-4 flex flex-col flex-1 justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-[#141414] leading-snug">
                            {item.title}
                          </h4>
                          <span className="shrink-0 text-[9px] font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132]">
                            {item.badge}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-[#6E6D69]">
                          {item.shortDesc}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#F0EFEA] text-[11px] font-semibold text-[#0F5132]">
                        <span>View details</span>
                        <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </div>
                    </div>
                  </motion.article>
                ))}
              </AnimatePresence>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Blurred-Backdrop Feature Detail Modal */}
      <AnimatePresence>
        {selectedItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="feature-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedItem(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-2xl rounded-3xl bg-white border border-[#E6E4DD] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto"
            >
              <div className="relative h-48 sm:h-56 w-full border-b border-[#ECEAE3]">
                <FeatureThumbnail item={selectedItem} />
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  aria-label="Close feature preview"
                  className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/95 text-[#141414] border border-[#E6E4DD] flex items-center justify-center shadow-sm hover:bg-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 sm:p-7 space-y-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold tracking-wider px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#0F5132]">
                      {selectedItem.badge}
                    </span>
                    <span className="text-xs text-[#7D7C79]">Live in {ACADEMY_CONFIG.name}</span>
                  </div>
                  <h3
                    id="feature-modal-title"
                    className="font-editorial text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#141414]"
                  >
                    {selectedItem.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#5C5B57]">
                    {selectedItem.fullDesc}
                  </p>
                </div>

                <ul className="space-y-2">
                  {selectedItem.bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2.5 text-sm text-[#141414]">
                      <Check className="w-4 h-4 text-[#0F5132] shrink-0 mt-0.5" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>

                {selectedItem.isUpiCard && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E6E4DD] bg-[#FBFAF7] text-xs font-bold text-[#141414] cursor-pointer hover:border-[#0F5132]/40"
                    >
                      {upiCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0F5132]" />
                          <span>Copied UPI ID</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy {ACADEMY_UPI_ID}</span>
                        </>
                      )}
                    </button>
                    <a
                      href={ACADEMY_UPI_QR_PATH}
                      download="Fuzion-Academy-UPI-QR.jpg"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E6E4DD] bg-[#FBFAF7] text-xs font-bold text-[#141414] hover:border-[#0F5132]/40"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download QR</span>
                    </a>
                  </div>
                )}

                <div className="pt-3 border-t border-[#EFECE6] flex flex-wrap items-center justify-between gap-3">
                  {selectedItem.isEnquiryAction ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedItem(null);
                        onOpenEnquiry();
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0F5132] hover:bg-[#0A3622] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                    >
                      <span>{selectedItem.primaryLabel || 'Book Free Demo'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    selectedItem.primaryHref && (
                      <Link
                        href={selectedItem.primaryHref}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0F5132] hover:bg-[#0A3622] text-white text-xs sm:text-sm font-semibold"
                      >
                        <span>{selectedItem.primaryLabel}</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="px-4 py-2 rounded-full text-xs font-semibold text-[#5C5B57] hover:text-[#141414] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
