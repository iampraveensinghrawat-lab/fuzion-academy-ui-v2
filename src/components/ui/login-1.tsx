'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  getAcademyInitials,
  useTenantBranding,
  withAcademyParam,
} from '@/lib/useTenantBranding';
import { cn } from '@/lib/utils';

export function GoogleMark({ className }: { className?: string }) {
  return (
    <svg className={cn('size-4 shrink-0', className)} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.615 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.64 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export interface Login1Props {
  embedded?: boolean;
  heading?: string;
  subheading?: string;
  logo?: {
    url: string;
    src: string;
    alt: string;
    title?: string;
  };
  emailValue: string;
  onEmailChange: (value: string) => void;
  emailPlaceholder?: string;
  emailType?: 'email' | 'text';
  emailAutoComplete?: string;
  passwordValue: string;
  onPasswordChange: (value: string) => void;
  passwordPlaceholder?: string;
  forgotPasswordHref?: string;
  buttonText?: string;
  loadingText?: string;
  isLoading?: boolean;
  googleHref?: string;
  googleText?: string;
  footerText?: string;
  footerLinkText?: string;
  footerHref?: string;
  alertSlot?: React.ReactNode;
  onSubmit: (e: React.FormEvent) => void;
}

const Login1 = ({
  embedded = false,
  heading,
  subheading,
  logo,
  emailValue,
  onEmailChange,
  emailPlaceholder = 'Email',
  emailType = 'email',
  emailAutoComplete = 'username',
  passwordValue,
  onPasswordChange,
  passwordPlaceholder = 'Password',
  forgotPasswordHref,
  buttonText = 'Sign in',
  loadingText = 'Signing in...',
  isLoading = false,
  googleHref,
  googleText = 'Continue with Google',
  footerText,
  footerLinkText,
  footerHref,
  alertSlot,
  onSubmit,
}: Login1Props) => {
  const brand = useTenantBranding();
  const [showPassword, setShowPassword] = useState(false);

  const logoUrl = logo?.url ?? withAcademyParam('/auth', brand.slug);
  const logoSrc = logo?.src ?? brand.logoUrl ?? '';
  const logoAlt = logo?.alt ?? brand.name;
  const logoTitle = logo?.title ?? brand.name;

  const card = (
    <div className="w-full max-w-[390px] mx-auto rounded-2xl border border-[#E5E4DE] dark:border-[#242C27] bg-white dark:bg-[#111513] px-7 py-9 shadow-sm flex flex-col gap-7">
      {/* Brand Lockup + Heading */}
      <div className="flex flex-col items-center gap-2 text-center">
        <Link href={logoUrl} className="inline-flex items-center gap-2.5 group">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={logoAlt}
              title={logoTitle}
              className="w-8 h-8 rounded-lg object-contain bg-white border border-[#E5E4DE] dark:border-[#242C27] p-0.5 shrink-0"
            />
          ) : (
            <span
              className="w-8 h-8 rounded-lg text-white font-extrabold text-[11px] flex items-center justify-center shrink-0"
              style={{ backgroundColor: brand.primaryHex }}
            >
              {getAcademyInitials(logoTitle)}
            </span>
          )}
          <span className="text-base font-semibold tracking-tight text-[#131A15] dark:text-[#E7EEE9]">
            {logoTitle}
          </span>
        </Link>

        {heading && (
          <h1 className="text-2xl font-semibold tracking-tight text-[#131A15] dark:text-[#E7EEE9] mt-2">
            {heading}
          </h1>
        )}
        {subheading && (
          <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
            {subheading}
          </p>
        )}
      </div>

      {/* Form */}
      <form onSubmit={onSubmit} className="flex flex-col gap-3.5">
        {alertSlot}

        <div className="flex flex-col gap-2">
          <Input
            id="login-email"
            name="email"
            type={emailType}
            required
            autoComplete={emailAutoComplete}
            value={emailValue}
            onChange={(e) => onEmailChange(e.target.value)}
            placeholder={emailPlaceholder}
            aria-label={emailPlaceholder}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="relative">
            <Input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={passwordValue}
              onChange={(e) => onPasswordChange(e.target.value)}
              placeholder={passwordPlaceholder}
              aria-label={passwordPlaceholder}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="p-1 text-[#7A847E] hover:text-[#131A15] dark:text-[#829088] dark:hover:text-[#E7EEE9] absolute right-2.5 top-1/2 -translate-y-1/2 transition-colors cursor-pointer"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>

          {forgotPasswordHref && (
            <div className="flex justify-end">
              <Link
                href={forgotPasswordHref}
                className="text-xs font-medium text-[var(--accent,#0F5132)] dark:text-[#6EE7B7] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          <Button type="submit" disabled={isLoading} className="w-full">
            {isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>{loadingText}</span>
              </>
            ) : (
              <span>{buttonText}</span>
            )}
          </Button>

          {googleHref && (
            <a
              href={googleHref}
              className="inline-flex h-11 w-full items-center justify-center gap-2.5 whitespace-nowrap rounded-lg border border-[#DCDBD5] dark:border-[#2A332E] bg-white dark:bg-[#141916] px-4 py-2 text-sm font-medium text-[#131A15] dark:text-[#E7EEE9] hover:bg-[#F7F6F3] dark:hover:bg-[#1C231F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent,#0F5132)] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111513] cursor-pointer"
            >
              <GoogleMark className="size-4" />
              <span>{googleText}</span>
            </a>
          )}
        </div>
      </form>

      {/* Footer Link */}
      {footerText && footerLinkText && footerHref && (
        <div className="text-center text-sm text-[#646D67] dark:text-[#9BA69F]">
          <span>{footerText} </span>
          <Link
            href={footerHref}
            className="font-semibold text-[var(--accent,#0F5132)] dark:text-[#6EE7B7] hover:underline"
          >
            {footerLinkText}
          </Link>
        </div>
      )}
    </div>
  );

  if (embedded) {
    return card;
  }

  return (
    <section className="min-h-screen bg-[#F8F7F4] dark:bg-[#0A0E0B] flex items-center justify-center px-4 py-10">
      {card}
    </section>
  );
};

export { Login1 };
