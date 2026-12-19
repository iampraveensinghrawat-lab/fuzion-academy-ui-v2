import Link from 'next/link';
import { ArrowLeft, Home, ShieldCheck, Phone } from 'lucide-react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export default function NotFound() {
  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-12 bg-[#F7F6F3] dark:bg-[#0A0E0B] text-[#131A15] dark:text-[#E7EEE9]">
      <div className="max-w-lg w-full rounded-3xl bg-white dark:bg-[#172019] border border-[#E3E7E4] dark:border-[#243029] shadow-sm p-8 sm:p-10 text-center space-y-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl border border-[#E3E7E4] dark:border-[#243029] bg-[#F5F6F5] dark:bg-[#111614] p-2 flex items-center justify-center overflow-hidden">
            <img
              src="/fuzion-logo.jpg"
              alt={ACADEMY_CONFIG.name}
              className="w-full h-full object-contain"
            />
          </div>
          <span
            className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
            style={{
              backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
              color: 'var(--fernly-accent-text, #0F5132)',
            }}
          >
            404 — Page Not Found
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#131A15] dark:text-[#E7EEE9]">
            We couldn&apos;t find that page
          </h1>
          <p className="text-sm text-[#4B554E] dark:text-[#A4B0A8] leading-relaxed">
            The link may be outdated or moved. Return to the {ACADEMY_CONFIG.name} hub or open your learning portal below.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white shadow-xs hover:opacity-95 transition-opacity"
            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
          >
            <Home className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>
          <Link
            href="/auth"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#E3E7E4] dark:border-[#243029] bg-[#F7F6F3] dark:bg-[#111614] text-xs sm:text-sm font-semibold text-[#131A15] dark:text-[#E7EEE9] hover:opacity-85 transition-opacity"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Open Portals</span>
          </Link>
        </div>

        <div className="pt-4 border-t border-[#E3E7E4] dark:border-[#243029] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[#646D67] dark:text-[#9BA69F]">
          <Link href="/" className="inline-flex items-center gap-1 hover:underline font-medium">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{ACADEMY_CONFIG.name} Home</span>
          </Link>
          <span>&bull;</span>
          <a
            href={ACADEMY_CONFIG.helplineTel}
            className="inline-flex items-center gap-1 hover:underline font-semibold"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Helpline: {ACADEMY_CONFIG.helpline}</span>
          </a>
        </div>
      </div>
    </main>
  );
}
