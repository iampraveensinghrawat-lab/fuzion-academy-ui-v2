'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Flame, Play, Quote, Trophy } from 'lucide-react';

export type CalmlyPastelTone = 'sage' | 'sky' | 'peach' | 'lavender';

const TONE_HEX: Record<CalmlyPastelTone, string> = {
  sage: '#10B981',
  sky: '#38BDF8',
  peach: '#F59E0B',
  lavender: '#818CF8',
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
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, var(--fernly-surface) 0%, color-mix(in srgb, var(--fernly-surface) 93%, transparent) 46%, color-mix(in srgb, var(--fernly-surface) 22%, transparent) 100%)',
        }}
      />

      <div className="relative z-10 flex w-full max-w-[460px] flex-col items-start gap-3.5 p-5 sm:p-7">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]"
          style={{
            backgroundColor: 'var(--fernly-accent-soft)',
            border: '1px solid color-mix(in srgb, var(--fernly-accent) 30%, transparent)',
            color: 'var(--fernly-accent-text)',
          }}
        >
          {eyebrow}
        </span>

        <h2
          className="text-xl sm:text-[26px] font-extrabold leading-[1.2] tracking-tight"
          style={{ color: 'var(--fernly-text)' }}
        >
          {headline}
        </h2>

        <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={onCtaClick}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition-transform hover:scale-[1.02] hover:opacity-95 cursor-pointer"
            style={{ backgroundColor: 'var(--fernly-accent)', color: '#FFFFFF' }}
          >
            <Play className="h-3.5 w-3.5 fill-current shrink-0 text-white" />
            <span>{ctaLabel}</span>
          </button>
          {accentNote && (
            <span
              className="text-[11px] font-semibold"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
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
  subLabel?: string;
  percentage: number;
  onClick?: () => void;
}

export function CalmlyGoalCard({
  tone,
  icon,
  value,
  label,
  subLabel,
  percentage,
  onClick,
}: CalmlyGoalCardProps) {
  const toneHex = TONE_HEX[tone];
  const clamped = Math.min(100, Math.max(0, Math.round(Number(percentage) || 0)));

  const cardStyle: React.CSSProperties = {
    backgroundColor: `color-mix(in srgb, ${toneHex} 11%, var(--fernly-surface))`,
    borderColor: `color-mix(in srgb, ${toneHex} 26%, var(--fernly-border))`,
  };

  const content = (
    <>
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
        style={{
          backgroundColor: `color-mix(in srgb, ${toneHex} 16%, var(--fernly-surface))`,
          borderColor: `color-mix(in srgb, ${toneHex} 30%, var(--fernly-border))`,
          color: toneHex,
        }}
      >
        {icon}
      </div>

      <div className="mt-3 min-w-0">
        <p
          className="truncate text-lg sm:text-xl font-extrabold leading-tight tracking-tight tabular-nums"
          style={{ color: 'var(--fernly-text)' }}
        >
          {value}
        </p>
        <p
          className="mt-0.5 truncate text-xs font-medium"
          style={{ color: 'var(--fernly-text-muted)' }}
        >
          {label}
        </p>
        {subLabel && (
          <p
            className="mt-0.5 truncate text-[10px] font-semibold tabular-nums opacity-85"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            {subLabel}
          </p>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <div
          className="h-1.5 flex-1 overflow-hidden rounded-full"
          style={{ backgroundColor: `color-mix(in srgb, ${toneHex} 22%, var(--fernly-border))` }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${clamped}%`, backgroundColor: toneHex }}
          />
        </div>
        <span
          className="shrink-0 text-[10px] font-bold tabular-nums"
          style={{ color: 'var(--fernly-text-muted)' }}
        >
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
        className="flex h-full w-full min-w-0 flex-col rounded-2xl border p-3.5 sm:p-4 text-left transition-transform hover:-translate-y-0.5 cursor-pointer"
        style={cardStyle}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className="flex h-full w-full min-w-0 flex-col rounded-2xl border p-3.5 sm:p-4"
      style={cardStyle}
    >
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
          <span
            className="absolute left-2.5 top-2.5 rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-sm backdrop-blur-sm"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--fernly-surface) 90%, transparent)',
              color: 'var(--fernly-text)',
              borderColor: 'var(--fernly-border)',
            }}
          >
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
          const toneHex = TONE_HEX[item.tone];
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="flex min-h-[56px] w-full min-w-0 items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:brightness-95 cursor-pointer"
              style={{
                backgroundColor: `color-mix(in srgb, ${toneHex} 11%, var(--fernly-surface))`,
                borderColor: `color-mix(in srgb, ${toneHex} 26%, var(--fernly-border))`,
                color: 'var(--fernly-text)',
              }}
            >
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: `color-mix(in srgb, ${toneHex} 16%, var(--fernly-surface))`,
                  borderColor: `color-mix(in srgb, ${toneHex} 30%, var(--fernly-border))`,
                  color: toneHex,
                }}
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

export interface CalmlyWeekDayStatus {
  key: string;
  label: string;
  active: boolean;
  isToday?: boolean;
}

export interface CalmlyXpStreakCardProps {
  xp: number;
  level: number;
  xpToNextLevel: number;
  levelProgressPct: number;
  streakDays: number;
  weekDays: CalmlyWeekDayStatus[];
  onOpenLeaderboard?: () => void;
}

export function CalmlyXpStreakCard({
  xp,
  level,
  xpToNextLevel,
  levelProgressPct,
  streakDays,
  weekDays,
  onOpenLeaderboard,
}: CalmlyXpStreakCardProps) {
  const clampedPct = Math.min(100, Math.max(0, Math.round(Number(levelProgressPct) || 0)));
  const sageHex = TONE_HEX.sage;
  const amberHex = TONE_HEX.peach;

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
          XP &amp; Streak
        </h2>
        {onOpenLeaderboard && (
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1 text-xs font-semibold transition-opacity hover:opacity-75 cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--fernly-accent-text)' }}
          >
            <span>Leaderboard</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* XP & Level tile */}
        <div
          className="flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border p-3.5"
          style={{
            backgroundColor: `color-mix(in srgb, ${sageHex} 11%, var(--fernly-surface))`,
            borderColor: `color-mix(in srgb, ${sageHex} 26%, var(--fernly-border))`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: `color-mix(in srgb, ${sageHex} 16%, var(--fernly-surface))`,
                borderColor: `color-mix(in srgb, ${sageHex} 30%, var(--fernly-border))`,
                color: sageHex,
              }}
            >
              <Trophy className="h-4 w-4" />
            </span>
            <span
              className="rounded-full border px-2 py-0.5 text-[10px] font-bold tabular-nums whitespace-nowrap"
              style={{
                backgroundColor: `color-mix(in srgb, ${sageHex} 16%, var(--fernly-surface))`,
                borderColor: `color-mix(in srgb, ${sageHex} 28%, var(--fernly-border))`,
                color: 'var(--fernly-text)',
              }}
            >
              Level {level}
            </span>
          </div>

          <div className="min-w-0">
            <p
              className="truncate text-lg sm:text-xl font-extrabold leading-tight tracking-tight tabular-nums"
              style={{ color: 'var(--fernly-text)' }}
            >
              {xp.toLocaleString()} XP
            </p>
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: `color-mix(in srgb, ${sageHex} 22%, var(--fernly-border))` }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${clampedPct}%`, backgroundColor: sageHex }}
              />
            </div>
            <p
              className="mt-1.5 truncate text-[10px] font-semibold tabular-nums"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              {xpToNextLevel.toLocaleString()} XP to Level {level + 1}
            </p>
          </div>
        </div>

        {/* Active Streak tile */}
        <div
          className="flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border p-3.5"
          style={{
            backgroundColor: `color-mix(in srgb, ${amberHex} 11%, var(--fernly-surface))`,
            borderColor: `color-mix(in srgb, ${amberHex} 26%, var(--fernly-border))`,
          }}
        >
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: `color-mix(in srgb, ${amberHex} 16%, var(--fernly-surface))`,
              borderColor: `color-mix(in srgb, ${amberHex} 30%, var(--fernly-border))`,
              color: amberHex,
            }}
          >
            <Flame className="h-4 w-4" />
          </span>

          <div className="min-w-0">
            <p
              className="truncate text-lg sm:text-xl font-extrabold leading-tight tracking-tight tabular-nums"
              style={{ color: 'var(--fernly-text)' }}
            >
              {streakDays} {streakDays === 1 ? 'Day' : 'Days'}
            </p>
            <p
              className="mt-0.5 truncate text-[11px] font-medium"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              Active Streak
            </p>

            <div className="mt-2.5 flex items-center justify-between gap-1" aria-label="Weekly visit streak">
              {weekDays.map((day) => (
                <span
                  key={day.key}
                  title={`${day.label}${day.active ? ' — Active' : day.isToday ? ' — Today' : ''}`}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9px] font-bold"
                  style={
                    day.active
                      ? {
                          backgroundColor: amberHex,
                          borderColor: amberHex,
                          color: '#FFFFFF',
                        }
                      : day.isToday
                        ? {
                            backgroundColor: 'var(--fernly-surface)',
                            borderColor: amberHex,
                            color: amberHex,
                          }
                        : {
                            backgroundColor: 'transparent',
                            borderColor: `color-mix(in srgb, ${amberHex} 28%, var(--fernly-border))`,
                            color: 'var(--fernly-text-muted)',
                          }
                  }
                >
                  {day.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export interface CalmlyResourceCardItem {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  tone: CalmlyPastelTone;
  icon: React.ReactNode;
  href?: string;
  external?: boolean;
  onClick?: () => void;
}

export interface CalmlyResourcesGridProps {
  title?: string;
  subtitle?: string;
  items: CalmlyResourceCardItem[];
}

export function CalmlyResourcesGrid({
  title = 'Center & Resources',
  subtitle = 'Quick support & learning shortcuts',
  items,
}: CalmlyResourcesGridProps) {
  if (items.length === 0) return null;

  return (
    <section
      className="rounded-3xl border p-4 sm:p-5"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
      }}
    >
      <div className="min-w-0 space-y-0.5">
        <h2
          className="text-sm sm:text-base font-bold tracking-tight"
          style={{ color: 'var(--fernly-text)' }}
        >
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs font-medium" style={{ color: 'var(--fernly-text-muted)' }}>
            {subtitle}
          </p>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => {
          const toneHex = TONE_HEX[item.tone];
          const cardStyle: React.CSSProperties = {
            backgroundColor: `color-mix(in srgb, ${toneHex} 11%, var(--fernly-surface))`,
            borderColor: `color-mix(in srgb, ${toneHex} 26%, var(--fernly-border))`,
          };

          const cardInner = (
            <>
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: `color-mix(in srgb, ${toneHex} 16%, var(--fernly-surface))`,
                  borderColor: `color-mix(in srgb, ${toneHex} 30%, var(--fernly-border))`,
                  color: toneHex,
                }}
              >
                {item.icon}
              </span>

              <div className="mt-3 min-w-0 flex-1">
                <h3
                  className="truncate text-sm font-bold leading-snug"
                  style={{ color: 'var(--fernly-text)' }}
                >
                  {item.title}
                </h3>
                <p
                  className="mt-0.5 truncate text-[11px] font-medium"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  {item.subtitle}
                </p>
              </div>

              <span
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold"
                style={{ color: toneHex }}
              >
                <span>{item.ctaLabel}</span>
                {item.external ? (
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                )}
              </span>
            </>
          );

          const sharedClass =
            'flex h-full w-full min-w-0 flex-col rounded-2xl border p-4 text-left transition-transform hover:-translate-y-0.5 cursor-pointer';

          if (item.href && item.external) {
            return (
              <a
                key={item.id}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className={sharedClass}
                style={cardStyle}
              >
                {cardInner}
              </a>
            );
          }

          if (item.href) {
            return (
              <Link key={item.id} href={item.href} className={sharedClass} style={cardStyle}>
                {cardInner}
              </Link>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={sharedClass}
              style={cardStyle}
            >
              {cardInner}
            </button>
          );
        })}
      </div>
    </section>
  );
}
