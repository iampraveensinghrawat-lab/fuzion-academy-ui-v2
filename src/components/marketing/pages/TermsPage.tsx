'use client';

import Link from 'next/link';
import { Badge } from '@/components/marketing/ui/Badge';

const TERMS_SECTIONS = [
  {
    title: '1. Acceptance of Terms',
    body: 'By creating an account, subscribing as a coaching center, accessing any branded tenant subdomain (*.shineyourskill.com), or using any feature on shineyourskill.com (including the web app, installable PWA, Free CEFR Level Test, games, videos, or portals), you agree to be bound by these Terms & Conditions and our Privacy Policy.',
  },
  {
    title: '2. Platform Description & User Roles',
    body: 'Shine Your Skill is a white-label, multi-tenant SaaS platform designed for coaching institutes, academies, and educators ("Coaching Centers" or "Tenants") across Student, Teacher, Parent, Admin/Owner, and Counsellor roles.',
  },
  {
    title: '3. Account Registration, Security & Access',
    body: 'Users must safeguard their login credentials and branch invite codes (e.g., WA-STU / WA-FACULTY IDs). Coaching Center Admins are responsible for managing authorized faculty and counsellor permissions.',
  },
  {
    title: '4. SaaS Subscriptions, Plans, Quotas & Billing',
    body: 'Subscriptions are billed flat monthly or annually based on the selected tier (Starter, Growth, Multi-Branch) and associated student seat quotas.',
  },
  {
    title: '5. Direct UPI Tuition Fee Collection & Auto-Receipts Disclaimer',
    body: '0% Gateway Commission — Direct Peer-to-Bank Tuition Payments. Parents pay tuition directly to the Coaching Center’s own UPI VPA or QR code. Shine Your Skill never holds, escrows, or deducts commission from student fees. UTR verification and refunds remain solely between the parent and the Coaching Center.',
  },
  {
    title: '6. Expense & Profit Tracker (Admin-Only Financial Tools)',
    body: 'Financial reports, margins, and CSV P&L exports are provided for operational visibility. Coaching Centers should verify tax/GST filings with their Chartered Accountant.',
  },
  {
    title: '7. Recorded Video Lectures & Third-Party Embeds',
    body: 'Unlisted YouTube and Google Drive embeds remain subject to those providers’ terms. Dynamic student ID watermarks act as a deterrent against unauthorized sharing.',
  },
  {
    title: '8. White-Label Branding, Subdomains & Intellectual Property',
    body: 'Coaching Centers retain full ownership of their logos, brand names, student data, and custom study PDFs. Shine Your Skill retains ownership of the underlying SaaS platform, source code, and interactive games library.',
  },
  {
    title: '9. Acceptable Use Policy',
    body: 'You agree NOT to attempt cross-tenant access, scrape platform content, upload unlawful materials, or redistribute proprietary speaking games outside active institute subscriptions.',
  },
  {
    title: '10. Technical Support & Audited Impersonation',
    body: 'To troubleshoot reported issues quickly, authorized platform owners may temporarily use a 15-minute audited impersonation session ("View as Center Admin"). Every session displays a visible warning banner and is permanently logged with actor identity and timestamp.',
  },
  {
    title: '11. Governing Law & Termination',
    body: 'These Terms are governed by the laws of India, with exclusive jurisdiction of the courts of Ghaziabad, Uttar Pradesh. Before termination or cancellation, Coaching Centers may export their student lists, attendance, fee receipts, and P&L reports as CSV files.',
  },
];

export function TermsPage() {
  return (
    <section className="bg-sys-surface py-section-md">
      <div className="max-w-4xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-gutter-sm items-start border-b border-sys-outline-variant pb-gutter-lg">
          <Badge variant="surface">LEGAL</Badge>
          <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface">
            Terms &amp; Conditions
          </h1>
          <p className="font-body text-body-sm text-sys-on-surface-variant">
            Effective Date: December 28, 2026 · Last Updated: December 28, 2026 · Platform: https://shineyourskill.com and *.shineyourskill.com
          </p>
        </div>

        <div className="bg-sys-surface-card border border-sys-outline-variant rounded-xl p-gutter-md font-body text-body-sm text-sys-on-surface-variant">
          Operated by <strong className="text-sys-on-surface">Shine Your Skill</strong> (Sector-11, Pratap Vihar, Ghaziabad, Uttar Pradesh, India). For legal or data enquiries, contact{' '}
          <a href="mailto:hello@shineyourskill.com" className="text-sys-primary underline font-medium">
            hello@shineyourskill.com
          </a>
          . See also our{' '}
          <Link href="/privacy-policy" className="text-sys-primary underline font-medium">
            Privacy Policy
          </Link>
          .
        </div>

        <div className="flex flex-col gap-gutter-lg">
          {TERMS_SECTIONS.map((s) => (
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
