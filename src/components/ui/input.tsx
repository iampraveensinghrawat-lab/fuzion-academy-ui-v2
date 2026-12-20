'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          'flex h-11 w-full rounded-lg border border-[#DCDBD5] dark:border-[#2A332E] bg-white dark:bg-[#111513] px-3.5 py-2 text-sm text-[#131A15] dark:text-[#E7EEE9] placeholder:text-[#7A847E] dark:placeholder:text-[#6E7A73] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent,#0F5132)] focus-visible:border-[var(--accent,#0F5132)] disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export { Input };
