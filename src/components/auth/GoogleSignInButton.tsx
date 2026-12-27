'use client';

import React from 'react';
import { GoogleMark } from '@/components/ui/login-1';
import { useTenantBranding } from '@/lib/useTenantBranding';

export interface GoogleSignInButtonProps {
  role: 'student' | 'teacher' | 'parent';
  intent: 'login' | 'signup';
  label?: string;
}

export default function GoogleSignInButton({
  role,
  intent,
  label,
}: GoogleSignInButtonProps) {
  const brand = useTenantBranding();
  const text = label || (intent === 'signup' ? 'Sign up with Google' : 'Continue with Google');
  const academyParam = brand.slug ? `&academy=${encodeURIComponent(brand.slug)}` : '';

  return (
    <a
      href={`/api/auth/google/start?role=${role}&intent=${intent}${academyParam}`}
      className="h-11 w-full px-4 rounded-lg border border-[#DCDBD5] dark:border-[#2A332E] bg-white dark:bg-[#141916] hover:bg-[#F7F6F3] dark:hover:bg-[#1C231F] text-[#131A15] dark:text-[#E7EEE9] font-medium text-sm transition-colors flex items-center justify-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent,#0F5132)] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111513] cursor-pointer"
    >
      <GoogleMark className="size-4" />
      <span>{text}</span>
    </a>
  );
}
