'use client';

import { Button } from './Button';

interface FinalCtaBannerProps {
  title?: string;
  subtitle?: string;
  primaryLabel?: string;
  primaryTo?: string;
  secondaryLabel?: string;
  secondaryTo?: string;
  sectionClassName?: string;
}

export function FinalCtaBanner({
  title = 'Launch your own branded coaching platform in 24 hours.',
  subtitle = 'Keep your logo, your colors, your subdomain, and 100% of your student fees.',
  primaryLabel = 'Request a demo',
  primaryTo = '/demo',
  secondaryLabel = 'Talk on WhatsApp',
  secondaryTo = '/contact',
  sectionClassName = 'bg-sys-surface py-section-md',
}: FinalCtaBannerProps) {
  return (
    <section id="final-cta" className={sectionClassName}>
      <div className="max-w-7xl mx-auto px-page-margin">
        <div className="relative overflow-hidden bg-sys-primary text-sys-on-primary rounded-2xl p-gutter-xl md:p-section-md text-center flex flex-col items-center gap-gutter-lg">
          <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full border border-sys-on-primary opacity-15" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full border border-sys-on-primary opacity-15" />

          <div className="relative z-10 max-w-2xl flex flex-col items-center gap-gutter-md">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-primary text-balance">
              {title}
            </h2>
            <p className="font-body text-body-lg text-sys-on-primary opacity-95 text-pretty">
              {subtitle}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-gutter-md pt-gutter-sm">
              <Button to={primaryTo} variant="surface" size="lg">
                {primaryLabel}
              </Button>
              <Button to={secondaryTo} variant="outline-white" size="lg">
                {secondaryLabel}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
