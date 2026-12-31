'use client';

import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';
import { Button } from '@/components/marketing/ui/Button';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';
import { Reveal } from '@/components/marketing/ui/Reveal';

const PLANS = [
  {
    name: 'Starter',
    tagline: 'For solo tutors and home batches up to 100 active students.',
    annual: '₹1,999',
    monthly: '₹2,499',
    featured: false,
    features: [
      'Up to 100 active students',
      'Own-brand subdomain & logo',
      '0% UPI QR fees & PDF receipts',
      '200+ interactive games & XP',
    ],
  },
  {
    name: 'Growth',
    tagline: 'Full 7-module ERP + LMS for growing coaching institutes up to 500 students.',
    annual: '₹3,999',
    monthly: '₹4,999',
    featured: true,
    features: [
      'Up to 500 active students',
      'Teacher Console + Parent Portal',
      'Admin Profit & Expense Tracker',
      'AI CRM & WhatsApp Lead Pipeline',
      'Custom domain + milestone certificates',
    ],
  },
  {
    name: 'Multi-Branch',
    tagline: 'For multi-city institutes needing isolated branch portals and central analytics.',
    annual: '₹7,999',
    monthly: '₹9,999',
    featured: false,
    features: [
      'Unlimited students across branches',
      'Isolated branch IDs & subdomains',
      'Per-branch module & feature flags',
      'Dedicated WhatsApp onboarding lead',
    ],
  },
];

const TESTIMONIALS = [
  {
    metric: '94%',
    label: 'On-Time Fee Collection',
    quote:
      '"5-day parent fee reminders and direct UPI QR cut our pending dues from 38% to under 6% in two months."',
    name: 'Ritu Deshmukh',
    org: 'SpeakSmart Academy, Pune (320 students)',
  },
  {
    metric: '2.8×',
    label: 'Weekly Practice Completion',
    quote:
      '"Kids actually ask for homework now because of the 200+ ESL games and batch leaderboards."',
    name: 'Vikramjit Singh',
    org: 'FluentBridge Spoken English, Chandigarh',
  },
  {
    metric: '₹1.8L+',
    label: 'Saved in Gateway Fees',
    quote:
      '"Across 4 branches, zero commission on UPI plus the Admin Profit Tracker paid for the platform 10× over."',
    name: 'Ananya Kulkarni',
    org: 'Aarohan Foundation Classes, Nagpur',
  },
];

const FAQS = [
  {
    q: 'Is fee collection really 0% commission?',
    a: "Yes. Parents pay directly to your institute's UPI QR or bank VPA. We never sit in the middle of your funds or deduct a percentage.",
  },
  {
    q: 'Will students see Shine Your Skill branding?',
    a: 'Every plan includes white-labeling with your logo, colors, and subdomain. Growth and Multi-Branch plans support custom domains like portal.yourinstitute.com.',
  },
  {
    q: 'How fast can we launch?',
    a: 'Within 24 hours. Share your student CSV/Excel sheet during onboarding and our team imports your batches, fee schedules, and IDs for you.',
  },
];

export function CustomersPage() {
  const [billing, setBilling] = useState<'annual' | 'monthly'>('annual');

  return (
    <>
      <section className="bg-sys-surface-alt border-b border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin text-center flex flex-col items-center gap-gutter-md">
          <Badge variant="surface">CUSTOMERS &amp; PRICING</Badge>
          <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface max-w-3xl text-balance">
            Keep 100% of your student fees. Pay one flat monthly plan.
          </h1>
          <p className="font-body text-body-lg text-sys-on-surface-variant max-w-2xl text-pretty">
            Zero per-transaction gateway cut. Every plan includes your white-labeled subdomain, direct UPI QR collection, and 200+ interactive games.
          </p>

          {/* Annual / Monthly Toggle */}
          <div className="inline-flex items-center bg-sys-surface-card border border-sys-outline-variant rounded-full p-1 mt-gutter-sm">
            <button
              id="bill-annual"
              type="button"
              aria-pressed={billing === 'annual'}
              onClick={() => setBilling('annual')}
              className={`px-5 py-2 min-h-[44px] rounded-full font-label text-label-md transition-colors ${
                billing === 'annual'
                  ? 'bg-sys-primary text-sys-on-primary'
                  : 'text-sys-on-surface-variant hover:text-sys-on-surface'
              }`}
            >
              Annual Billing <span className="hidden sm:inline opacity-90">(Save 20%)</span>
            </button>
            <button
              id="bill-monthly"
              type="button"
              aria-pressed={billing === 'monthly'}
              onClick={() => setBilling('monthly')}
              className={`px-5 py-2 min-h-[44px] rounded-full font-label text-label-md transition-colors ${
                billing === 'monthly'
                  ? 'bg-sys-primary text-sys-on-primary'
                  : 'text-sys-on-surface-variant hover:text-sys-on-surface'
              }`}
            >
              Monthly
            </button>
          </div>
        </div>
      </section>

      {/* Pricing Cards */}
      <section className="bg-sys-surface py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-stretch">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl p-gutter-xl flex flex-col justify-between gap-gutter-lg border ${
                plan.featured
                  ? 'bg-sys-surface-card border-2 border-sys-primary shadow-ambient'
                  : 'bg-sys-surface-card border-sys-outline-variant shadow-sm'
              }`}
            >
              <div className="flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-headline-sm text-sys-on-surface">
                    {plan.name}
                  </h2>
                  {plan.featured && <Badge variant="primary">Most Popular</Badge>}
                </div>
                <p className="font-body text-body-md text-sys-on-surface-variant">
                  {plan.tagline}
                </p>
                <div className="flex items-baseline gap-1 pt-gutter-xs">
                  <span
                    key={billing}
                    className="animate-panel-in inline-block font-headline text-headline-lg text-sys-on-surface tabular-nums"
                  >
                    {billing === 'annual' ? plan.annual : plan.monthly}
                  </span>
                  <span className="font-body text-body-sm text-sys-on-surface-variant">
                    / month
                  </span>
                </div>
                <ul className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-sys-outline-variant">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2
                        className="w-5 h-5 text-sys-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span className="font-body text-body-md text-sys-on-surface">
                        {feat}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <Button
                to="/demo"
                variant={plan.featured ? 'primary' : 'secondary'}
                className="w-full"
              >
                Start with {plan.name}
              </Button>
            </div>
          ))}
        </div>
      </section>

      {/* Customer Stories */}
      <section className="bg-sys-surface-alt border-y border-sys-outline-variant py-section-md">
        <Reveal className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="text-center max-w-2xl mx-auto flex flex-col items-center gap-gutter-sm">
            <Badge variant="surface">REAL RESULTS</Badge>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface">
              Trusted by coaching owners across India.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            {TESTIMONIALS.map((t) => (
              <article
                key={t.name}
                className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <span className="font-headline text-headline-lg text-sys-primary tabular-nums">
                    {t.metric}
                  </span>
                  <h3 className="font-title text-title-md text-sys-on-surface">
                    {t.label}
                  </h3>
                  <p className="font-body text-body-md text-sys-on-surface-variant">
                    {t.quote}
                  </p>
                </div>
                <div className="pt-gutter-sm border-t border-sys-outline-variant">
                  <p className="font-title text-title-md text-sys-on-surface">
                    {t.name}
                  </p>
                  <p className="font-body text-body-sm text-sys-on-surface-variant">
                    {t.org}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </Reveal>
      </section>

      {/* FAQ */}
      <section className="bg-sys-surface py-section-md">
        <Reveal className="max-w-3xl mx-auto px-page-margin flex flex-col gap-gutter-lg">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface text-center">
            Everything owners ask before switching.
          </h2>
          <div className="flex flex-col gap-gutter-md">
            {FAQS.map((faq) => (
              <div
                key={faq.q}
                className="bg-sys-surface-card border border-sys-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs"
              >
                <h3 className="font-title text-title-lg text-sys-on-surface">
                  {faq.q}
                </h3>
                <p className="font-body text-body-md text-sys-on-surface-variant">
                  {faq.a}
                </p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      <FinalCtaBanner />
    </>
  );
}
