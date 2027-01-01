'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChevronRight,
  ExternalLink,
  Flame,
  Minus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

/* -------------------------------------------------------------------------- */
/* 1. BentoKpiCard                                                            */
/* -------------------------------------------------------------------------- */

export interface BentoKpiCardTrend {
  text: string;
  direction: 'up' | 'down' | 'neutral';
}

export interface BentoKpiCardProps {
  icon: React.ReactNode;
  value: string | number;
  label: string;
  trend?: BentoKpiCardTrend;
  onViewDetails?: () => void;
  viewDetailsHref?: string;
  viewDetailsLabel?: string;
  accentBadge?: string;
}

export function BentoKpiCard({
  icon,
  value,
  label,
  trend,
  onViewDetails,
  viewDetailsHref,
  viewDetailsLabel = 'View Details',
  accentBadge,
}: BentoKpiCardProps) {
  const trendColorClass =
    trend?.direction === 'up'
      ? 'text-emerald-600 dark:text-emerald-400'
      : trend?.direction === 'down'
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-[var(--fernly-text-muted)]';

  const TrendIcon =
    trend?.direction === 'up'
      ? TrendingUp
      : trend?.direction === 'down'
        ? TrendingDown
        : Minus;

  const hasFooter = Boolean(onViewDetails || viewDetailsHref);

  return (
    <div
      className="group relative flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-4 sm:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
        color: 'var(--fernly-text)',
      }}
    >
      <div className="min-w-0 space-y-3.5">
        {/* Top Row: Icon chip + optional accent badge */}
        <div className="flex items-start justify-between gap-2">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105"
            style={{
              backgroundColor: 'var(--fernly-accent-soft)',
              borderColor: 'var(--fernly-accent-border)',
              color: 'var(--fernly-accent-text)',
            }}
          >
            {icon}
          </div>

          {accentBadge && (
            <span
              className="inline-flex max-w-[140px] items-center truncate rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide"
              style={{
                backgroundColor: 'var(--fernly-accent-soft)',
                borderColor: 'var(--fernly-accent-border)',
                color: 'var(--fernly-accent-text)',
              }}
            >
              {accentBadge}
            </span>
          )}
        </div>

        {/* Value & Label */}
        <div className="min-w-0 space-y-1">
          <p className="truncate text-2xl sm:text-[28px] font-extrabold leading-none tracking-tight tabular-nums">
            {value}
          </p>
          <p
            className="truncate text-xs sm:text-[13px] font-medium"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            {label}
          </p>
        </div>

        {/* Trend Row */}
        {trend && (
          <div className={`flex min-w-0 items-center gap-1.5 text-[11px] sm:text-xs font-semibold ${trendColorClass}`}>
            <TrendIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{trend.text}</span>
          </div>
        )}
      </div>

      {/* Footer Action */}
      {hasFooter && (
        <div
          className="mt-4 border-t pt-3"
          style={{ borderColor: 'var(--fernly-border)' }}
        >
          {onViewDetails ? (
            <button
              type="button"
              onClick={onViewDetails}
              className="inline-flex w-full items-center justify-between gap-2 text-xs font-semibold transition-colors hover:opacity-80 cursor-pointer"
              style={{ color: 'var(--fernly-accent-text)' }}
            >
              <span className="truncate">{viewDetailsLabel}</span>
              <ArrowRight
                className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          ) : viewDetailsHref ? (
            <Link
              href={viewDetailsHref}
              className="inline-flex w-full items-center justify-between gap-2 text-xs font-semibold transition-colors hover:opacity-80"
              style={{ color: 'var(--fernly-accent-text)' }}
            >
              <span className="truncate">{viewDetailsLabel}</span>
              <ArrowRight
                className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. BentoBarChartCard                                                       */
/* -------------------------------------------------------------------------- */

export interface BentoBarChartDatum {
  label: string;
  value: number;
  displayValue?: string;
}

export interface BentoBarChartRange {
  id: string;
  label: string;
  data: BentoBarChartDatum[];
}

export interface BentoBarChartCardProps {
  title: string;
  subtitle?: string;
  summaryBadges?: Array<{ label: string; tone?: 'accent' | 'neutral' }>;
  ranges: BentoBarChartRange[];
  defaultRangeId?: string;
  emptyMessage?: string;
}

export function BentoBarChartCard({
  title,
  subtitle,
  summaryBadges,
  ranges,
  defaultRangeId,
  emptyMessage = 'No activity recorded for this period yet.',
}: BentoBarChartCardProps) {
  const fallbackId = ranges[0]?.id ?? '';
  const [selectedRangeId, setSelectedRangeId] = useState<string>(
    defaultRangeId && ranges.some((r) => r.id === defaultRangeId)
      ? defaultRangeId
      : fallbackId
  );

  const activeRange = useMemo(() => {
    return (
      ranges.find((r) => r.id === selectedRangeId) ??
      ranges.find((r) => r.id === defaultRangeId) ??
      ranges[0]
    );
  }, [ranges, selectedRangeId, defaultRangeId]);

  const data = useMemo(() => activeRange?.data ?? [], [activeRange]);

  const { maxVal, peakIndex, hasPositiveValue } = useMemo(() => {
    let max = 0;
    let pIdx = -1;
    for (let i = 0; i < data.length; i++) {
      const val = Number.isFinite(data[i].value) ? Math.max(0, data[i].value) : 0;
      if (val > max) {
        max = val;
        pIdx = i;
      }
    }
    return { maxVal: max, peakIndex: pIdx, hasPositiveValue: max > 0 };
  }, [data]);

  const peakItem = peakIndex >= 0 ? data[peakIndex] : null;
  const peakText =
    peakItem?.displayValue ?? (peakItem ? peakItem.value.toLocaleString() : '');

  return (
    <div
      className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-3xl border p-4 sm:p-5 transition-colors"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
        color: 'var(--fernly-text)',
      }}
    >
      {/* Header + Segmented Switcher */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <h3 className="truncate text-sm sm:text-base font-bold tracking-tight">
            {title}
          </h3>
          {summaryBadges && summaryBadges.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {summaryBadges.map((badge, idx) => (
                <span
                  key={`${badge.label}-${idx}`}
                  className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold tabular-nums whitespace-nowrap"
                  style={
                    badge.tone === 'accent'
                      ? {
                          backgroundColor: 'var(--fernly-accent-soft)',
                          borderColor: 'var(--fernly-accent-border)',
                          color: 'var(--fernly-accent-text)',
                        }
                      : {
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }
                  }
                >
                  {badge.label}
                </span>
              ))}
            </div>
          ) : (
            subtitle && (
              <p
                className="text-xs leading-snug"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                {subtitle}
              </p>
            )
          )}
        </div>

        {ranges.length > 1 && (
          <div
            role="tablist"
            aria-label={`${title} timeframe`}
            className="inline-flex max-w-full shrink-0 flex-wrap items-center gap-1 rounded-xl border p-1"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            {ranges.map((range) => {
              const isActive = activeRange?.id === range.id;
              return (
                <button
                  key={range.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedRangeId(range.id)}
                  className="rounded-lg px-2.5 sm:px-3 py-1 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--fernly-surface)',
                          color: 'var(--fernly-accent-text)',
                          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
                        }
                      : {
                          color: 'var(--fernly-text-muted)',
                        }
                  }
                >
                  {range.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Chart Area or Empty State */}
      {!hasPositiveValue || data.length === 0 ? (
        <div
          className="flex min-h-[210px] w-full flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center"
          style={{
            backgroundColor: 'var(--fernly-canvas)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div
            className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full"
            style={{
              backgroundColor: 'var(--fernly-accent-soft)',
              color: 'var(--fernly-accent-text)',
            }}
          >
            <Flame className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="max-w-xs text-xs font-medium" style={{ color: 'var(--fernly-text-muted)' }}>
            {emptyMessage}
          </p>
        </div>
      ) : (
        <div className="relative min-w-0 pt-9">
          {/* Subtle Horizontal Gridlines */}
          <div className="pointer-events-none absolute inset-x-0 top-9 bottom-7 flex flex-col justify-between">
            {[0, 1, 2, 3].map((line) => (
              <div
                key={line}
                className="w-full border-t border-dashed opacity-70"
                style={{ borderColor: 'var(--fernly-border)' }}
              />
            ))}
          </div>

          {/* Bars Row */}
          <div
            className="relative z-10 flex h-[180px] sm:h-[200px] w-full items-end justify-between gap-1.5 sm:gap-2.5"
            role="img"
            aria-label={`${title} bar chart showing peak ${peakText}`}
          >
            {data.map((datum, idx) => {
              const safeVal = Number.isFinite(datum.value) ? Math.max(0, datum.value) : 0;
              const pct = maxVal > 0 ? (safeVal / maxVal) * 100 : 0;
              const barHeight = safeVal > 0 ? Math.max(pct, 8) : 3;
              const isPeak = idx === peakIndex && safeVal > 0;
              const labelText = datum.displayValue ?? safeVal.toLocaleString();

              // Keep peak pill safely inside card bounds on edge bars
              const pillPositionClass =
                idx === 0
                  ? 'left-0 translate-x-0'
                  : idx === data.length - 1
                    ? 'right-0 translate-x-0'
                    : 'left-1/2 -translate-x-1/2';

              return (
                <div
                  key={`${activeRange?.id ?? 'r'}-${datum.label}-${idx}`}
                  className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                >
                  {/* Floating Peak Callout Pill */}
                  {isPeak && (
                    <div
                      className={`pointer-events-none absolute z-20 inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-sm tabular-nums transition-all duration-300 ${pillPositionClass}`}
                      style={{
                        bottom: `calc(${barHeight}% + 6px)`,
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-accent-border)',
                        color: 'var(--fernly-accent-text)',
                      }}
                    >
                      <Flame className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{peakText}</span>
                    </div>
                  )}

                  {/* Hover Tooltip (non-peak bars) */}
                  {!isPeak && safeVal > 0 && (
                    <div
                      className="pointer-events-none absolute z-20 hidden -translate-x-1/2 left-1/2 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold shadow-sm tabular-nums group-hover:block"
                      style={{
                        bottom: `calc(${barHeight}% + 6px)`,
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    >
                      {labelText}
                    </div>
                  )}

                  {/* Soft-gradient vertical bar */}
                  <div
                    title={`${datum.label}: ${labelText}`}
                    className="w-full max-w-[44px] rounded-t-lg sm:rounded-t-xl transition-all duration-500 ease-out group-hover:brightness-95 dark:group-hover:brightness-110"
                    style={
                      safeVal <= 0
                        ? {
                            height: `${barHeight}%`,
                            backgroundColor: 'var(--fernly-border)',
                            opacity: 0.45,
                          }
                        : isPeak
                          ? {
                              height: `${barHeight}%`,
                              background:
                                'linear-gradient(180deg, var(--fernly-accent) 0%, color-mix(in srgb, var(--fernly-accent) 62%, transparent) 100%)',
                              boxShadow:
                                '0 6px 16px -6px color-mix(in srgb, var(--fernly-accent) 55%, transparent)',
                            }
                          : {
                              height: `${barHeight}%`,
                              background:
                                'linear-gradient(180deg, color-mix(in srgb, var(--fernly-accent) 58%, transparent) 0%, color-mix(in srgb, var(--fernly-accent) 18%, transparent) 100%)',
                            }
                    }
                  />
                </div>
              );
            })}
          </div>

          {/* X-Axis Labels */}
          <div className="mt-2.5 flex w-full items-center justify-between gap-1.5 sm:gap-2.5">
            {data.map((datum, idx) => {
              const isPeak = idx === peakIndex && datum.value > 0;
              return (
                <span
                  key={`${activeRange?.id ?? 'r'}-lbl-${datum.label}-${idx}`}
                  className="min-w-0 flex-1 truncate text-center text-[10px] sm:text-[11px] font-medium"
                  style={{
                    color: isPeak ? 'var(--fernly-text)' : 'var(--fernly-text-muted)',
                    fontWeight: isPeak ? 700 : 500,
                  }}
                >
                  {datum.label}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. BentoRadialGaugeCard                                                    */
/* -------------------------------------------------------------------------- */

export interface BentoRadialGaugeItem {
  label: string;
  count: number | string;
  color: string;
}

export interface BentoRadialGaugeCardProps {
  title: string;
  subtitle?: string;
  percentage: number;
  centerLabel: string;
  items: BentoRadialGaugeItem[];
}

export function BentoRadialGaugeCard({
  title,
  subtitle,
  percentage,
  centerLabel,
  items,
}: BentoRadialGaugeCardProps) {
  const clampedPct = Number.isFinite(percentage)
    ? Math.max(0, Math.min(100, Math.round(percentage)))
    : 0;

  const totalTicks = 32;
  const filledTicks = Math.round((clampedPct / 100) * totalTicks);

  // SVG Semi-circle tick geometry
  const cx = 120;
  const cy = 114;
  const innerR = 72;
  const outerR = 96;

  const ticks = useMemo(() => {
    const result: Array<{
      index: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      isFilled: boolean;
      progress: number;
    }> = [];

    for (let i = 0; i < totalTicks; i++) {
      // Sweep from 180deg (left) to 0deg (right)
      const t = i / (totalTicks - 1);
      const angleRad = Math.PI * (1 - t);
      const x1 = cx + Math.cos(angleRad) * innerR;
      const y1 = cy - Math.sin(angleRad) * innerR;
      const x2 = cx + Math.cos(angleRad) * outerR;
      const y2 = cy - Math.sin(angleRad) * outerR;

      result.push({
        index: i,
        x1,
        y1,
        x2,
        y2,
        isFilled: i < filledTicks,
        progress: t,
      });
    }
    return result;
  }, [filledTicks]);

  return (
    <div
      className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-4 sm:p-5 transition-colors"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
        color: 'var(--fernly-text)',
      }}
    >
      {/* Header */}
      <div className="mb-4 min-w-0 space-y-0.5">
        <h3 className="truncate text-sm sm:text-base font-bold tracking-tight">
          {title}
        </h3>
        {subtitle && (
          <p
            className="text-xs leading-snug"
            style={{ color: 'var(--fernly-text-muted)' }}
          >
            {subtitle}
          </p>
        )}
      </div>

      {/* Body: Legend (Left) + Segmented Semi-Circle Gauge (Right) */}
      <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-12">
        {/* Left: Color-coded breakdown rows */}
        <div className="min-w-0 space-y-2.5 sm:col-span-6">
          {items.map((item, idx) => (
            <div
              key={`${item.label}-${idx}`}
              className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2 transition-colors"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span
                  className="truncate text-xs font-medium"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  {item.label}
                </span>
              </span>
              <span className="shrink-0 text-sm font-bold tabular-nums">
                {item.count}
              </span>
            </div>
          ))}
        </div>

        {/* Right: Crisp SVG Segmented Semi-Circle Radial Gauge */}
        <div className="flex flex-col items-center justify-center sm:col-span-6">
          <div className="relative w-full max-w-[240px]">
            <svg
              viewBox="0 0 240 132"
              className="h-auto w-full overflow-visible"
              role="img"
              aria-label={`${centerLabel}: ${clampedPct}%`}
            >
              {ticks.map((tick) => {
                const mixWeight = Math.round(52 + tick.progress * 48);
                const strokeColor = tick.isFilled
                  ? `color-mix(in srgb, var(--fernly-accent) ${mixWeight}%, #10b981)`
                  : 'var(--fernly-border)';

                return (
                  <line
                    key={tick.index}
                    x1={tick.x1.toFixed(2)}
                    y1={tick.y1.toFixed(2)}
                    x2={tick.x2.toFixed(2)}
                    y2={tick.y2.toFixed(2)}
                    stroke={strokeColor}
                    strokeWidth={4.5}
                    strokeLinecap="round"
                    style={{
                      opacity: tick.isFilled ? 1 : 0.65,
                      transition: 'stroke 240ms ease, opacity 240ms ease',
                    }}
                  />
                );
              })}

              <text
                x={cx}
                y={cy - 14}
                textAnchor="middle"
                className="fill-current text-[34px] font-extrabold tracking-tight"
                style={{
                  fill: 'var(--fernly-text)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {clampedPct}%
              </text>
              <text
                x={cx}
                y={cy + 8}
                textAnchor="middle"
                className="text-[11px] font-semibold"
                style={{ fill: 'var(--fernly-text-muted)' }}
              >
                {centerLabel}
              </text>
            </svg>

            <div
              className="mt-1 flex items-center justify-between px-3 text-[10px] font-semibold tabular-nums"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              <span>0%</span>
              <span>100%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. BentoTaskListCard                                                       */
/* -------------------------------------------------------------------------- */

export type BentoTaskStatus = 'complete' | 'in_progress' | 'pending';

export interface BentoTaskListItem {
  id: string;
  title: string;
  subtitle?: string;
  status: BentoTaskStatus;
  statusLabel?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
}

export interface BentoTaskListCardProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  items: BentoTaskListItem[];
  emptyMessage?: string;
  footer?: React.ReactNode;
}

const STATUS_STYLES: Record<
  BentoTaskStatus,
  { defaultLabel: string; className: string }
> = {
  complete: {
    defaultLabel: 'Complete',
    className:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  in_progress: {
    defaultLabel: 'In Progress',
    className:
      'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  pending: {
    defaultLabel: 'Pending',
    className:
      'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
};

export function BentoTaskListCard({
  title,
  actionLabel,
  onAction,
  items,
  emptyMessage = 'Nothing pending right now.',
  footer,
}: BentoTaskListCardProps) {
  return (
    <div
      className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-3xl border p-4 sm:p-5 transition-colors"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
        color: 'var(--fernly-text)',
      }}
    >
      <div className="flex flex-1 flex-col min-w-0">
        {/* Header */}
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm sm:text-base font-bold tracking-tight">
          {title}
        </h3>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold transition-opacity hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--fernly-accent-text)' }}
          >
            {actionLabel}
          </button>
        )}
      </div>

      {/* Rows */}
      {items.length === 0 ? (
        <div
          className="flex flex-1 min-h-[160px] items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center text-xs font-medium"
          style={{
            backgroundColor: 'var(--fernly-canvas)',
            borderColor: 'var(--fernly-border)',
            color: 'var(--fernly-text-muted)',
          }}
        >
          {emptyMessage}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((item) => {
            const statusCfg = STATUS_STYLES[item.status] ?? STATUS_STYLES.pending;
            const pillLabel = item.statusLabel ?? statusCfg.defaultLabel;

            const inner = (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                  {item.icon && (
                    <div
                      className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border"
                      style={{
                        backgroundColor: 'var(--fernly-accent-soft)',
                        borderColor: 'var(--fernly-accent-border)',
                        color: 'var(--fernly-accent-text)',
                      }}
                    >
                      {item.icon}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs sm:text-[13px] font-semibold leading-snug">
                      {item.title}
                    </p>
                    {item.subtitle && (
                      <p
                        className="truncate text-[11px] leading-snug"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        {item.subtitle}
                      </p>
                    )}
                  </div>
                </div>

                <span className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold leading-tight ${statusCfg.className}`}
                  >
                    {pillLabel}
                  </span>
                  {item.onClick && (
                    <ChevronRight
                      className="h-3.5 w-3.5 shrink-0 opacity-60"
                      style={{ color: 'var(--fernly-text-muted)' }}
                      aria-hidden="true"
                    />
                  )}
                </span>
              </>
            );

            if (item.onClick) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="flex w-full min-w-0 items-center justify-between gap-2.5 rounded-xl border px-2.5 sm:px-3 py-2 sm:py-2.5 text-left transition-all hover:opacity-90 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  {inner}
                </button>
              );
            }

            return (
              <div
                key={item.id}
                className="flex w-full min-w-0 items-center justify-between gap-2.5 rounded-xl border px-2.5 sm:px-3 py-2 sm:py-2.5"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                {inner}
              </div>
            );
          })}
        </div>
      )}
      </div>
      {footer && <div className="mt-4 pt-1">{footer}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. BentoCommunityCard                                                      */
/* -------------------------------------------------------------------------- */

export interface BentoCommunityItem {
  id: string;
  title: string;
  subtitle?: string;
  href?: string;
  external?: boolean;
  onClick?: () => void;
  icon: React.ReactNode;
}

export interface BentoCommunityCardProps {
  title?: string;
  items: BentoCommunityItem[];
}

export function BentoCommunityCard({
  title = 'Quick Links',
  items,
}: BentoCommunityCardProps) {
  return (
    <div
      className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border p-4 sm:p-5 transition-colors"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
        color: 'var(--fernly-text)',
      }}
    >
      {title && (
        <h3 className="mb-3.5 truncate text-sm sm:text-base font-bold tracking-tight">
          {title}
        </h3>
      )}

      <div className="flex flex-1 flex-col gap-2.5">
        {items.map((item) => {
          const tileContent = (
            <>
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft)',
                  borderColor: 'var(--fernly-accent-border)',
                  color: 'var(--fernly-accent-text)',
                }}
              >
                {item.icon}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs sm:text-[13px] font-bold leading-snug">
                  {item.title}
                </p>
                {item.subtitle && (
                  <p
                    className="truncate text-[11px] leading-snug"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    {item.subtitle}
                  </p>
                )}
              </div>
              <span
                className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                {item.external ? (
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            </>
          );

          const tileClass =
            'group flex w-full min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm cursor-pointer';
          const tileStyle: React.CSSProperties = {
            backgroundColor: 'var(--fernly-canvas)',
            borderColor: 'var(--fernly-border)',
            color: 'var(--fernly-text)',
          };

          if (item.href && item.external) {
            return (
              <a
                key={item.id}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className={tileClass}
                style={tileStyle}
              >
                {tileContent}
              </a>
            );
          }

          if (item.href) {
            return (
              <Link
                key={item.id}
                href={item.href}
                className={tileClass}
                style={tileStyle}
              >
                {tileContent}
              </Link>
            );
          }

          if (item.onClick) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={tileClass}
                style={tileStyle}
              >
                {tileContent}
              </button>
            );
          }

          return (
            <div
              key={item.id}
              className="flex w-full min-w-0 items-center gap-3 rounded-xl border p-3"
              style={tileStyle}
            >
              {tileContent}
            </div>
          );
        })}
      </div>
    </div>
  );
}
