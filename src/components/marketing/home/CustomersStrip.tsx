'use client';

import { Reveal } from '@/components/marketing/ui/Reveal';

export function CustomersStrip() {
  return (
    <section id="customers" className="bg-sys-surface-alt py-section-md">
      <Reveal className="max-w-7xl mx-auto px-page-margin">
        <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xl md:p-section-sm shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          <div className="lg:col-span-8 flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-sys-primary-container text-sys-on-primary-container font-label text-label-sm">
                Featured academy
              </span>
              <span className="font-label text-label-md text-sys-on-surface-variant">
                Fuzion Academy &amp; Wisdom Academy
              </span>
            </div>
            <blockquote className="font-headline text-headline-md text-sys-on-surface text-balance">
              “We replaced four disconnected tools and two Excel sheets in a single weekend. Now our parents get instant PDF receipts, our students love the 200+ practice games, and I save 10+ hours every week.”
            </blockquote>
            <div className="flex items-center gap-gutter-md pt-gutter-xs">
              <div className="w-11 h-11 rounded-full bg-sys-primary text-sys-on-primary flex items-center justify-center font-headline text-title-md shrink-0">
                FA
              </div>
              <div>
                <p className="font-title text-title-md text-sys-on-surface">
                  Rajeshwari Kulkarni
                </p>
                <p className="font-body text-body-sm text-sys-on-surface-variant">
                  Founder, Fuzion Academy • Also trusted by Wisdom Academy
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 grid grid-cols-2 gap-gutter-md">
            <div className="bg-sys-surface-alt border border-sys-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
              <span className="font-headline text-headline-md text-sys-primary tabular-nums">
                10+ hrs
              </span>
              <span className="font-body text-body-sm text-sys-on-surface-variant">
                Saved every week
              </span>
            </div>
            <div className="bg-sys-surface-alt border border-sys-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
              <span className="font-headline text-headline-md text-sys-on-surface tabular-nums">
                2.4x
              </span>
              <span className="font-body text-body-sm text-sys-on-surface-variant">
                Faster fee collection
              </span>
            </div>
            <div className="bg-sys-surface-alt border border-sys-outline-variant rounded-lg p-gutter-md flex flex-col gap-1 col-span-2">
              <span className="font-headline text-headline-md text-sys-on-surface tabular-nums">
                100% Digital
              </span>
              <span className="font-body text-body-sm text-sys-on-surface-variant">
                Sequential PDF receipts &amp; 5 connected roles
              </span>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
