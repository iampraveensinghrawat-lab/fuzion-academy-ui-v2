'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Menu, Moon, Sun, X } from 'lucide-react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';
import { animateThemeChange } from '@/lib/themeTransition';

export interface LandingNavbarProps {
  onOpenEnquiry: () => void;
}

const NAV_LINKS = [
  { label: 'Portals', href: '#portals' },
  { label: 'Games Hub', href: '#games' },
  { label: 'Level Test', href: '#cefr' },
  { label: 'Operations', href: '#operations' },
  { label: 'Campus', href: '#campus' },
] as const;

export default function LandingNavbar({ onOpenEnquiry }: LandingNavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const desktopThemeBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileThemeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    syncTheme();

    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleToggleTheme = (originEl: HTMLElement | null) => {
    const nextTheme: 'light' | 'dark' = isDark ? 'light' : 'dark';
    animateThemeChange(
      nextTheme,
      (theme) => {
        setIsDark(theme === 'dark');
        try {
          window.localStorage.setItem('fuzion-theme', theme);
        } catch {
          // Ignore storage restrictions cleanly
        }
      },
      originEl
    );
  };

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-300 ${
        scrolled
          ? 'backdrop-blur-md border-b shadow-[0_8px_30px_-24px_rgba(8,47,30,0.45)]'
          : 'border-b border-transparent'
      }`}
      style={{
        backgroundColor: scrolled
          ? 'color-mix(in srgb, var(--fernly-surface) 88%, transparent)'
          : 'var(--fernly-canvas)',
        borderColor: scrolled ? 'var(--fernly-border)' : 'transparent',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5132] rounded-xl"
        >
          <span className="relative w-9 h-9 rounded-xl overflow-hidden bg-white border border-[#E6E4DD] dark:border-[#242B28] flex items-center justify-center shrink-0">
            <Image
              src="/logo/Icon.svg"
              alt={`${ACADEMY_CONFIG.name} emblem`}
              width={28}
              height={28}
              unoptimized
              className="w-7 h-7 object-contain"
            />
          </span>
          <span className="flex flex-col leading-tight">
            <span
              className="text-sm sm:text-base font-extrabold tracking-tight"
              style={{ color: 'var(--fernly-text)' }}
            >
              {ACADEMY_CONFIG.name}
            </span>
            <span
              className="text-[10px] font-medium hidden sm:block"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              Pratap Vihar &bull; Live Online
            </span>
          </span>
        </Link>

        <nav
          aria-label="Primary landing navigation"
          className="hidden lg:flex items-center gap-1 rounded-full border px-1.5 py-1"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors hover:bg-[#ECFDF5] hover:text-[#0F5132] dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300 whitespace-nowrap"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2 shrink-0">
          <button
            ref={desktopThemeBtnRef}
            type="button"
            onClick={() => handleToggleTheme(desktopThemeBtnRef.current)}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-9 h-9 rounded-full border flex items-center justify-center transition-colors hover:border-[#0F5132]/40 cursor-pointer"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={isDark ? 'sun' : 'moon'}
                initial={{ rotate: -45, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 45, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}
                className="flex items-center justify-center"
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </motion.span>
            </AnimatePresence>
          </button>

          <Link
            href="/auth"
            className="px-3.5 py-2 rounded-full text-xs font-bold border transition-colors hover:border-[#0F5132]/40 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            Sign In
          </Link>

          <button
            type="button"
            onClick={onOpenEnquiry}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-[#0F5132] hover:bg-[#0A3622] text-white transition-colors cursor-pointer whitespace-nowrap shadow-[0_8px_18px_-10px_rgba(15,81,50,0.65)]"
          >
            <span>Book Free Demo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex md:hidden items-center gap-2 shrink-0">
          <button
            ref={mobileThemeBtnRef}
            type="button"
            onClick={() => handleToggleTheme(mobileThemeBtnRef.current)}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="md:hidden overflow-hidden border-t"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div className="px-4 py-4 space-y-2">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors hover:bg-[#ECFDF5] hover:text-[#0F5132] dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  {item.label}
                </a>
              ))}
              <div className="pt-2 grid grid-cols-2 gap-2">
                <Link
                  href="/level-test"
                  onClick={() => setMobileOpen(false)}
                  className="text-center px-3 py-2.5 rounded-full text-xs font-bold border"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  Level Test
                </Link>
                <Link
                  href="/auth"
                  onClick={() => setMobileOpen(false)}
                  className="text-center px-3 py-2.5 rounded-full text-xs font-bold border"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  Sign In
                </Link>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenEnquiry();
                }}
                className="w-full mt-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-full text-xs font-bold bg-[#0F5132] text-white cursor-pointer"
              >
                <span>Book Free Demo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
