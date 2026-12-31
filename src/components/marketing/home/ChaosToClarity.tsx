'use client';

import { Reveal } from '@/components/marketing/ui/Reveal';

export function ChaosToClarity() {
  return (
    <section
      id="chaos-to-clarity"
      className="bg-sys-surface pt-section-md pb-0 overflow-hidden"
    >
      <Reveal className="max-w-3xl mx-auto px-page-margin text-center flex flex-col items-center gap-gutter-md">
        <span className="font-label text-label-sm text-sys-primary">
          FROM CHAOS TO CLARITY
        </span>
        <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface text-balance">
          Stop running your coaching institute single-handedly.
        </h2>
        <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty">
          Replace scattered WhatsApp groups, paper registers, manual fee diaries, and Excel sheets with one connected operating system.
        </p>
      </Reveal>

      <Reveal delayMs={80} className="relative w-full mt-gutter-xl">
        <img
          src="/marketing/images/chaos_to_clarity_panorama_hd.webp"
          alt="From chaos to clarity: connected Student, Teacher, Parents, Admin, and Counsellor portals"
          width={1920}
          height={640}
          loading="lazy"
          decoding="async"
          className="w-full h-auto block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-12 sm:h-24 bg-gradient-to-b from-sys-surface via-sys-surface/60 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-6 sm:w-16 bg-gradient-to-r from-sys-surface/80 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-6 sm:w-16 bg-gradient-to-l from-sys-surface/80 to-transparent"
        />
      </Reveal>
    </section>
  );
}
