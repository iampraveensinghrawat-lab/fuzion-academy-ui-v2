'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

interface ButtonProps {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'surface' | 'outline-white';
  size?: 'md' | 'lg';
  to?: string;
  href?: string;
  type?: 'button' | 'submit' | 'reset';
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
}

const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-sys-primary text-sys-on-primary hover:bg-sys-primary-hover',
  secondary:
    'bg-sys-surface-card border border-sys-outline-variant text-sys-on-surface hover:bg-sys-surface-alt hover:border-sys-primary/40',
  surface: 'bg-sys-surface-card text-sys-primary hover:bg-sys-surface-alt',
  'outline-white':
    'border border-sys-on-primary text-sys-on-primary hover:bg-sys-primary-hover',
};

const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
  md: 'px-gutter-lg py-2.5 text-label-lg',
  lg: 'px-gutter-xl py-3.5 text-label-lg',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  to,
  href,
  type = 'button',
  onClick,
  className = '',
  disabled = false,
}: ButtonProps) {
  const classes = `inline-flex items-center justify-center gap-gutter-sm rounded font-label transition-[color,background-color,border-color,transform] duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sys-primary whitespace-nowrap min-h-[44px] ${variantClasses[variant]} ${sizeClasses[size]} ${
    disabled ? 'opacity-50 cursor-not-allowed' : 'active:scale-[0.98]'
  } ${className}`;

  if (to) {
    return (
      <Link href={to} className={classes}>
        {children}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} className={classes}>
        {children}
      </a>
    );
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={classes}>
      {children}
    </button>
  );
}
