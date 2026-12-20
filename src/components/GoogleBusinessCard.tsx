'use client';

import React from 'react';
import { Star, MapPin, Navigation, Phone, ExternalLink } from 'lucide-react';
import { GoogleMark } from '@/components/ui/login-1';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export interface GoogleBusinessCardProps {
  variant?: 'full' | 'review-cta';
}

export default function GoogleBusinessCard({
  variant = 'full',
}: GoogleBusinessCardProps) {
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
            Love learning at {ACADEMY_CONFIG.name}?
          </p>
          <p
            className="text-xs leading-relaxed"
            style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
          >
            Share a quick Google review to help other learners in Ghaziabad discover us!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={ACADEMY_CONFIG.googleReviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
          >
            <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
            <span>Write a Google Review</span>
          </a>
          <a
            href={ACADEMY_CONFIG.googleBusinessUrl}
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
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Fuzion Academy Google Business Profile"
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
            Visit {ACADEMY_CONFIG.name} &amp; Read Google Reviews
          </h2>

          <p
            className="text-xs sm:text-sm leading-relaxed max-w-xl"
            style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
          >
            Explore student and parent reviews, check live campus hours, or get instant directions to our center in Ghaziabad.
          </p>

          <div
            className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs font-medium"
            style={{ color: 'var(--fernly-text-muted, #5C635F)' }}
          >
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent, #0F5132)' }} />
              <span>{ACADEMY_CONFIG.location}</span>
            </span>
            <a
              href={ACADEMY_CONFIG.helplineTel}
              className="inline-flex items-center gap-1.5 hover:underline font-semibold tabular-nums"
              style={{ color: 'var(--fernly-text, #141816)' }}
            >
              <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent, #0F5132)' }} />
              <span>{ACADEMY_CONFIG.helpline}</span>
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={ACADEMY_CONFIG.googleReviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
          >
            <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
            <span>Leave a Google Review</span>
          </a>
          <a
            href={ACADEMY_CONFIG.googleBusinessUrl}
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
        </div>
      </div>

      {/* Right Interactive Google Map Embed (5 cols) */}
      <div
        className="lg:col-span-5 border-t lg:border-t-0 lg:border-l min-h-[220px]"
        style={{ borderColor: 'var(--fernly-border, #E6E4DD)' }}
      >
        <iframe
          src={ACADEMY_CONFIG.googleMapsEmbedUrl}
          title={`${ACADEMY_CONFIG.name} — ${ACADEMY_CONFIG.location}`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="w-full h-56 lg:h-full min-h-[220px] border-0 block"
        />
      </div>
    </section>
  );
}
