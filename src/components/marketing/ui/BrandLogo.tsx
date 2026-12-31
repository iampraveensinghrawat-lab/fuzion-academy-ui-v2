'use client';

import Link from 'next/link';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  showSubtitle?: boolean;
  size?: 'sm' | 'md';
}

export function BrandLogo({
  variant = 'light',
  showSubtitle = true,
  size = 'md',
}: BrandLogoProps) {
  const iconSize = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  const symbolSrc =
    variant === 'dark'
      ? '/brand/shine-your-skill/svg/symbol/sys-symbol-white-reversed.svg'
      : '/brand/shine-your-skill/svg/symbol/sys-symbol-color.svg';

  return (
    <Link href="/" className="flex items-center gap-gutter-sm shrink-0 group">
      <div
        className={`${iconSize} rounded-full flex items-center justify-center shrink-0 overflow-hidden ${
          variant === 'dark'
            ? 'bg-sys-night-surface border border-sys-on-surface-variant/40 p-1.5'
            : 'bg-sys-surface-card border border-sys-outline-variant p-1.5'
        }`}
      >
        <img
          src={symbolSrc}
          alt="Shine Your Skill logo"
          className="w-full h-full object-contain"
        />
      </div>
      <div className="flex flex-col min-w-0">
        <span
          className={`font-headline text-title-md leading-tight whitespace-nowrap ${
            variant === 'dark' ? 'text-sys-on-footer-bg' : 'text-sys-on-surface'
          }`}
        >
          Shine Your Skill
        </span>
        {showSubtitle && (
          <span
            className={`hidden sm:block font-body text-body-sm leading-tight whitespace-nowrap ${
              variant === 'dark'
                ? 'text-sys-on-night-surface/80'
                : 'text-sys-on-surface-variant'
            }`}
          >
            Online Learning ERP &amp; LMS
          </span>
        )}
      </div>
    </Link>
  );
}
