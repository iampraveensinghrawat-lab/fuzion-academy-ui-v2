'use client';

import { Database, GitBranch, Lock, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';

const PILLARS = [
  {
    icon: Database,
    title: 'Database Row-Level Security (RLS)',
    desc: 'Every query is scoped at the PostgreSQL row level by institute tenant ID, preventing cross-institute data leaks even at the API layer.',
  },
  {
    icon: Lock,
    title: '5-Role Granular Permissions',
    desc: 'Students, Parents, Teachers, Counsellors, and Owners only see their authorized screens. Profit & expense logs stay locked to the owner.',
  },
  {
    icon: GitBranch,
    title: 'Isolated Branch Prefixes & Subdomains',
    desc: 'Multi-branch franchises get distinct student IDs (e.g., WA-STU_101, ISP-STU_101) and separate TLS-encrypted subdomains.',
  },
  {
    icon: ShieldCheck,
    title: 'Automated Daily Backups & 99.9% Uptime',
    desc: 'Encrypted point-in-time backups ensure attendance, fee receipts, and student XP histories are always recoverable and exportable.',
  },
];

export function SecurityPage() {
  return (
    <>
      <section className="bg-sys-surface-alt border-b border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          <div className="lg:col-span-6 flex flex-col gap-gutter-md items-start">
            <Badge variant="surface">SECURITY &amp; MULTI-TENANT ARCHITECTURE</Badge>
            <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface text-balance">
              Your students, your leads, your profit data. Strictly isolated.
            </h1>
            <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty">
              Built on database-level Row-Level Security (RLS), role-based access control, and encrypted daily backups so every coaching branch stays 100% private.
            </p>
          </div>
          <div className="lg:col-span-6">
            <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xs shadow-ambient">
              <img
                src="/marketing/images/room_admin_portal.jpg"
                alt="Multi-tenant admin security architecture"
                decoding="async"
                className="w-full rounded-xl object-cover aspect-[4/3] block"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="bg-sys-surface py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          {PILLARS.map((p) => (
            <div
              key={p.title}
              className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xl flex flex-col gap-gutter-sm shadow-sm"
            >
              <div className="w-11 h-11 rounded-lg bg-sys-primary-container text-sys-on-primary-container flex items-center justify-center">
                <p.icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="font-headline text-headline-sm text-sys-on-surface">
                {p.title}
              </h2>
              <p className="font-body text-body-md text-sys-on-surface-variant">
                {p.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <FinalCtaBanner />
    </>
  );
}
