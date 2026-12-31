'use client';

import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';
import { Reveal } from '@/components/marketing/ui/Reveal';

const WITHOUT_LIST = [
  "2%–3% lost on every fee payment to third-party payment gateways",
  'Parents calling or texting daily to ask about attendance and homework',
  'Paper fee diaries and Excel sheets with no monthly net-profit clarity',
  "Generic third-party app showing another brand's logo to your students",
];

const WITH_LIST = [
  '0% commission direct UPI QR payments with instant sequential PDF receipts',
  'Real-time Parent Portal with attendance, teacher remarks, and 5-day fee alerts',
  'Admin Profit Tracker calculating fees collected minus rent, salaries, and expenses',
  '100% white-labeled portal on your own subdomain with your logo and brand colors',
];

const LAUNCH_STEPS = [
  {
    step: 'STEP 01',
    title: 'Brand & Subdomain Setup',
    desc: 'Upload your logo, pick your brand colors, and connect your institute subdomain and UPI QR.',
  },
  {
    step: 'STEP 02',
    title: 'Batch & Student Import',
    desc: 'Import existing students and teachers from Excel in one click with isolated branch IDs.',
  },
  {
    step: 'STEP 03',
    title: 'Go Live to Parents & Students',
    desc: 'Send welcome WhatsApp links so students play 200+ games and parents view attendance immediately.',
  },
];

function fmtINR(num: number) {
  return '₹' + Math.round(num).toLocaleString('en-IN');
}

export function WhyShineYourSkillPage() {
  const [students, setStudents] = useState(250);
  const [monthlyFee, setMonthlyFee] = useState(2000);

  const annualVolume = students * monthlyFee * 12;
  const annualSavings = Math.round(annualVolume * 0.0236);

  return (
    <>
      {/* Hero + Problem to Solution Diorama */}
      <section className="bg-sys-surface py-section-md border-b border-sys-outline-variant">
        <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="text-center max-w-3xl mx-auto flex flex-col items-center gap-gutter-md">
            <span className="font-label text-label-sm text-sys-primary">
              WHY SHINE YOUR SKILL
            </span>
            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-sys-on-surface text-balance">
              From scattered registers to one calm operating system.
            </h1>
            <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty max-w-prose">
              Coaching owners spend 14+ hours a week chasing fee screenshots on WhatsApp, updating Excel sheets, and juggling Zoom links. Shine Your Skill replaces every disconnected tool in 24 hours.
            </p>
          </div>

          <div className="w-full bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-md shadow-sm">
            <img
              src="/marketing/images/problem_solution_diorama.jpg"
              alt="Isometric diorama showing paper registers transforming into connected portals"
              decoding="async"
              className="w-full rounded-xl object-cover max-h-[480px] block"
            />
          </div>
        </div>
      </section>

      {/* Side-by-Side Comparison */}
      <section className="bg-sys-surface-alt py-section-md border-b border-sys-outline-variant">
        <Reveal className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="text-center max-w-2xl mx-auto flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-sys-primary">
              BEFORE &amp; AFTER
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface-alt text-balance">
              See what changes on day one.
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-stretch">
            <article className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xl flex flex-col gap-gutter-lg h-full">
              <div className="flex items-center justify-between gap-gutter-sm pb-gutter-md border-b border-sys-outline-variant">
                <h3 className="font-headline text-headline-md text-sys-on-surface-card">
                  Without Shine Your Skill
                </h3>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sys-surface-alt border border-sys-outline-variant font-label text-label-sm text-sys-on-surface-variant shrink-0">
                  <span className="w-2 h-2 rounded-full bg-sys-error" />
                  Manual Chaos
                </span>
              </div>
              <ul className="flex flex-col gap-gutter-md">
                {WITHOUT_LIST.map((item) => (
                  <li key={item} className="flex items-start gap-gutter-sm">
                    <XCircle
                      className="w-5 h-5 text-sys-error shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="font-body text-body-md text-sys-on-surface-variant">
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
            </article>

            <article className="bg-sys-surface-card border border-sys-primary rounded-2xl p-gutter-xl flex flex-col gap-gutter-lg h-full shadow-sm">
              <div className="flex items-center justify-between gap-gutter-sm pb-gutter-md border-b border-sys-outline-variant">
                <h3 className="font-headline text-headline-md text-sys-on-surface-card">
                  With Shine Your Skill
                </h3>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sys-primary-container font-label text-label-sm text-sys-on-primary-container shrink-0">
                  <span className="w-2 h-2 rounded-full bg-sys-primary" />
                  Connected ERP
                </span>
              </div>
              <ul className="flex flex-col gap-gutter-md">
                {WITH_LIST.map((item) => (
                  <li key={item} className="flex items-start gap-gutter-sm">
                    <CheckCircle2
                      className="w-5 h-5 text-sys-primary shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="font-body text-body-md text-sys-on-surface">
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </Reveal>
      </section>

      {/* Interactive Commission Savings Calculator */}
      <section className="bg-sys-surface py-section-md border-b border-sys-outline-variant">
        <Reveal className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          <div className="lg:col-span-6 flex flex-col gap-gutter-md">
            <Badge variant="surface">0% COMMISSION CALCULATOR</Badge>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface text-balance">
              Calculate how much you save every year.
            </h2>
            <p className="font-body text-body-md text-sys-on-surface-variant text-pretty">
              Standard payment gateways charge 2.36% (including GST) per transaction. With direct UPI QR collection, every rupee lands straight in your institute&apos;s bank account.
            </p>
            <div className="bg-sys-surface-card border border-sys-outline-variant rounded-xl p-gutter-xs shadow-sm hidden lg:block">
              <img
                src="/marketing/images/room_admin_portal.jpg"
                alt="Admin Portal profit tracking preview"
                loading="lazy"
                className="w-full rounded-lg object-cover aspect-[16/9] block"
              />
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xl shadow-ambient flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="calc-students"
                    className="font-label text-label-md text-sys-on-surface"
                  >
                    Active Students
                  </label>
                  <span
                    id="calc-students-val"
                    className="font-headline text-title-lg text-sys-primary tabular-nums"
                  >
                    {students}
                  </span>
                </div>
                <input
                  id="calc-students"
                  type="range"
                  min={25}
                  max={2000}
                  step={25}
                  value={students}
                  onChange={(e) => setStudents(Number(e.target.value))}
                  className="sys-range w-full h-2 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between font-body text-body-sm text-sys-on-surface-variant">
                  <span>25</span>
                  <span>2,000</span>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="calc-fee"
                    className="font-label text-label-md text-sys-on-surface"
                  >
                    Average Monthly Fee
                  </label>
                  <span
                    id="calc-fee-val"
                    className="font-headline text-title-lg text-sys-primary tabular-nums"
                  >
                    {fmtINR(monthlyFee)}
                  </span>
                </div>
                <input
                  id="calc-fee"
                  type="range"
                  min={500}
                  max={15000}
                  step={250}
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(Number(e.target.value))}
                  className="sys-range w-full h-2 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between font-body text-body-sm text-sys-on-surface-variant">
                  <span>₹500</span>
                  <span>₹15,000</span>
                </div>
              </div>

              <div className="border-t border-sys-outline-variant pt-gutter-lg grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="bg-sys-surface-alt border border-sys-outline-variant rounded-xl p-gutter-md flex flex-col gap-1">
                  <span className="font-label text-label-sm text-sys-on-surface-variant">
                    Annual Fee Volume
                  </span>
                  <span
                    id="calc-volume"
                    className="font-headline text-headline-md text-sys-on-surface tabular-nums"
                  >
                    {fmtINR(annualVolume)}
                  </span>
                </div>
                <div className="bg-sys-primary-container border border-sys-primary/25 rounded-xl p-gutter-md flex flex-col gap-1">
                  <span className="font-label text-label-sm text-sys-on-primary-container">
                    Annual Gateway Fees Saved
                  </span>
                  <span
                    id="calc-savings"
                    className="font-headline text-headline-md text-sys-on-primary-container tabular-nums"
                  >
                    {fmtINR(annualSavings)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 24-Hour Launch */}
      <section className="bg-sys-surface-alt py-section-md border-b border-sys-outline-variant">
        <Reveal className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="text-center max-w-2xl mx-auto flex flex-col items-center gap-gutter-sm">
            <Badge variant="primary">FAST ONBOARDING</Badge>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface">
              Live on your own domain in one day.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            {LAUNCH_STEPS.map((s) => (
              <div
                key={s.step}
                className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg flex flex-col gap-gutter-sm shadow-sm"
              >
                <span className="font-label text-label-sm text-sys-primary">
                  {s.step}
                </span>
                <h3 className="font-headline text-headline-sm text-sys-on-surface">
                  {s.title}
                </h3>
                <p className="font-body text-body-md text-sys-on-surface-variant">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      <FinalCtaBanner
        title="Ready to see your institute on Shine Your Skill?"
        subtitle="Book a 15-minute walkthrough and we'll configure a live preview with your own logo."
      />
    </>
  );
}
