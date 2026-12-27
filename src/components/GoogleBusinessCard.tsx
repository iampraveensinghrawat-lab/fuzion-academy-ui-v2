'use client';

import React from 'react';
import { Star, MapPin, Navigation, Phone, ExternalLink } from 'lucide-react';
import { GoogleMark } from '@/components/ui/login-1';
import { useTenantBranding } from '@/lib/useTenantBranding';

export interface GoogleBusinessCardProps {
  variant?: 'full' | 'review-cta';
}

export default function GoogleBusinessCard({
  variant = 'full',
}: GoogleBusinessCardProps) {
  const brand = useTenantBranding();

  const businessUrl = brand.googleBusinessUrl?.trim() || null;
  const reviewUrl = brand.googleReviewUrl?.trim() || null;

  // Strict tenant isolation: hide the entire Google Business Profile section
  // whenever neither a Google Business Profile URL nor a Google Review link is configured.
  if (!businessUrl && !reviewUrl) {
    return null;
  }

  const primaryTileUrl = businessUrl || reviewUrl!;
  const displayName = brand.name.trim() || 'Our Coaching Center';
  const displayLocation = brand.location.trim();
  const displayHelpline = brand.helpline.trim();
  const displayHelplineTel = brand.helplineTel.trim();

  if (variant === 'review-cta') {
    return (
      <div
        className="rounded-3xl border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
        style={{
          backgroundColor: 'var(--fernly-surface, #FFFFFF)',
          borderColor: 'var(--fernly-border, #E6E4DD)',
          color: 'var(--fernly-text, #141816)',
        }}
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <GoogleMark className="size-4" />
            <div className="flex items-center gap-0.5 text-amber-500" aria-label="5 star Google review">
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              ))}
            </div>
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
            >
              Google Reviews
            </span>
          </div>
          <p className="text-sm font-bold leading-snug">
            Love learning at {displayName}?
          </p>
          <p
            className="text-xs leading-relaxed"
            style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
          >
            {displayLocation
              ? `Share a quick Google review to help other learners near ${displayLocation} discover us!`
              : 'Share a quick Google review to help other learners discover us!'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {reviewUrl && (
            <a
              href={reviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap"
              style={{ backgroundColor: 'var(--accent, #0F5132)' }}
            >
              <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
              <span>Write a Google Review</span>
            </a>
          )}
          {businessUrl && (
            <a
              href={businessUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85 whitespace-nowrap"
              style={{
                backgroundColor: 'var(--fernly-canvas, #F7F6F3)',
                borderColor: 'var(--fernly-border, #E6E4DD)',
                color: 'var(--fernly-text, #141816)',
              }}
            >
              <span>View Google Profile</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label={`${displayName} Google Business Profile`}
      className="rounded-2xl sm:rounded-3xl border overflow-hidden shadow-2xs grid grid-cols-1 lg:grid-cols-12"
      style={{
        backgroundColor: 'var(--fernly-surface, #FFFFFF)',
        borderColor: 'var(--fernly-border, #E6E4DD)',
        color: 'var(--fernly-text, #141816)',
      }}
    >
      {/* Left Details & CTAs (7 cols) */}
      <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
        <div className="space-y-3">
          <div
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold"
            style={{
              backgroundColor: 'var(--fernly-canvas, #F7F6F3)',
              borderColor: 'var(--fernly-border, #E6E4DD)',
            }}
          >
            <GoogleMark className="size-3.5" />
            <div className="flex items-center gap-0.5" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} className="w-3 h-3 fill-amber-400 text-amber-400" />
              ))}
            </div>
            <span className="text-[11px] font-bold">Verified on Google</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold tracking-tight leading-tight">
            Visit {displayName} &amp; Read Google Reviews
          </h2>

          <p
            className="text-xs sm:text-sm leading-relaxed max-w-xl"
            style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
          >
            {displayLocation
              ? `Explore student and parent reviews, check live campus hours, or get instant directions to our center at ${displayLocation}.`
              : 'Explore student and parent reviews, check live campus hours, or get instant directions to our campus.'}
          </p>

          {(displayLocation || (displayHelpline && displayHelplineTel)) && (
            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs font-medium"
              style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
            >
              {displayLocation && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent, #0F5132)' }} />
                  <span>{displayLocation}</span>
                </span>
              )}
              {displayHelpline && displayHelplineTel && (
                <a
                  href={displayHelplineTel}
                  className="inline-flex items-center gap-1.5 hover:underline font-semibold tabular-nums"
                  style={{ color: 'var(--fernly-text, #141816)' }}
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent, #0F5132)' }} />
                  <span>{displayHelpline}</span>
                </a>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {reviewUrl && (
            <a
              href={reviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap"
              style={{ backgroundColor: 'var(--accent, #0F5132)' }}
            >
              <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
              <span>Leave a Google Review</span>
            </a>
          )}
          {businessUrl && (
            <a
              href={businessUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-semibold transition-colors hover:opacity-85 whitespace-nowrap"
              style={{
                backgroundColor: 'var(--fernly-canvas, #F7F6F3)',
                borderColor: 'var(--fernly-border, #E6E4DD)',
                color: 'var(--fernly-text, #141816)',
              }}
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Google Profile &amp; Directions</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-70" />
            </a>
          )}
        </div>
      </div>

      {/* Right Fernly Botanical Campus Location Tile (5 cols) */}
      <a
        href={primaryTileUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="lg:col-span-5 group relative overflow-hidden p-6 flex flex-col justify-between min-h-[220px] text-white border-t lg:border-t-0 lg:border-l transition-opacity hover:opacity-95"
        style={{
          background:
            'linear-gradient(145deg, var(--accent, #0F5132) 0%, var(--accent-dark, #072819) 100%)',
          borderColor: 'var(--fernly-border, #E6E4DD)',
        }}
      >
        {/* Subtle Contour Grid & Concentric Rings */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.14]"
          viewBox="0 0 400 280"
          fill="none"
          aria-hidden="true"
        >
          <path d="M0 70 H400 M0 140 H400 M0 210 H400 M100 0 V280 M200 0 V280 M300 0 V280" stroke="white" strokeWidth="0.7" strokeDasharray="4 6" />
          <circle cx="200" cy="140" r="46" stroke="white" strokeWidth="1.2" />
          <circle cx="200" cy="140" r="88" stroke="white" strokeWidth="1" />
          <circle cx="200" cy="140" r="134" stroke="white" strokeWidth="0.9" />
        </svg>

        {/* Top Badge */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 backdrop-blur-xs text-[11px] font-semibold text-white">
            <MapPin className="w-3 h-3 shrink-0" />
            <span>{businessUrl ? 'Campus Map & Directions' : 'Verified Google Reviews'}</span>
          </span>
        </div>

        {/* Center Floating Pin */}
        <div className="relative z-10 flex flex-col items-center text-center py-4 gap-2.5">
          <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-xs flex items-center justify-center shadow-lg transition-transform duration-300 group-hover:scale-105 group-hover:-translate-y-0.5">
            <MapPin className="w-7 h-7 text-white fill-white/20" />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-bold tracking-tight text-white">
              {displayName}
            </p>
            {displayLocation && (
              <p className="text-xs text-white/80 max-w-[240px]">
                {displayLocation}
              </p>
            )}
          </div>
        </div>

        {/* Bottom Frosted CTA Pill */}
        <div className="relative z-10 flex justify-center">
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 group-hover:bg-white/25 border border-white/25 backdrop-blur-xs text-xs font-bold text-white transition-colors">
            <Navigation className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            <span>{businessUrl ? 'Open in Google Maps' : 'Open on Google'}</span>
            <ExternalLink className="w-3 h-3 opacity-80" />
          </span>
        </div>
      </a>
    </section>
  );
}
