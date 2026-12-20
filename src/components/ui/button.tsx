'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'outline' | 'ghost';
  size?: 'default' | 'sm' | 'lg';
}

const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
  default:
    'bg-[var(--accent,#0F5132)] text-white hover:opacity-92 shadow-2xs',
  outline:
    'border border-[#DCDBD5] dark:border-[#2A332E] bg-white dark:bg-[#141916] text-[#131A15] dark:text-[#E7EEE9] hover:bg-[#F7F6F3] dark:hover:bg-[#1C231F]',
  ghost:
    'text-[#131A15] dark:text-[#E7EEE9] hover:bg-[#F0EFEA] dark:hover:bg-[#1C231F]',
};

const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
  default: 'h-11 px-4 py-2',
  sm: 'h-9 px-3 text-xs',
  lg: 'h-12 px-6',
};

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', type = 'button', ...props }, ref) => {
    return (
      <button
        type={type}
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent,#0F5132)] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111513] disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button };
