'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export interface MorphingPillNavbarProps {
  onOpenEnquiry: () => void;
}

const NAV_ITEMS = [
  { label: 'Explore', href: '#features' },
  { label: 'Games', href: '#games-filter' },
  { label: 'Payments', href: '#payments-filter' },
  { label: 'Campus', href: '#footer-campus' },
] as const;

export default function MorphingPillNavbar({ onOpenEnquiry }: MorphingPillNavbarProps) {
  const [compact, setCompact] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      const nearBottom = y + window.innerHeight > docHeight - 260;
      setCompact(y > 220 && !nearBottom);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <header className="fixed top-3 sm:top-4 left-0 right-0 z-40 px-3 sm:px-6 pointer-events-none flex flex-col items-center">
      <motion.div
        layout
        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        className={`pointer-events-auto flex items-center justify-between gap-2 sm:gap-3 rounded-full border transition-shadow duration-300 ${
          compact
            ? 'bg-white/82 backdrop-blur-xl border-[#E5E3DD]/90 shadow-[0_14px_38px_-20px_rgba(15,81,50,0.45)] px-2.5 sm:px-3 py-1.5 w-auto max-w-[94vw]'
            : 'bg-white/90 backdrop-blur-md border-[#E6E4DD] shadow-[0_10px_30px_-22px_rgba(17,24,20,0.35)] px-2.5 sm:px-3.5 py-2 w-full max-w-[820px]'
        }`}
      >
        <Link
          href="/"
          className="flex items-center gap-2 pl-1 pr-2 shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5132]"
        >
          <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#FBFAF7] border border-[#E6E4DD] flex items-center justify-center shrink-0">
            <Image
              src="/logo/Icon.svg"
              alt={`${ACADEMY_CONFIG.name} icon`}
              width={20}
              height={20}
              unoptimized
              className="w-5 h-5 object-contain"
            />
          </span>
          <span className="text-xs sm:text-sm font-bold tracking-[-0.02em] text-[#141414] whitespace-nowrap">
            {ACADEMY_CONFIG.name}
          </span>
        </Link>

        {/* Wide navigation links (collapse smoothly when compact mid-scroll) */}
        <AnimatePresence initial={false} mode="popLayout">
          {!compact && (
            <motion.nav
              key="expanded-nav"
              aria-label="Primary navigation"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.2 }}
              className="hidden md:flex items-center gap-1 overflow-hidden"
            >
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  className="px-3 py-1.5 rounded-full text-xs font-medium text-[#5C5B57] hover:text-[#141414] hover:bg-[#F3F2EE] transition-colors whitespace-nowrap"
                >
                  {item.label}
                </a>
              ))}
              <Link
                href="/auth"
                className="px-3 py-1.5 rounded-full text-xs font-medium text-[#5C5B57] hover:text-[#141414] hover:bg-[#F3F2EE] transition-colors whitespace-nowrap"
              >
                Sign in
              </Link>
            </motion.nav>
          )}
        </AnimatePresence>

        {/* Compact middle shortcut shown mid-scroll */}
        <AnimatePresence initial={false} mode="popLayout">
          {compact && (
            <motion.div
              key="compact-mid"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.16 }}
              className="hidden sm:flex items-center gap-1"
            >
              <Link
                href="/level-test"
                className="px-3 py-1 rounded-full text-xs font-semibold text-[#0F5132] bg-[#ECFDF5] hover:bg-[#D1FAE5] transition-colors whitespace-nowrap"
              >
                Level Test
              </Link>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenEnquiry}
            className="inline-flex items-center gap-1 px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold bg-[#0F5132] hover:bg-[#0A3622] text-white transition-colors cursor-pointer whitespace-nowrap group"
          >
            <span>Book Demo</span>
            <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="md:hidden w-8 h-8 rounded-full border border-[#E6E4DD] bg-[#FBFAF7] text-[#141414] flex items-center justify-center cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </motion.div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto md:hidden mt-2 w-full max-w-[360px] rounded-2xl border border-[#E6E4DD] bg-white/95 backdrop-blur-xl shadow-[0_22px_50px_-24px_rgba(17,24,20,0.35)] p-3 space-y-1"
          >
            {NAV_ITEMS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="block px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#141414] hover:bg-[#F3F2EE] transition-colors"
              >
                {item.label}
              </a>
            ))}
            <div className="pt-2 mt-1 border-t border-[#ECEAE3] grid grid-cols-2 gap-2">
              <Link
                href="/level-test"
                onClick={() => setMobileOpen(false)}
                className="text-center px-3 py-2.5 rounded-full text-xs font-semibold bg-[#ECFDF5] text-[#0F5132]"
              >
                Level Test
              </Link>
              <Link
                href="/auth"
                onClick={() => setMobileOpen(false)}
                className="text-center px-3 py-2.5 rounded-full text-xs font-semibold border border-[#E6E4DD] text-[#141414]"
              >
                Sign In
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
