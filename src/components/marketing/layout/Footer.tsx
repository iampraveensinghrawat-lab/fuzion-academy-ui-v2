'use client';

import Link from 'next/link';
import { FOOTER_COLUMNS, SOCIAL_LINKS } from '@/data/marketing/navigation';

function SocialIcon({ name }: { name: string }) {
  switch (name) {
    case 'YouTube':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'Instagram':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      );
    case 'LinkedIn':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
        </svg>
      );
    case 'X':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    default:
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      );
  }
}

export function Footer() {
  return (
    <footer className="bg-sys-footer-bg text-sys-on-footer-bg py-section-md">
      <div className="max-w-7xl mx-auto px-page-margin">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-xl pb-section-sm border-b border-sys-on-surface-variant/40">
          <div className="flex flex-col gap-gutter-md">
            <Link href="/" className="flex items-center gap-gutter-sm">
              <div className="w-8 h-8 rounded-full bg-sys-night-surface border border-sys-on-surface-variant/40 p-1.5 flex items-center justify-center shrink-0">
                <img
                  src="/brand/shine-your-skill/svg/symbol/sys-symbol-white-reversed.svg"
                  alt="Shine Your Skill logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="font-headline text-title-lg text-sys-on-footer-bg">
                Shine Your Skill
              </span>
            </Link>
            <p className="font-body text-body-sm text-sys-on-night-surface">
              Online Learning ERP &amp; LMS built for Indian coaching institutes.
            </p>
            <div className="flex items-center gap-gutter-sm pt-1" aria-label="Social media">
              {SOCIAL_LINKS.map((social) => (
                <a
                  key={social.name}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Shine Your Skill on ${social.name}`}
                  className="w-10 h-10 rounded-full bg-sys-night-surface border border-sys-on-surface-variant/50 text-sys-on-night-surface hover:bg-sys-primary hover:text-sys-on-primary hover:border-sys-primary active:scale-[0.96] transition-[color,background-color,border-color,transform] duration-state-change ease-state-change flex items-center justify-center"
                >
                  <SocialIcon name={social.name} />
                </a>
              ))}
            </div>
          </div>

          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading} className="flex flex-col gap-gutter-sm">
              <span className="font-label text-label-sm text-sys-on-night-surface">
                {col.heading}
              </span>
              <ul className="flex flex-col gap-gutter-xs">
                {col.links.map((link) => (
                  <li key={link.to}>
                    <Link
                      href={link.to}
                      className="font-body text-body-sm text-sys-on-night-surface hover:text-sys-on-footer-bg hover:underline inline-block py-0.5 transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="pt-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
          <p className="font-body text-body-sm text-sys-on-night-surface">
            © 2026 Shine Your Skill. All rights reserved.
          </p>
          <p className="font-body text-body-sm text-sys-on-night-surface">
            shineyourskill.com
          </p>
        </div>
      </div>
    </footer>
  );
}
