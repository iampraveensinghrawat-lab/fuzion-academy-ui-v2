'use client';

import Link from 'next/link';
import { JOURNEY_STEPS } from '@/data/marketing/home';
import { Reveal } from '@/components/marketing/ui/Reveal';

export function CoachingJourney() {
  return (
    <section
      id="spotlights"
      className="bg-sys-surface-alt py-section-md border-t border-sys-outline-variant"
    >
      <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-section-sm">
        <Reveal className="text-center max-w-3xl mx-auto flex flex-col items-center gap-gutter-sm">
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-sys-surface-card border border-sys-outline-variant font-label text-label-sm text-sys-primary">
            OUR COACHING JOURNEY
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface text-balance">
            How Your Coaching Runs{' '}
            <span className="inline-block bg-sys-primary-container text-sys-on-primary-container px-2.5 py-0.5 rounded-md">
              Smoothly
            </span>
          </h2>
          <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty">
            From the first student enquiry to automated ₹ fees and multi-branch control, see how Shine Your Skill powers every day of your institute.
          </p>
        </Reveal>

        <div className="relative flex flex-col gap-gutter-xl lg:gap-section-sm">
          <div
            aria-hidden="true"
            className="hidden lg:block absolute left-1/2 top-8 bottom-8 w-px bg-sys-outline-variant -translate-x-1/2"
          />

          {JOURNEY_STEPS.map((step) => (
            <Reveal
              key={step.num}
              className="relative grid grid-cols-1 lg:grid-cols-12 gap-gutter-md lg:gap-gutter-xl items-center"
            >
              {step.imageLeft ? (
                <>
                  <div className="lg:col-span-5">
                    <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xs shadow-sm">
                      <img
                        src={step.image}
                        alt={step.alt}
                        loading="lazy"
                        className="w-full rounded-xl object-cover aspect-[4/3] block"
                      />
                    </div>
                  </div>
                  <div
                    aria-hidden="true"
                    className="hidden lg:flex lg:col-span-2 justify-center items-center"
                  >
                    <span className="relative z-10 w-3.5 h-3.5 rounded-full bg-sys-primary ring-4 ring-sys-surface-alt" />
                  </div>
                  <div className="lg:col-span-5">
                    <StepCard step={step} />
                  </div>
                </>
              ) : (
                <>
                  <div className="lg:col-span-5 order-2 lg:order-1">
                    <StepCard step={step} />
                  </div>
                  <div
                    aria-hidden="true"
                    className="hidden lg:flex lg:col-span-2 lg:order-2 justify-center items-center"
                  >
                    <span className="relative z-10 w-3.5 h-3.5 rounded-full bg-sys-primary ring-4 ring-sys-surface-alt" />
                  </div>
                  <div className="lg:col-span-5 order-1 lg:order-3">
                    <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xs shadow-sm">
                      <img
                        src={step.image}
                        alt={step.alt}
                        loading="lazy"
                        className="w-full rounded-xl object-cover aspect-[4/3] block"
                      />
                    </div>
                  </div>
                </>
              )}
            </Reveal>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-gutter-md pt-gutter-sm">
          <Link
            href="/demo"
            className="inline-flex items-center justify-center gap-2 bg-sys-primary hover:bg-sys-primary-hover text-sys-on-primary font-label text-label-lg px-6 py-3 min-h-[44px] rounded-lg transition-colors shadow-sm"
          >
            Book Your Discovery Call
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            href="/products"
            className="inline-flex items-center justify-center gap-2 bg-sys-surface-card hover:bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-label text-label-lg px-6 py-3 min-h-[44px] rounded-lg transition-colors shadow-sm"
          >
            Explore All 7 Modules
          </Link>
        </div>
      </div>
    </section>
  );
}

function StepCard({ step }: { step: (typeof JOURNEY_STEPS)[number] }) {
  return (
    <div className="relative bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
      <div className="flex items-center justify-between gap-gutter-sm">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-sys-primary-container text-sys-on-primary-container font-label text-label-sm">
          {step.badge}
        </span>
        <span
          aria-hidden="true"
          className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-outline-variant tabular-nums leading-none"
        >
          {step.num}
        </span>
      </div>
      <h3 className="font-headline text-headline-sm text-sys-on-surface-card">
        {step.title}
      </h3>
      <p className="font-body text-body-md text-sys-on-surface-variant">
        {step.description}
      </p>
    </div>
  );
}
