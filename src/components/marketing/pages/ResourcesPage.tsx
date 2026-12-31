'use client';

import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';

const GUIDES = [
  {
    tag: 'FEE RECOVERY',
    readTime: '6 min read',
    title: 'How to Cut Late Fee Dues Under 6% with 5-Day Alerts',
    desc: 'The exact reminder cadence and direct UPI QR workflow top coaching centers use every month.',
    image: '/marketing/images/module_fees_upi.jpg',
    to: '/why-shine-your-skill',
  },
  {
    tag: 'HYBRID BATCHES',
    readTime: '5 min read',
    title: 'Running Classroom + Live Online Batches Without Extra Staff',
    desc: 'Connect Meet/Zoom links and unlisted YouTube/Drive replays inside one student portal.',
    image: '/marketing/images/module_video_live.jpg',
    to: '/institutes',
  },
  {
    tag: 'RETENTION & XP',
    readTime: '7 min read',
    title: 'Using Gamified Practice & XP Streaks to Boost Renewals',
    desc: 'Why interactive ESL games and parent progress summaries double 6-month batch renewals.',
    image: '/marketing/images/room_teacher_portal.jpg',
    to: '/games',
  },
];

export function ResourcesPage() {
  return (
    <>
      <section className="bg-sys-surface-alt border-b border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin text-center flex flex-col items-center gap-gutter-md">
          <Badge variant="surface">
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            RESOURCES &amp; COACHING PLAYBOOKS
          </Badge>
          <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface max-w-3xl text-balance">
            Practical guides for growing Indian coaching institutes.
          </h1>
          <p className="font-body text-body-lg text-sys-on-surface-variant max-w-2xl text-pretty">
            Step-by-step playbooks on fee recovery, hybrid batch management, and WhatsApp lead conversion.
          </p>
        </div>
      </section>

      <section className="bg-sys-surface py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
          {GUIDES.map((g) => (
            <article
              key={g.title}
              className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl overflow-hidden flex flex-col shadow-sm hover:border-sys-primary/40 transition-colors"
            >
              <img
                src={g.image}
                alt={g.title}
                loading="lazy"
                className="w-full aspect-[4/3] object-cover block"
              />
              <div className="p-gutter-lg flex flex-col flex-1 justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="primary">{g.tag}</Badge>
                    <span className="font-body text-body-sm text-sys-on-surface-variant">
                      {g.readTime}
                    </span>
                  </div>
                  <h2 className="font-headline text-headline-sm text-sys-on-surface pt-1">
                    {g.title}
                  </h2>
                  <p className="font-body text-body-md text-sys-on-surface-variant">
                    {g.desc}
                  </p>
                </div>
                <Link
                  href={g.to}
                  className="font-label text-label-md text-sys-primary hover:text-sys-primary-hover"
                >
                  Read playbook →
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <FinalCtaBanner />
    </>
  );
}
