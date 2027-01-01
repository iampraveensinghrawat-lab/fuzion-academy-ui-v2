'use client';

import React from 'react';
import { ArrowRight, Play, Quote } from 'lucide-react';

export type CalmlyPastelTone = 'sage' | 'sky' | 'peach' | 'lavender';

const TONE_CLASSES: Record<
  CalmlyPastelTone,
  {
    card: string;
    iconWrap: string;
    barFill: string;
    barTrack: string;
    tile: string;
  }
> = {
  sage: {
    card: 'bg-[#EEF6EF] border-[#D6E8D8] dark:bg-emerald-500/12 dark:border-emerald-500/25',
    iconWrap:
      'bg-white/90 text-[#2F7D57] border-[#D6E8D8] dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30',
    barFill: 'bg-[#2F7D57] dark:bg-emerald-400',
    barTrack: 'bg-[#D6E8D8] dark:bg-emerald-500/20',
    tile: 'bg-[#EEF6EF] hover:bg-[#E4F0E6] border-[#D6E8D8] text-[#1E3A2B] dark:bg-emerald-500/12 dark:hover:bg-emerald-500/20 dark:border-emerald-500/25 dark:text-emerald-100',
  },
  sky: {
    card: 'bg-[#EAF3FC] border-[#CFE2F5] dark:bg-sky-500/12 dark:border-sky-500/25',
    iconWrap:
      'bg-white/90 text-[#2563EB] border-[#CFE2F5] dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30',
    barFill: 'bg-[#2563EB] dark:bg-sky-400',
    barTrack: 'bg-[#CFE2F5] dark:bg-sky-500/20',
    tile: 'bg-[#EAF3FC] hover:bg-[#DEECFA] border-[#CFE2F5] text-[#1E3A5F] dark:bg-sky-500/12 dark:hover:bg-sky-500/20 dark:border-sky-500/25 dark:text-sky-100',
  },
  peach: {
    card: 'bg-[#FEF1E6] border-[#F6DEC8] dark:bg-amber-500/12 dark:border-amber-500/25',
    iconWrap:
      'bg-white/90 text-[#EA580C] border-[#F6DEC8] dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30',
    barFill: 'bg-[#EA580C] dark:bg-amber-400',
    barTrack: 'bg-[#F6DEC8] dark:bg-amber-500/20',
    tile: 'bg-[#FEF1E6] hover:bg-[#FCE6D4] border-[#F6DEC8] text-[#5C2D12] dark:bg-amber-500/12 dark:hover:bg-amber-500/20 dark:border-amber-500/25 dark:text-amber-100',
  },
  lavender: {
    card: 'bg-[#F1EFFD] border-[#DDD8F8] dark:bg-indigo-500/12 dark:border-indigo-500/25',
    iconWrap:
      'bg-white/90 text-[#6366F1] border-[#DDD8F8] dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30',
    barFill: 'bg-[#6366F1] dark:bg-indigo-400',
    barTrack: 'bg-[#DDD8F8] dark:bg-indigo-500/20',
    tile: 'bg-[#F1EFFD] hover:bg-[#E7E3FA] border-[#DDD8F8] text-[#2E2A5C] dark:bg-indigo-500/12 dark:hover:bg-indigo-500/20 dark:border-indigo-500/25 dark:text-indigo-100',
  },
};

export interface CalmlyHeroBannerProps {
  eyebrow: string;
  headline: string;
  ctaLabel: string;
  onCtaClick: () => void;
  imageSrc?: string;
  imageAlt?: string;
  accentNote?: string;
}

export function CalmlyHeroBanner({
  eyebrow,
  headline,
  ctaLabel,
  onCtaClick,
  imageSrc = '/landing/coaching-studio.jpg',
  imageAlt = 'Focused student studying in a bright classroom',
  accentNote,
}: CalmlyHeroBannerProps) {
  return (
    <section
      className="relative overflow-hidden rounded-3xl border min-h-[192px] sm:min-h-[212px] flex items-center"
      style={{
        borderColor: 'var(--fernly-border)',
        backgroundColor: 'var(--fernly-surface)',
      }}
    >
      <img
        src={imageSrc}
        alt={imageAlt}
        width={1200}
        height={600}
        className="pointer-events-none absolute inset-y-0 right-0 h-full w-full sm:w-[68%] object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#eef5ee] via-[#f5f7ef]/95 to-[#f5f7ef]/25 dark:from-slate-900 dark:via-slate-900/92 dark:to-slate-900/35"
      />

      <div className="relative z-10 flex w-full max-w-[460px] flex-col items-start gap-3.5 p-5 sm:p-7">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]"
          style={{
            backgroundColor: 'rgba(255,255,255,0.75)',
            color: 'var(--fernly-accent-text)',
          }}
        >
          {eyebrow}
        </span>

        <h2 className="text-xl sm:text-[26px] font-extrabold leading-[1.2] tracking-tight text-slate-900 dark:text-slate-100">
          {headline}
        </h2>

        <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={onCtaClick}
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-900 shadow-sm ring-1 ring-slate-900/10 transition-transform hover:scale-[1.02] hover:shadow cursor-pointer dark:bg-white dark:text-slate-900"
          >
            <Play
              className="h-3.5 w-3.5 fill-current shrink-0"
              style={{ color: 'var(--fernly-accent)' }}
            />
            <span>{ctaLabel}</span>
          </button>
          {accentNote && (
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {accentNote}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

export interface CalmlyGoalCardProps {
  tone: CalmlyPastelTone;
  icon: React.ReactNode;
  value: string;
  label: string;
  percentage: number;
  onClick?: () => void;
}

export function CalmlyGoalCard({
  tone,
  icon,
  value,
  label,
  percentage,
  onClick,
}: CalmlyGoalCardProps) {
  const styles = TONE_CLASSES[tone];
  const clamped = Math.min(100, Math.max(0, Math.round(Number(percentage) || 0)));

  const content = (
    <>
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${styles.iconWrap}`}
      >
        {icon}
      </div>

      <div className="mt-3 min-w-0">
        <p className="truncate text-lg sm:text-xl font-extrabold leading-tight tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
          {value}
        </p>
        <p className="mt-0.5 truncate text-xs font-medium text-slate-600 dark:text-slate-300">
          {label}
        </p>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <div className={`h-1.5 flex-1 overflow-hidden rounded-full ${styles.barTrack}`}>
          <div
            className={`h-full rounded-full transition-all duration-500 ${styles.barFill}`}
            style={{ width: `${clamped}%` }}
          />
        </div>
        <span className="shrink-0 text-[10px] font-bold tabular-nums text-slate-600 dark:text-slate-300">
          {clamped}%
        </span>
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`flex h-full w-full min-w-0 flex-col rounded-2xl border p-3.5 sm:p-4 text-left transition-transform hover:-translate-y-0.5 cursor-pointer ${styles.card}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div className={`flex h-full w-full min-w-0 flex-col rounded-2xl border p-3.5 sm:p-4 ${styles.card}`}>
      {content}
    </div>
  );
}

export interface CalmlyRecommendedCardProps {
  title: string;
  subtitle: string;
  imageSrc: string;
  imageAlt: string;
  actionKind?: 'play' | 'arrow';
  badge?: string;
  onClick: () => void;
}

export function CalmlyRecommendedCard({
  title,
  subtitle,
  imageSrc,
  imageAlt,
  actionKind = 'arrow',
  badge,
  onClick,
}: CalmlyRecommendedCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
      }}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
        <img
          src={imageSrc}
          alt={imageAlt}
          width={640}
          height={400}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {badge && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-white/92 px-2 py-0.5 text-[10px] font-bold text-slate-800 shadow-sm dark:bg-slate-900/85 dark:text-slate-100">
            {badge}
          </span>
        )}
      </div>

      <div className="flex flex-1 items-center justify-between gap-2.5 p-3.5">
        <div className="min-w-0">
          <h3
            className="truncate text-sm font-bold leading-snug"
            style={{ color: 'var(--fernly-text)' }}
          >
            {title}
          </h3>
          <p
            className="mt-0.5 truncate text-[11px] font-medium"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            {subtitle}
          </p>
        </div>

        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors group-hover:text-white"
          style={{
            borderColor: 'var(--fernly-border)',
            color: 'var(--fernly-text)',
            backgroundColor: 'var(--fernly-canvas)',
          }}
        >
          {actionKind === 'play' ? (
            <Play className="h-3.5 w-3.5 fill-current" style={{ color: 'var(--fernly-accent)' }} />
          ) : (
            <ArrowRight className="h-3.5 w-3.5" style={{ color: 'var(--fernly-accent)' }} />
          )}
        </span>
      </div>
    </button>
  );
}

export interface CalmlyProgressRingCardProps {
  title?: string;
  percentage: number;
  statusTitle: string;
  statusSubtitle: string;
  viewDetailsLabel?: string;
  onViewDetails?: () => void;
}

export function CalmlyProgressRingCard({
  title = "Today's Progress",
  percentage,
  statusTitle,
  statusSubtitle,
  viewDetailsLabel = 'View Details',
  onViewDetails,
}: CalmlyProgressRingCardProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(Number(percentage) || 0)));
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <section
      className="rounded-3xl border p-5"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--fernly-accent) 9%, var(--fernly-surface))',
        borderColor: 'color-mix(in srgb, var(--fernly-accent) 22%, var(--fernly-border))',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          className="text-sm sm:text-base font-bold"
          style={{ color: 'var(--fernly-text)' }}
        >
          {title}
        </h2>
        {onViewDetails && (
          <button
            type="button"
            onClick={onViewDetails}
            className="text-xs font-semibold transition-opacity hover:opacity-75 cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--fernly-accent-text)' }}
          >
            {viewDetailsLabel}
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div className="relative h-24 w-24 shrink-0">
          <svg
            viewBox="0 0 100 100"
            className="h-full w-full -rotate-90"
            aria-label={`${clamped}% progress`}
            role="img"
          >
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="color-mix(in srgb, var(--fernly-accent) 18%, transparent)"
              strokeWidth="9"
            />
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="var(--fernly-accent)"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </svg>
          <span
            className="pointer-events-none absolute inset-0 flex items-center justify-center text-xl font-extrabold tabular-nums"
            style={{ color: 'var(--fernly-text)' }}
          >
            {clamped}%
          </span>
        </div>

        <div className="min-w-0 space-y-1">
          <p
            className="text-sm sm:text-base font-bold leading-snug"
            style={{ color: 'var(--fernly-text)' }}
          >
            {statusTitle}
          </p>
          <p
            className="text-xs leading-relaxed"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            {statusSubtitle}
          </p>
        </div>
      </div>
    </section>
  );
}

export interface CalmlyQuickActionItem {
  id: string;
  label: string;
  tone: CalmlyPastelTone;
  icon: React.ReactNode;
  onClick: () => void;
}

export interface CalmlyQuickActionsCardProps {
  title?: string;
  seeAllLabel?: string;
  onSeeAll?: () => void;
  items: CalmlyQuickActionItem[];
}

export function CalmlyQuickActionsCard({
  title = 'Quick Actions',
  seeAllLabel = 'See All',
  onSeeAll,
  items,
}: CalmlyQuickActionsCardProps) {
  return (
    <section
      className="rounded-3xl border p-5"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          className="text-sm sm:text-base font-bold"
          style={{ color: 'var(--fernly-text)' }}
        >
          {title}
        </h2>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs font-semibold transition-opacity hover:opacity-75 cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            {seeAllLabel}
          </button>
        )}
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2.5">
        {items.map((item) => {
          const styles = TONE_CLASSES[item.tone];
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`flex min-h-[56px] w-full min-w-0 items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-transform hover:-translate-y-0.5 cursor-pointer ${styles.tile}`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${styles.iconWrap}`}
              >
                {item.icon}
              </span>
              <span className="truncate text-xs font-bold leading-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export interface CalmlyUpcomingItem {
  id: string;
  time: string;
  title: string;
  dotColor: string;
  onClick?: () => void;
}

export interface CalmlyUpcomingQuoteCardProps {
  title?: string;
  viewAllLabel?: string;
  onViewAll?: () => void;
  items: CalmlyUpcomingItem[];
  emptyMessage?: string;
  quote: string;
}

export function CalmlyUpcomingQuoteCard({
  title = 'Upcoming',
  viewAllLabel = 'View All',
  onViewAll,
  items,
  emptyMessage = 'No classes or deadlines scheduled today.',
  quote,
}: CalmlyUpcomingQuoteCardProps) {
  return (
    <section
      className="rounded-3xl border p-5"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          className="text-sm sm:text-base font-bold"
          style={{ color: 'var(--fernly-text)' }}
        >
          {title}
        </h2>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-semibold transition-opacity hover:opacity-75 cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            {viewAllLabel}
          </button>
        )}
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-12">
        <div className="min-w-0 sm:col-span-7">
          {items.length === 0 ? (
            <p
              className="rounded-2xl border border-dashed px-3.5 py-4 text-xs leading-relaxed"
              style={{
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text-muted)',
              }}
            >
              {emptyMessage}
            </p>
          ) : (
            <div className="relative space-y-3 pl-4">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2 left-[5px] top-2 w-px"
                style={{ backgroundColor: 'var(--fernly-border)' }}
              />
              {items.map((item) => {
                const body = (
                  <div className="flex min-w-0 flex-col">
                    <span
                      className="text-[10px] font-bold tabular-nums uppercase tracking-wide"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      {item.time}
                    </span>
                    <span
                      className="truncate text-xs font-semibold leading-snug"
                      style={{ color: 'var(--fernly-text)' }}
                    >
                      {item.title}
                    </span>
                  </div>
                );

                return (
                  <div key={item.id} className="relative flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[15px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900"
                      style={{ backgroundColor: item.dotColor }}
                    />
                    {item.onClick ? (
                      <button
                        type="button"
                        onClick={item.onClick}
                        className="w-full min-w-0 text-left transition-opacity hover:opacity-80 cursor-pointer"
                      >
                        {body}
                      </button>
                    ) : (
                      <div className="w-full min-w-0">{body}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div
          className="flex min-w-0 flex-col justify-center gap-1.5 rounded-2xl border p-3.5 sm:col-span-5"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--fernly-accent) 8%, var(--fernly-surface))',
            borderColor: 'color-mix(in srgb, var(--fernly-accent) 18%, var(--fernly-border))',
          }}
        >
          <Quote
            className="h-4 w-4 shrink-0 opacity-70"
            style={{ color: 'var(--fernly-accent-text)' }}
          />
          <p
            className="text-xs font-medium leading-relaxed italic"
            style={{ color: 'var(--fernly-text)' }}
          >
            {quote}
          </p>
        </div>
      </div>
    </section>
  );
}
