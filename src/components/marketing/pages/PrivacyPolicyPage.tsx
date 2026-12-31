'use client';

import { Badge } from '@/components/marketing/ui/Badge';

const SECTIONS = [
  {
    title: '1. Overview & Roles Under India DPDP Act, 2023',
    body: 'This Privacy Policy explains how Shine Your Skill collects, stores, and protects data when you visit shineyourskill.com, access any Coaching Center’s branded portal (youracademy.shineyourskill.com), or use our web app or installable Progressive Web App (PWA). Under the India Digital Personal Data Protection (DPDP) Act, 2023, individual Coaching Centers act as Data Fiduciaries for their students and parents, while Shine Your Skill operates as the Data Processor providing secure multi-tenant infrastructure.',
  },
  {
    title: '2. Information We Collect',
    body: 'We collect only the data necessary to operate and secure the Platform features enabled for each Coaching Center: (A) Account & Identity Information (name, email, role, phone, branch ID such as WA-STU_101); (B) Academic, Classroom & Progress Data (attendance, homework, quiz scores, XP, game progress, certificates); (C) Recorded Video Lectures & Watch Tracking; (D) Microphone & Voice Interaction Data when students voluntarily use speaking games; (E) Online Fee Collection, UTR references, sequential PDF receipts & Admin-only expense logs; (F) Admissions CRM & Free CEFR Level Test leads; and (G) Technical & Security logs.',
  },
  {
    title: '3. How We Use Your Information',
    body: 'We use personal data strictly to deliver authorized LMS/ERP workflows, enforce academy isolation, generate fee receipts and certificates, and maintain platform security. We do NOT sell, rent, or trade personal data, and we do NOT run third-party behavioral advertising or ad trackers on student, parent, teacher, or admin portals.',
  },
  {
    title: '4. Strict Multi-Tenant Data Isolation',
    body: 'Shine Your Skill is architected with PostgreSQL Row-Level Security (RLS) scoped by tenant ID so no Coaching Center can ever view or query another Coaching Center’s students, leads, attendance, or financial records.',
  },
  {
    title: '5. Google OAuth & Google API Services (Limited Use Disclosure)',
    body: 'When you choose "Continue with Google", we only request basic profile identity (name, email, avatar) for authentication. Our use of information received from Google APIs adheres to the Google API Services User Data Policy, including Limited Use requirements.',
  },
  {
    title: '6. Cookies & Local Storage',
    body: 'We use strictly essential cookies and browser storage for authentication sessions and UI preferences — zero marketing or advertising cookies. Clearing cookies or localStorage will sign you out of active sessions.',
  },
  {
    title: '7. Third-Party Services & Embedded Content',
    body: 'We rely on trusted infrastructure providers (cloud hosting, encrypted database storage, email delivery, and optional unlisted YouTube/Google Drive lecture embeds) strictly to operate the service.',
  },
];

export function PrivacyPolicyPage() {
  return (
    <section className="bg-sys-surface py-section-md">
      <div className="max-w-4xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-gutter-sm items-start border-b border-sys-outline-variant pb-gutter-lg">
          <Badge variant="surface">LEGAL</Badge>
          <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface">
            Privacy Policy
          </h1>
          <p className="font-body text-body-sm text-sys-on-surface-variant">
            Effective Date: December 28, 2026 · Last Updated: December 28, 2026 · Website: shineyourskill.com
          </p>
        </div>

        <div className="flex flex-col gap-gutter-lg">
          {SECTIONS.map((s) => (
            <article
              key={s.title}
              className="bg-sys-surface-card border border-sys-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs"
            >
              <h2 className="font-headline text-headline-sm text-sys-on-surface">
                {s.title}
              </h2>
              <p className="font-body text-body-md text-sys-on-surface-variant leading-relaxed">
                {s.body}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
