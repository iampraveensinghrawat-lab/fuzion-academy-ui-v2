'use client';

import {
  BookOpen,
  Building2,
  CheckCircle2,
  GraduationCap,
  Laptop,
  MessageSquare,
  MonitorPlay,
  Target,
} from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';
import { Reveal } from '@/components/marketing/ui/Reveal';

const INSTITUTE_TYPES = [
  {
    num: '01',
    tag: 'Fluency',
    icon: MessageSquare,
    colorClass: 'bg-sys-module-student text-sys-on-primary',
    checkColorClass: 'text-sys-module-student',
    title: 'Spoken English & IELTS Institutes',
    bullets: [
      '200+ interactive fluency games',
      'CEFR A1–C1 level test lead capture',
      'Speaking & daily practice streaks',
      '3/6/12-month branded certificates',
    ],
  },
  {
    num: '02',
    tag: 'K–12',
    icon: BookOpen,
    colorClass: 'bg-sys-module-teacher text-sys-on-primary',
    checkColorClass: 'text-sys-module-teacher',
    title: 'Academic Tuition Centers (Class 6–12)',
    bullets: [
      'Batch-wise attendance tracking',
      'Parent portal with 5-day fee alerts',
      'Recorded revision lectures library',
      'Homework & quiz tracking',
    ],
  },
  {
    num: '03',
    tag: 'Test Prep',
    icon: Target,
    colorClass: 'bg-sys-module-admin text-sys-on-primary',
    checkColorClass: 'text-sys-module-admin',
    title: 'Competitive Exam Coaching (JEE / NEET / SSC)',
    bullets: [
      'Timed mock quizzes & strict leaderboards',
      'Organized PDF study library',
      'Missed-class catch-up timeline',
      'Anti-leak moving student watermark',
    ],
  },
  {
    num: '04',
    tag: 'Skills',
    icon: Laptop,
    colorClass: 'bg-sys-module-classes text-sys-on-primary',
    checkColorClass: 'text-sys-module-classes',
    title: 'Computer & Skill Training Institutes',
    bullets: [
      'Fee installments & sequential PDF receipts',
      'Expense & net profit tracking per month',
      'Custom completion certificates',
      'Owner signature & approval lock',
    ],
  },
  {
    num: '05',
    tag: 'Enterprise',
    icon: Building2,
    colorClass: 'bg-sys-module-parent text-sys-on-primary',
    checkColorClass: 'text-sys-module-parent',
    title: 'Multi-Branch Coaching Franchises',
    bullets: [
      'Separate white-labeled subdomains per branch',
      'Isolated student & teacher IDs (WA-STU_101, ISP-STU_101)',
      'Centralized oversight across centers',
      'Per-branch module & feature flags',
    ],
  },
  {
    num: '06',
    tag: 'Solo / Hybrid',
    icon: MonitorPlay,
    colorClass: 'bg-sys-module-fees text-sys-on-warning',
    checkColorClass: 'text-sys-warning',
    title: 'Independent & Hybrid Tutors',
    bullets: [
      'Instant own-brand website in 24 hours',
      'Live Zoom & Google Meet class links',
      'Direct UPI QR fee collection (0% fee)',
      '1-tap WhatsApp updates to parents',
    ],
  },
];

const HYBRID_STEPS = [
  {
    num: '01',
    title: 'Capture Enquiries via Free Level Test & CRM',
    desc: 'Prospects take your white-labeled placement test or submit an enquiry, enter your counsellor pipeline, and convert to enrolled student IDs in one click.',
  },
  {
    num: '02',
    title: 'Teach Live (Offline/Zoom/Meet) & Upload Replays',
    desc: 'Run in-person or live online classes, assign 200+ interactive games, and publish watermarked YouTube or Drive replays for absent students.',
  },
  {
    num: '03',
    title: 'Track Attendance, Collect UPI Fees & Measure Real Profit',
    desc: 'Send 5-day fee reminders to parents, collect 0% commission UPI payments with instant PDF receipts, and monitor true monthly net profit.',
  },
];

export function InstitutesPage() {
  return (
    <>
      <section className="bg-sys-surface-alt border-b border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin text-center flex flex-col items-center gap-gutter-md">
          <Badge variant="surface">
            <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
            SOLUTIONS BY INSTITUTE
          </Badge>
          <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface max-w-3xl text-balance">
            One platform. Tailored to how you teach.
          </h1>
          <p className="font-body text-body-lg text-sys-on-surface-variant max-w-2xl text-pretty">
            Whether you run a single Spoken English classroom or a 5-branch coaching brand, Shine Your Skill adapts to your batches, workflows, and brand.
          </p>
        </div>
      </section>

      <section className="bg-sys-surface py-section-md">
        <Reveal className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch">
          {INSTITUTE_TYPES.map((inst) => (
            <article
              key={inst.title}
              className="group bg-sys-surface-card border border-sys-outline-variant hover:border-sys-outline/40 rounded-2xl p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm hover:shadow-ambient transition-colors duration-state-change h-full"
            >
              <div className="flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${inst.colorClass}`}
                  >
                    <inst.icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="flex items-center gap-gutter-xs">
                    <span className="font-label text-label-sm px-2.5 py-1 rounded-full bg-sys-surface-alt border border-sys-outline-variant text-sys-on-surface-variant">
                      {inst.tag}
                    </span>
                    <span className="font-display text-title-md text-sys-outline-variant group-hover:text-sys-primary transition-colors tabular-nums">
                      {inst.num}
                    </span>
                  </div>
                </div>

                <h2 className="font-headline text-headline-sm text-sys-on-surface text-balance pb-gutter-sm border-b border-sys-outline-variant/70">
                  {inst.title}
                </h2>

                <ul className="flex flex-col gap-gutter-sm">
                  {inst.bullets.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 mt-1 ${inst.checkColorClass}`}
                        aria-hidden="true"
                      />
                      <span className="font-body text-body-md text-sys-on-surface-variant">
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-gutter-sm border-t border-sys-outline-variant/70 flex items-center justify-between">
                <a
                  href="#hybrid-workflow"
                  className="inline-flex items-center gap-1 font-label text-label-md text-sys-primary hover:text-sys-primary-hover hover:underline transition-colors"
                >
                  See workflow →
                </a>
                <span className="font-body text-body-sm text-sys-outline tabular-nums">
                  4 key tools
                </span>
              </div>
            </article>
          ))}
        </Reveal>
      </section>

      <section
        id="hybrid-workflow"
        className="bg-sys-surface-alt border-t border-sys-outline-variant py-section-md"
      >
        <Reveal className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="text-center max-w-2xl mx-auto flex flex-col items-center gap-gutter-sm">
            <Badge variant="primary">HYBRID WORKFLOW</Badge>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface">
              How hybrid learning works
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            {HYBRID_STEPS.map((step) => (
              <div
                key={step.num}
                className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg flex flex-col gap-gutter-sm shadow-sm"
              >
                <span className="font-headline text-headline-lg text-sys-primary/25 tabular-nums leading-none">
                  {step.num}
                </span>
                <h3 className="font-headline text-headline-sm text-sys-on-surface">
                  {step.title}
                </h3>
                <p className="font-body text-body-md text-sys-on-surface-variant">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      <FinalCtaBanner
        title="See how Shine Your Skill fits your institute."
        subtitle="Book a quick 15-minute walkthrough configured around your batches and workflows."
      />
    </>
  );
}
