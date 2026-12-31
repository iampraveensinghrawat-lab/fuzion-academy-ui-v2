'use client';

import type { ReactNode } from 'react';

interface BadgeProps {
  children: ReactNode;
  variant?: 'primary' | 'surface' | 'dark' | 'success';
  className?: string;
}

const badgeStyles: Record<NonNullable<BadgeProps['variant']>, string> = {
  primary: 'bg-sys-primary-container text-sys-on-primary-container',
  surface: 'bg-sys-surface-card border border-sys-outline-variant text-sys-primary',
  dark: 'bg-sys-primary-container text-sys-on-primary-container',
  success: 'bg-sys-success/15 text-sys-success border border-sys-success/25',
};

export function Badge({ children, variant = 'primary', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm ${badgeStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
