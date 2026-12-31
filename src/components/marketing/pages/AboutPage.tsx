'use client';

import Link from 'next/link';
import {
  BarChart3,
  CheckSquare,
  Gamepad2,
  Globe,
  Mail,
  MapPin,
  MessageSquare,
  Palette,
  Phone,
  PlayCircle,
  QrCode,
  ReceiptText,
} from 'lucide-react';
import { Reveal } from '@/components/marketing/ui/Reveal';

export function AboutPage() {
  return (
    <>
      {/* 1. HERO SECTION */}
      <section className="bg-sys-surface pt-section-md pb-section-sm">
        <div className="max-w-4xl mx-auto px-page-margin text-center flex flex-col items-center gap-gutter-md">
          <span className="font-label text-label-sm px-3 py-1 rounded-full bg-sys-primary-container text-sys-on-primary-container">
            ABOUT SHINE YOUR SKILL
          </span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-sys-on-surface text-balance">
            Built inside a real coaching institute.{' '}
            <span className="text-sys-primary">So you can teach, not chase registers.</span>
          </h1>
          <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty max-w-3xl">
            Shine Your Skill is an Online Learning ERP &amp; LMS designed around how Indian coaching centers actually run, connecting students, teachers, parents, admins, and counsellors under your own brand logo.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-gutter-sm pt-gutter-xs">
            <Link
              href="/demo"
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 min-h-[44px] rounded bg-sys-primary text-sys-on-primary hover:bg-sys-primary-hover active:scale-[0.98] transition-[color,background-color,border-color,transform] duration-state-change ease-state-change font-label text-label-lg"
            >
              Book a Free Demo
            </Link>
            <Link
              href="/products"
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 min-h-[44px] rounded border border-sys-outline-variant bg-sys-surface-card text-sys-on-surface hover:bg-sys-surface-alt active:scale-[0.98] transition-[color,background-color,border-color,transform] duration-state-change ease-state-change font-label text-label-lg"
            >
              Explore the 5 Portals →
            </Link>
          </div>
        </div>
      </section>

      {/* 2. OUR STORY: WHY WE BUILT THIS */}
      <section className="bg-sys-surface-alt py-section-md border-y border-sys-outline-variant">
        <Reveal className="max-w-7xl mx-auto px-page-margin sm:px-8 lg:px-12 flex flex-col gap-gutter-xl">
          {/* Top Split: Narrative + Flagship Campus Photo */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 flex flex-col gap-gutter-md">
              <span className="font-label text-label-sm text-sys-primary">
                OUR STORY: WHY WE BUILT THIS
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface text-balance">
                Born on the other side of the desk at Fuzion Academy, Ghaziabad.
              </h2>
              <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty">
                Most education software is designed in conference rooms by people who have never managed a packed evening batch, hunted for a torn fee receipt at 10 PM, or replied to fourteen &ldquo;Sir, aaj class hai kya?&rdquo; messages on WhatsApp.
              </p>
              <p className="font-body text-body-md text-sys-on-surface-variant text-pretty">
                Shine Your Skill started inside Fuzion Academy in Pratap Vihar, Ghaziabad. We tried piecing together spreadsheets, WhatsApp groups, generic meeting links, and separate billing apps. Nothing talked to each other, so we built one system from scratch for our own classrooms. Later we opened it so any coaching institute can launch under its own logo, colors, and subdomain.
              </p>
            </div>

            <div className="lg:col-span-6 flex flex-col">
              <div className="rounded-2xl overflow-hidden border border-sys-outline-variant bg-sys-surface-card shadow-sm">
                <img
                  src="/marketing/uploads/_dsc4916-0a7cc6.jpg"
                  alt="Inside Fuzion Academy in Pratap Vihar, Ghaziabad"
                  loading="lazy"
                  decoding="async"
                  className="w-full aspect-video object-cover object-center block"
                />
                <div className="p-gutter-lg flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-sys-primary">
                    Our main campus
                  </span>
                  <h3 className="font-headline text-title-lg text-sys-on-surface">
                    Fuzion Academy, Ghaziabad
                  </h3>
                  <p className="font-body text-body-sm text-sys-on-surface-variant">
                    Sector-11, Pratap Vihar, Ghaziabad, where we test every new module in live classrooms with real students, parents, and faculty before partner institutes get it.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Grid: The Exact Daily Struggles */}
          <div className="flex flex-col gap-gutter-md pt-gutter-sm border-t border-sys-outline-variant">
            <span className="font-label text-label-md text-sys-on-surface-variant">
              Like thousands of coaching owners across India, we knew the exact daily struggle:
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
              <div className="flex items-start gap-gutter-sm p-gutter-md rounded-xl bg-sys-surface-card border border-sys-outline-variant">
                <CheckSquare className="w-5 h-5 text-sys-primary shrink-0 mt-0.5" aria-hidden="true" />
                <span className="font-body text-body-md text-sys-on-surface">
                  Attendance marked in paper registers that stopped matching fee diaries by month three.
                </span>
              </div>
              <div className="flex items-start gap-gutter-sm p-gutter-md rounded-xl bg-sys-surface-card border border-sys-outline-variant">
                <ReceiptText className="w-5 h-5 text-sys-primary shrink-0 mt-0.5" aria-hidden="true" />
                <span className="font-body text-body-md text-sys-on-surface">
                  Parents asking for payment proofs while expenses (rent, faculty salaries, electricity, and ads) stayed mixed in one notebook.
                </span>
              </div>
              <div className="flex items-start gap-gutter-sm p-gutter-md rounded-xl bg-sys-surface-card border border-sys-outline-variant">
                <PlayCircle className="w-5 h-5 text-sys-primary shrink-0 mt-0.5" aria-hidden="true" />
                <span className="font-body text-body-md text-sys-on-surface">
                  Absent students falling behind because there was no clean way to catch up on missed classes.
                </span>
              </div>
              <div className="flex items-start gap-gutter-sm p-gutter-md rounded-xl bg-sys-surface-card border border-sys-outline-variant">
                <Gamepad2 className="w-5 h-5 text-sys-primary shrink-0 mt-0.5" aria-hidden="true" />
                <span className="font-body text-body-md text-sys-on-surface">
                  Students losing speaking momentum the moment they walked out of the classroom.
                </span>
              </div>
              <div className="flex items-start gap-gutter-sm p-gutter-md rounded-xl bg-sys-surface-card border border-sys-outline-variant md:col-span-2 lg:col-span-2">
                <MessageSquare className="w-5 h-5 text-sys-primary shrink-0 mt-0.5" aria-hidden="true" />
                <span className="font-body text-body-md text-sys-on-surface">
                  Admission enquiries disappearing inside WhatsApp chats before anyone could follow up, costing batches real enrolments every week.
                </span>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 3. WHAT WE BELIEVE (4 PILLARS) */}
      <section className="bg-sys-surface py-section-md">
        <Reveal className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
            <div className="max-w-2xl flex flex-col gap-gutter-xs items-start">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-sys-primary-container text-sys-on-primary-container font-label text-label-sm">
                WHAT WE BELIEVE
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface text-balance">
                Four principles that shape every feature we ship.
              </h2>
            </div>
            <span className="font-label text-label-sm text-sys-outline tabular-nums shrink-0">
              01 — 04 · CORE PRINCIPLES
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            {/* Pillar 1 */}
            <div className="group rounded-2xl border border-sys-outline-variant hover:border-sys-outline/40 bg-sys-surface-card p-gutter-xl shadow-sm hover:shadow-ambient transition-colors duration-state-change flex flex-col gap-gutter-md h-full">
              <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-sys-outline-variant/70">
                <span className="font-display text-headline-lg text-sys-outline-variant group-hover:text-sys-primary transition-colors tabular-nums leading-none">
                  01
                </span>
                <div className="w-10 h-10 rounded-lg bg-sys-primary-container text-sys-on-primary-container flex items-center justify-center shrink-0">
                  <Palette className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-headline text-headline-sm text-sys-on-surface text-balance">
                  1. Your institute should look like your brand, not ours.
                </h3>
                <p className="font-body text-body-md text-sys-on-surface-variant text-pretty leading-relaxed">
                  Students and parents chose to trust you. Every coaching center on Shine Your Skill runs with its own logo, exact color palette, custom subdomain, branded certificates, and sequential PDF fee receipts. Strict database-level isolation keeps every academy separate.
                </p>
              </div>
            </div>

            {/* Pillar 2 */}
            <div className="group rounded-2xl border border-sys-outline-variant hover:border-sys-outline/40 bg-sys-surface-card p-gutter-xl shadow-sm hover:shadow-ambient transition-colors duration-state-change flex flex-col gap-gutter-md h-full">
              <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-sys-outline-variant/70">
                <span className="font-display text-headline-lg text-sys-outline-variant group-hover:text-sys-primary transition-colors tabular-nums leading-none">
                  02
                </span>
                <div className="w-10 h-10 rounded-lg bg-sys-module-fees/20 text-sys-on-surface flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-headline text-headline-sm text-sys-on-surface text-balance">
                  2. Zero commission should mean zero commission.
                </h3>
                <p className="font-body text-body-md text-sys-on-surface-variant text-pretty leading-relaxed">
                  Your hard-earned fees belong in your bank account. Parents pay directly to your institute&apos;s own UPI / QR code, your team verifies the UTR inside the dashboard, and the system generates a clean numbered PDF receipt without deducting a percentage on each transaction.
                </p>
              </div>
            </div>

            {/* Pillar 3 */}
            <div className="group rounded-2xl border border-sys-outline-variant hover:border-sys-outline/40 bg-sys-surface-card p-gutter-xl shadow-sm hover:shadow-ambient transition-colors duration-state-change flex flex-col gap-gutter-md h-full">
              <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-sys-outline-variant/70">
                <span className="font-display text-headline-lg text-sys-outline-variant group-hover:text-sys-primary transition-colors tabular-nums leading-none">
                  03
                </span>
                <div className="w-10 h-10 rounded-lg bg-sys-module-teacher/15 text-sys-module-teacher flex items-center justify-center shrink-0">
                  <Gamepad2 className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-headline text-headline-sm text-sys-on-surface text-balance">
                  3. Engagement shouldn&apos;t require two hours of teacher prep.
                </h3>
                <p className="font-body text-body-md text-sys-on-surface-variant text-pretty leading-relaxed">
                  A great classroom needs energy, not burnout. With 200+ interactive speaking games and 120+ study PDFs, teachers walk in ready to run live activities. Students keep practicing English at home for XP, streaks, and leaderboard spots.
                </p>
              </div>
            </div>

            {/* Pillar 4 */}
            <div className="group rounded-2xl border border-sys-outline-variant hover:border-sys-outline/40 bg-sys-surface-card p-gutter-xl shadow-sm hover:shadow-ambient transition-colors duration-state-change flex flex-col gap-gutter-md h-full">
              <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-sys-outline-variant/70">
                <span className="font-display text-headline-lg text-sys-outline-variant group-hover:text-sys-primary transition-colors tabular-nums leading-none">
                  04
                </span>
                <div className="w-10 h-10 rounded-lg bg-sys-module-admin/15 text-sys-module-admin flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-headline text-headline-sm text-sys-on-surface text-balance">
                  4. Owners deserve profit clarity, not just collection totals.
                </h3>
                <p className="font-body text-body-md text-sys-on-surface-variant text-pretty leading-relaxed">
                  Knowing how much fee came in is only half the story. Our Admin-Only Expense &amp; Profit Tracker puts verified fee collections next to rent, salaries, utilities, and recurring bills, so you always know your real monthly net profit and margin.
                </p>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 4. FIVE DEDICATED WORKSPACES */}
      <section className="bg-sys-surface-alt py-section-md border-y border-sys-outline-variant">
        <Reveal className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-xs">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-sys-primary-container text-sys-on-primary-container font-label text-label-sm">
              5 DEDICATED WORKSPACES
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface">
              Five dedicated portals, built for each role.
            </h2>
            <p className="font-body text-body-md text-sys-on-surface-variant">
              Instead of putting everyone into one cluttered dashboard, each role gets a workspace built for their own job.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
            {/* Student Portal */}
            <div className="bg-sys-surface-card border border-sys-outline-variant hover:border-sys-outline/40 transition-colors duration-state-change rounded-2xl p-gutter-lg flex flex-col gap-gutter-xs shadow-sm">
              <span className="inline-flex items-center gap-2 font-label text-label-sm text-sys-on-surface-variant">
                <span className="w-2 h-2 rounded-full bg-sys-module-student" aria-hidden="true" />
                Learners
              </span>
              <h3 className="font-headline text-headline-sm text-sys-on-surface">
                Student Portal
              </h3>
              <p className="font-body text-body-md text-sys-on-surface-variant">
                200+ interactive speaking games, 120+ PDFs, XP &amp; streaks, isolated leaderboard, recorded catch-up classes with watermark, attendance &amp; duration-locked certificates.
              </p>
            </div>

            {/* Teacher Portal */}
            <div className="bg-sys-surface-card border border-sys-outline-variant hover:border-sys-outline/40 transition-colors duration-state-change rounded-2xl p-gutter-lg flex flex-col gap-gutter-xs shadow-sm">
              <span className="inline-flex items-center gap-2 font-label text-label-sm text-sys-on-surface-variant">
                <span className="w-2 h-2 rounded-full bg-sys-module-teacher" aria-hidden="true" />
                Faculty
              </span>
              <h3 className="font-headline text-headline-sm text-sys-on-surface">
                Teacher Portal
              </h3>
              <p className="font-body text-body-md text-sys-on-surface-variant">
                Zero-prep live classroom games, fast attendance, homework &amp; quizzes, batch schedules, recorded lecture uploads, and certificate release approvals.
              </p>
            </div>

            {/* Parent Portal */}
            <div className="bg-sys-surface-card border border-sys-outline-variant hover:border-sys-outline/40 transition-colors duration-state-change rounded-2xl p-gutter-lg flex flex-col gap-gutter-xs shadow-sm">
              <span className="inline-flex items-center gap-2 font-label text-label-sm text-sys-on-surface-variant">
                <span className="w-2 h-2 rounded-full bg-sys-module-parent" aria-hidden="true" />
                Families
              </span>
              <h3 className="font-headline text-headline-sm text-sys-on-surface">
                Parent Portal
              </h3>
              <p className="font-body text-body-md text-sys-on-surface-variant">
                Read-only child progress, attendance warnings, 5-day early fee due alerts, direct UPI / QR payments, and downloadable PDF receipts.
              </p>
            </div>

            {/* Admin Portal */}
            <div className="bg-sys-surface-card border border-sys-outline-variant hover:border-sys-outline/40 transition-colors duration-state-change rounded-2xl p-gutter-lg flex flex-col gap-gutter-xs shadow-sm">
              <span className="inline-flex items-center gap-2 font-label text-label-sm text-sys-on-surface-variant">
                <span className="w-2 h-2 rounded-full bg-sys-module-admin" aria-hidden="true" />
                Institute Owners
              </span>
              <h3 className="font-headline text-headline-sm text-sys-on-surface">
                Admin Portal
              </h3>
              <p className="font-body text-body-md text-sys-on-surface-variant">
                Complete control of batches, branding studio, UTR fee verification, Admin-only Expense &amp; Profit Tracker (P&amp;L + CSV export), promo cards &amp; staff approvals.
              </p>
            </div>

            {/* Counsellor Portal */}
            <div className="bg-sys-surface-card border border-sys-outline-variant hover:border-sys-outline/40 transition-colors duration-state-change rounded-2xl p-gutter-lg flex flex-col gap-gutter-xs shadow-sm">
              <span className="inline-flex items-center gap-2 font-label text-label-sm text-sys-on-surface-variant">
                <span className="w-2 h-2 rounded-full bg-sys-module-crm" aria-hidden="true" />
                Admissions Team
              </span>
              <h3 className="font-headline text-headline-sm text-sys-on-surface">
                Counsellor Portal
              </h3>
              <p className="font-body text-body-md text-sys-on-surface-variant">
                Lead capture from your branded Free CEFR Level Test, structured follow-up pipeline, 1-tap WhatsApp messaging &amp; fast enrolment, kept separate from owner finance.
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 5. HOW WE WORK WITH EVERY NEW COACHING OWNER */}
      <section className="bg-sys-surface py-section-md">
        <Reveal className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-sys-primary">
              HOW WE PARTNER WITH YOU
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface text-balance">
              We don&apos;t drop a confusing login link and leave you to figure it out.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            <div className="rounded-xl border border-sys-outline-variant bg-sys-surface-card p-gutter-xl flex flex-col gap-gutter-sm">
              <span className="font-label text-label-sm text-sys-primary">
                STEP 01
              </span>
              <h3 className="font-headline text-title-lg text-sys-on-surface">
                We listen first
              </h3>
              <p className="font-body text-body-md text-sys-on-surface-variant text-pretty">
                On a free 15-minute walkthrough, we learn how your batches, fees, attendance, and enquiries work today.
              </p>
            </div>

            <div className="rounded-xl border border-sys-outline-variant bg-sys-surface-card p-gutter-xl flex flex-col gap-gutter-sm">
              <span className="font-label text-label-sm text-sys-primary">
                STEP 02
              </span>
              <h3 className="font-headline text-title-lg text-sys-on-surface">
                We set up your branded campus
              </h3>
              <p className="font-body text-body-md text-sys-on-surface-variant text-pretty">
                Your logo, colors, subdomain, dynamic student/teacher ID prefixes, and UPI QR are configured cleanly in an isolated workspace.
              </p>
            </div>

            <div className="rounded-xl border border-sys-outline-variant bg-sys-surface-card p-gutter-xl flex flex-col gap-gutter-sm">
              <span className="font-label text-label-sm text-sys-primary">
                STEP 03
              </span>
              <h3 className="font-headline text-title-lg text-sys-on-surface">
                You stay in control
              </h3>
              <p className="font-body text-body-md text-sys-on-surface-variant text-pretty">
                As your institute grows from one classroom to multiple branches, you add batches, toggle modules, and track real net profit from one calm dashboard.
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 6. LEADERSHIP & HEADQUARTERS */}
      <section className="bg-sys-surface-alt py-section-md border-y border-sys-outline-variant">
        <Reveal className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-gutter-md items-center">
            <div className="rounded-2xl overflow-hidden border border-sys-outline-variant bg-sys-surface-card shadow-sm">
              <img
                src="/marketing/images/founder_portrait_clean.jpg"
                alt="Shine Your Skill leadership portrait"
                loading="lazy"
                decoding="async"
                className="w-full aspect-[3/4] object-cover object-top block"
              />
            </div>
            <div className="rounded-2xl overflow-hidden border border-sys-outline-variant bg-sys-surface-card shadow-sm">
              <img
                src="/marketing/uploads/_dsc4920-8ad98a.jpg"
                alt="Shine Your Skill team at Fuzion Academy"
                loading="lazy"
                decoding="async"
                className="w-full aspect-[3/4] object-cover object-top block"
              />
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-gutter-md">
            <span className="font-label text-label-sm text-sys-primary">
              LEADERSHIP &amp; FOUNDING TEAM
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface text-balance">
              Built by educators who still run live batches every week.
            </h2>
            <blockquote className="font-body text-body-lg text-sys-on-surface text-pretty border-l-4 border-sys-primary pl-gutter-md">
              &ldquo;After years of teaching Spoken English and running batches in Ghaziabad, we built Shine Your Skill so coaching owners could spend their energy shaping students instead of drowning in paperwork.&rdquo;
            </blockquote>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-sm">
              <div className="rounded-xl border border-sys-outline-variant bg-sys-surface-card p-gutter-md flex items-start gap-gutter-sm">
                <MapPin className="w-5 h-5 text-sys-primary shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col">
                  <span className="font-label text-label-sm text-sys-on-surface-variant">
                    Headquarters
                  </span>
                  <span className="font-body text-body-md text-sys-on-surface">
                    Sector-11, Pratap Vihar, Ghaziabad, Uttar Pradesh
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-sys-outline-variant bg-sys-surface-card p-gutter-md flex items-start gap-gutter-sm">
                <Phone className="w-5 h-5 text-sys-primary shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col">
                  <span className="font-label text-label-sm text-sys-on-surface-variant">
                    WhatsApp / Demo Desk
                  </span>
                  <span className="font-body text-body-md text-sys-on-surface">
                    +91 95827 74387
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-sys-outline-variant bg-sys-surface-card p-gutter-md flex items-start gap-gutter-sm">
                <Mail className="w-5 h-5 text-sys-primary shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col">
                  <span className="font-label text-label-sm text-sys-on-surface-variant">
                    Support Email
                  </span>
                  <span className="font-body text-body-md text-sys-on-surface">
                    hello@shineyourskill.com
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-sys-outline-variant bg-sys-surface-card p-gutter-md flex items-start gap-gutter-sm">
                <Globe className="w-5 h-5 text-sys-primary shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col">
                  <span className="font-label text-label-sm text-sys-on-surface-variant">
                    Website
                  </span>
                  <span className="font-body text-body-md text-sys-on-surface">
                    shineyourskill.com
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 7. CLOSING CTA SECTION */}
      <section className="bg-sys-surface py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin">
          <div className="rounded-2xl bg-sys-primary text-sys-on-primary px-gutter-xl py-section-md text-center flex flex-col items-center gap-gutter-md">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-primary text-balance max-w-3xl">
              Ready to put your coaching institute on one calm, own-brand system?
            </h2>
            <p className="font-body text-body-lg text-sys-on-primary text-pretty max-w-2xl">
              Book a free 15-minute walkthrough and see all 5 portals running under your institute&apos;s name and logo.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-gutter-sm pt-gutter-xs">
              <Link
                href="/demo"
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-3.5 min-h-[44px] rounded bg-sys-surface-card text-sys-primary hover:bg-sys-surface-alt active:scale-[0.98] transition-[color,background-color,border-color,transform] duration-state-change ease-state-change font-label text-label-lg"
              >
                Book a Free Demo
              </Link>
              <Link
                href="/customers"
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-3.5 min-h-[44px] rounded border border-sys-on-primary text-sys-on-primary hover:bg-sys-primary-hover active:scale-[0.98] transition-[color,background-color,border-color,transform] duration-state-change ease-state-change font-label text-label-lg"
              >
                View Pricing
              </Link>
              <Link
                href="/level-test"
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-3.5 min-h-[44px] rounded border border-sys-on-primary text-sys-on-primary hover:bg-sys-primary-hover active:scale-[0.98] transition-[color,background-color,border-color,transform] duration-state-change ease-state-change font-label text-label-lg"
              >
                Try Free CEFR Level Test
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
