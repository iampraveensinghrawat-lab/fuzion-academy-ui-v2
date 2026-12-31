'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Bot,
  CheckCircle2,
  Database,
  Gamepad2,
  Lock,
  Presentation,
  QrCode,
  ShieldCheck,
  Users,
  Video,
} from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';

type FilterCategory = 'all' | 'lms' | 'fees' | 'video' | 'crm';

const FILTERS: { id: FilterCategory; label: string }[] = [
  { id: 'all', label: 'All Modules' },
  { id: 'lms', label: 'LMS & Games' },
  { id: 'fees', label: 'Fees & Profit' },
  { id: 'video', label: 'Video & Live' },
  { id: 'crm', label: 'Parent & CRM' },
];

interface ModuleBand {
  id: string;
  category: Exclude<FilterCategory, 'all'>;
  number: string;
  badge: string;
  badgeBg: string;
  badgeText: string;
  title: string;
  description: string;
  bullets: string[];
  image: string;
  alt: string;
  ctaLabel: string;
  ctaTo: string;
}

const MODULE_BANDS: ModuleBand[] = [
  {
    id: 'student-lms',
    category: 'lms',
    number: '01',
    badge: 'STUDENT PORTAL',
    badgeBg: 'bg-sys-module-student',
    badgeText: 'text-sys-on-primary',
    title: 'Student LMS & 200+ Interactive Games',
    description:
      "Keep students practicing daily between live classes with gamified drills, downloadable study material, and milestone recognition under your academy's brand.",
    bullets: [
      '200+ browser-ready ESL & practice games plus 120+ downloadable PDFs',
      'XP rewards, daily learning streaks & automated Daily Practice reminders',
      'Strict academy-isolated Leaderboard so students only compete within your center',
      'Dynamic 3, 6 & 12-month branded certificates with teacher release lock',
    ],
    image: '/marketing/images/room_student_portal.jpg',
    alt: 'Student LMS & 200+ Interactive Games portal preview',
    ctaLabel: 'Browse Games Library →',
    ctaTo: '/games',
  },
  {
    id: 'teacher-console',
    category: 'lms',
    number: '02',
    badge: 'TEACHER CONSOLE',
    badgeBg: 'bg-sys-module-teacher',
    badgeText: 'text-sys-on-primary',
    title: 'Teacher & Faculty Console',
    description:
      'Give your faculty a structured workspace to run batches, mark attendance in seconds, and keep parents informed with zero manual paperwork.',
    bullets: [
      'Batch management & dynamic faculty invite codes (WA-FACULTY-2026-XXXX)',
      'Digital attendance tracking with automated low-attendance (<75%) alerts',
      'Homework & quiz assignments plus certificate approval queue',
      '1-tap WhatsApp parent updates for absent students or test scores',
    ],
    image: '/marketing/images/room_teacher_portal.jpg',
    alt: 'Teacher & Faculty Console workspace preview',
    ctaLabel: 'Request a Demo →',
    ctaTo: '/demo',
  },
  {
    id: 'parent-portal',
    category: 'crm',
    number: '03',
    badge: 'PARENT PORTAL',
    badgeBg: 'bg-sys-module-parent',
    badgeText: 'text-sys-on-primary',
    title: 'Parent & Guardian Portal',
    description:
      'Build lasting parent confidence with transparent weekly progress, early fee reminders, and instant verified receipt downloads.',
    bullets: [
      'Read-only multi-child switcher for families with siblings enrolled',
      'Real-time attendance, test marks & weekly XP/games/quiz summary',
      '5-day early fee due alert, upcoming live classes & verified PDF receipts',
      'Optional Google Reviews prompt card to grow local institute reputation',
    ],
    image: '/marketing/images/room_parents_portal.jpg',
    alt: 'Parent & Guardian Portal preview',
    ctaLabel: 'See How Parents Love It →',
    ctaTo: '/customers',
  },
  {
    id: 'admin-profit',
    category: 'fees',
    number: '04',
    badge: 'ADMIN & PROFIT TRACKER',
    badgeBg: 'bg-sys-module-admin',
    badgeText: 'text-sys-on-primary',
    title: 'Admin Control Room & Expense/Profit Tracker',
    description:
      'Control your white-label brand, team quotas, and true monthly net profit from one owner-only command center.',
    bullets: [
      'Owner KPIs, student/teacher quota bars & dynamic role-based notifications',
      'White-Label Branding Studio (logo + exact hexes + 12 palettes) & Promo Card Builder',
      'Admin-Only Expense & Profit Tracker: fees collected vs. expenses, net profit & margin %',
      '6-month trend chart, clickable category breakdown, 1-click recurring import & P&L CSV export',
    ],
    image: '/marketing/images/room_admin_portal.jpg',
    alt: 'Admin Control Room & Profit Tracker preview',
    ctaLabel: 'Open Interactive Profit Tracker →',
    ctaTo: '/admin-profit-tracker',
  },
  {
    id: 'online-fees',
    category: 'fees',
    number: '05',
    badge: '0% COMMISSION UPI',
    badgeBg: 'bg-sys-module-fees',
    badgeText: 'text-sys-on-warning',
    title: 'Online Fee Collection & Auto-Receipts',
    description:
      'Collect fees directly into your bank account with 0% payment gateway commission, UTR verification, and instant GST-ready PDF receipts.',
    bullets: [
      'Per-center UPI ID, Payee Name & QR upload with 0% transaction fee',
      'Pre-filled upi://pay deep link with exact fee amount on mobile',
      '12-digit UTR submission, duplicate protection & 1-click Admin verification queue',
      'Atomic sequential PDF receipts (WA-RCP-2026-0001) with Indian words & owner signature',
    ],
    image: '/marketing/images/module_fees_upi.jpg',
    alt: 'Online Fee Collection & UPI Auto-Receipts module',
    ctaLabel: 'Calculate Gateway Savings →',
    ctaTo: '/why-shine-your-skill',
  },
  {
    id: 'video-live',
    category: 'video',
    number: '06',
    badge: 'LIVE & RECORDED CLASSES',
    badgeBg: 'bg-sys-module-classes',
    badgeText: 'text-sys-on-primary',
    title: 'Recorded Video Lectures & Live Classes',
    description:
      'Host live Zoom or Google Meet sessions and deliver watermarked class replays without paying for expensive video bandwidth.',
    bullets: [
      'YouTube Unlisted & Google Drive embeds (zero storage cost) + live Zoom/Meet links',
      'Auto-expiry timers & optional attached PDF revision notes',
      'Automatic "Missed Class — Catch Up" strip for absent students',
      'Moving student deterrent watermark, Mark as Watched & teacher watch-status drawer',
    ],
    image: '/marketing/images/module_video_live.jpg',
    alt: 'Recorded Video Lectures & Live Classes module',
    ctaLabel: 'Book a Live Walkthrough →',
    ctaTo: '/demo',
  },
  {
    id: 'ai-crm',
    category: 'crm',
    number: '07',
    badge: 'AI CRM & WHATSAPP',
    badgeBg: 'bg-sys-module-crm',
    badgeText: 'text-sys-on-primary',
    title: 'AI CRM, Admissions & Free Level Test',
    description:
      'Convert website visitors and walk-in enquiries into paying batches with an automated placement test and counsellor CRM.',
    bullets: [
      'White-labeled CEFR A1–C1 placement test capturing leads automatically',
      'Enquiry pipeline (New / Follow-up / Demo Booked / Enrolled) with counsellor login',
      'AI Bot Simulator & 1-tap WhatsApp follow-up templates',
      'Instant 1-click conversion into active student ID (WA-STU_101)',
    ],
    image: '/marketing/images/room_counsellor_portal.jpg',
    alt: 'AI CRM, Admissions & WhatsApp Leads preview',
    ctaLabel: 'Try WhatsApp CRM Sandbox →',
    ctaTo: '/ai-crm-whatsapp-leads',
  },
];

function ModuleChipIcon({ id }: { id: string }) {
  switch (id) {
    case 'student-lms':
      return <Gamepad2 className="w-4 h-4" aria-hidden="true" />;
    case 'teacher-console':
      return <Presentation className="w-4 h-4" aria-hidden="true" />;
    case 'parent-portal':
      return <Users className="w-4 h-4" aria-hidden="true" />;
    case 'admin-profit':
      return <BarChart3 className="w-4 h-4" aria-hidden="true" />;
    case 'online-fees':
      return <QrCode className="w-4 h-4" aria-hidden="true" />;
    case 'video-live':
      return <Video className="w-4 h-4" aria-hidden="true" />;
    default:
      return <Bot className="w-4 h-4" aria-hidden="true" />;
  }
}

export function ProductsPage() {
  const [filter, setFilter] = useState<FilterCategory>('all');
  const visibleBands =
    filter === 'all'
      ? MODULE_BANDS
      : MODULE_BANDS.filter((b) => b.category === filter);

  return (
    <>
      {/* Hero */}
      <section className="bg-sys-surface-alt border-b border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin flex flex-col items-center text-center gap-gutter-md">
          <Badge variant="surface">ALL 7 CONNECTED MODULES</Badge>
          <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface max-w-3xl text-balance">
            7 modules. One connected coaching OS.
          </h1>
          <p className="font-body text-body-lg text-sys-on-surface-variant max-w-2xl text-pretty">
            Turn on only the modules your institute needs, and upgrade anytime as your student count grows.
          </p>

          {/* Filter Pills */}
          <div
            role="tablist"
            aria-label="Filter platform modules"
            className="flex flex-wrap items-center justify-center gap-gutter-sm pt-gutter-md"
          >
            {FILTERS.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(item.id)}
                  className={`px-gutter-lg py-2.5 min-h-[44px] rounded-full font-label text-label-md transition-colors duration-state-change ${
                    active
                      ? 'bg-sys-primary text-sys-on-primary'
                      : 'bg-sys-surface-card text-sys-on-surface border border-sys-outline-variant hover:border-sys-primary/50'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Module Bands */}
      <section id="module-bands" className="bg-sys-surface py-section-md">
        <div
          key={filter}
          className="animate-panel-in max-w-7xl mx-auto px-page-margin flex flex-col gap-section-md"
        >
          {visibleBands.map((band, idx) => {
            const reverse = idx % 2 === 1;
            return (
              <article
                key={band.id}
                id={band.id}
                className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg md:p-gutter-xl shadow-ambient"
              >
                <div
                  className={`lg:col-span-6 flex flex-col gap-gutter-md ${
                    reverse ? 'lg:order-2' : ''
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm ${band.badgeBg} ${band.badgeText}`}
                    >
                      <ModuleChipIcon id={band.id} />
                      {band.badge}
                    </span>
                    <span className="font-headline text-label-md text-sys-outline tabular-nums">
                      {band.number} / 07
                    </span>
                  </div>

                  <h2 className="font-headline text-headline-md md:text-headline-lg text-sys-on-surface text-balance">
                    {band.title}
                  </h2>
                  <p className="font-body text-body-md text-sys-on-surface-variant text-pretty">
                    {band.description}
                  </p>

                  <ul className="flex flex-col gap-gutter-sm pt-gutter-xs">
                    {band.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-gutter-sm">
                        <CheckCircle2
                          className="w-5 h-5 text-sys-primary shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span className="font-body text-body-md text-sys-on-surface">
                          {bullet}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-gutter-sm">
                    <Link
                      href={band.ctaTo}
                      className="inline-flex items-center justify-center px-gutter-lg py-2.5 min-h-[44px] rounded bg-sys-primary text-sys-on-primary hover:bg-sys-primary-hover active:scale-[0.98] transition-[color,background-color,border-color,transform] duration-state-change ease-state-change font-label text-label-lg"
                    >
                      {band.ctaLabel}
                    </Link>
                  </div>
                </div>

                <div
                  className={`lg:col-span-6 ${reverse ? 'lg:order-1' : ''}`}
                >
                  <div className="bg-sys-surface-alt border border-sys-outline-variant rounded-2xl p-gutter-xs">
                    <img
                      src={band.image}
                      alt={band.alt}
                      loading="lazy"
                      className="w-full rounded-xl object-cover aspect-[4/3] block"
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Platform & Security Specs */}
      <section
        id="security-specs"
        className="bg-sys-surface-alt border-t border-sys-outline-variant py-section-md"
      >
        <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <Badge variant="primary">ENTERPRISE FOUNDATIONS</Badge>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface">
              Platform &amp; Security Specs
            </h2>
            <p className="font-body text-body-md text-sys-on-surface-variant">
              Every institute runs in a strictly isolated multi-tenant environment with role-scoped permissions and automated daily backups.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            {[
              {
                icon: Database,
                title: 'PostgreSQL Row-Level Security',
                desc: 'Tenant ID isolation is enforced at the database layer so no institute can ever view another branch’s students, leads, or fees.',
              },
              {
                icon: Lock,
                title: '5-Role RBAC & Audited Logs',
                desc: 'Students, Parents, Teachers, Counsellors, and Owners see strictly authorized modules. Owner profit logs stay completely private.',
              },
              {
                icon: ShieldCheck,
                title: '99.9% Uptime & Exports',
                desc: 'TLS-encrypted custom subdomains, daily encrypted snapshots, and 1-click CSV exports of students, fees, and P&L reports.',
              },
            ].map((spec) => (
              <div
                key={spec.title}
                className="bg-sys-surface-card border border-sys-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-sm shadow-sm"
              >
                <div className="w-10 h-10 rounded-lg bg-sys-primary-container text-sys-on-primary-container flex items-center justify-center">
                  <spec.icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="font-headline text-headline-sm text-sys-on-surface">
                  {spec.title}
                </h3>
                <p className="font-body text-body-md text-sys-on-surface-variant">
                  {spec.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <FinalCtaBanner />
    </>
  );
}
