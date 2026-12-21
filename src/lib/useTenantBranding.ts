'use client';

import { useEffect, useState } from 'react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';
import { useAuthStore } from '@/lib/authStore';
import type { AcademyAccent, PublicAcademyProfile } from '@/lib/academiesStore';

export const DEFAULT_ACADEMY_SLUG = 'fuzion-academy';
const STORAGE_KEY = 'fa_active_academy_slug';
const VALID_ACCENTS = new Set<AcademyAccent>(['forest', 'ocean', 'teal', 'ember']);

export interface TenantBrand {
  slug: string;
  isDefault: boolean;
  name: string;
  tagline: string;
  founderName: string;
  logoUrl: string | null;
  accentColor: AcademyAccent;
  primaryHex: string;
  location: string;
  helpline: string;
  helplineTel: string;
  whatsappUrl: string;
  upiId: string | null;
  upiPayee: string | null;
  upiQrUrl: string | null;
  googleBusinessUrl: string | null;
  googleReviewUrl: string | null;
  currency: string;
  gamesLibraryEnabled: boolean;
  whatsappAlertsEnabled: boolean;
}

const DEFAULT_UPI_ID = (process.env.NEXT_PUBLIC_ACADEMY_UPI_ID || 'praveenthedaddy@ybl').trim();

export const DEFAULT_TENANT_BRAND: TenantBrand = {
  slug: DEFAULT_ACADEMY_SLUG,
  isDefault: true,
  name: ACADEMY_CONFIG.name,
  tagline: ACADEMY_CONFIG.tagline,
  founderName: ACADEMY_CONFIG.founder,
  logoUrl: '/fuzion-logo.jpg',
  accentColor: 'forest',
  primaryHex: '#0F5132',
  location: ACADEMY_CONFIG.location,
  helpline: ACADEMY_CONFIG.helpline,
  helplineTel: ACADEMY_CONFIG.helplineTel,
  whatsappUrl: ACADEMY_CONFIG.helplineWhatsappUrl,
  upiId: DEFAULT_UPI_ID || null,
  upiPayee: ACADEMY_CONFIG.founder,
  upiQrUrl: '/upi-qr.jpg',
  googleBusinessUrl: ACADEMY_CONFIG.googleBusinessUrl,
  googleReviewUrl: ACADEMY_CONFIG.googleReviewUrl,
  currency: 'INR',
  gamesLibraryEnabled: true,
  whatsappAlertsEnabled: true,
};

const brandCache = new Map<string, TenantBrand>([[DEFAULT_ACADEMY_SLUG, DEFAULT_TENANT_BRAND]]);
const inflightRequests = new Map<string, Promise<TenantBrand | null>>();

function mapPublicProfileToBrand(profile: PublicAcademyProfile): TenantBrand {
  const isDefault = profile.slug === DEFAULT_ACADEMY_SLUG;
  const helplineDigits = (profile.helpline || '').replace(/\D/g, '');
  const waDigits = (profile.whatsappNumber || helplineDigits).replace(/\D/g, '');
  const accent: AcademyAccent = VALID_ACCENTS.has(profile.accentColor)
    ? profile.accentColor
    : 'forest';

  return {
    slug: profile.slug,
    isDefault,
    name: profile.name || (isDefault ? ACADEMY_CONFIG.name : 'Learning Portal'),
    tagline: profile.tagline || ACADEMY_CONFIG.tagline,
    founderName: profile.founderName || (isDefault ? ACADEMY_CONFIG.founder : ''),
    logoUrl: profile.logoUrl || (isDefault ? '/fuzion-logo.jpg' : null),
    accentColor: accent,
    primaryHex: profile.primaryHex || '#0F5132',
    location: profile.location || (isDefault ? ACADEMY_CONFIG.location : ''),
    helpline: profile.helpline || (isDefault ? ACADEMY_CONFIG.helpline : ''),
    helplineTel: helplineDigits
      ? `tel:${helplineDigits}`
      : isDefault
        ? ACADEMY_CONFIG.helplineTel
        : '',
    whatsappUrl: waDigits
      ? `https://wa.me/${waDigits.length === 10 ? `91${waDigits}` : waDigits}`
      : '',
    upiId: profile.upiId ? profile.upiId.trim() : isDefault ? DEFAULT_UPI_ID || null : null,
    upiPayee: profile.upiPayee || profile.name || (isDefault ? ACADEMY_CONFIG.founder : null),
    upiQrUrl: profile.upiQrUrl || (isDefault ? '/upi-qr.jpg' : null),
    googleBusinessUrl:
      profile.googleBusinessUrl || (isDefault ? ACADEMY_CONFIG.googleBusinessUrl : null),
    googleReviewUrl:
      profile.googleReviewUrl || (isDefault ? ACADEMY_CONFIG.googleReviewUrl : null),
    currency: profile.currency || 'INR',
    gamesLibraryEnabled: profile.gamesLibraryEnabled !== false,
    whatsappAlertsEnabled: profile.whatsappAlertsEnabled !== false,
  };
}

function normalizeClientSlug(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function isPublicPreAuthPath(pathname: string): boolean {
  return pathname.startsWith('/auth') || pathname.startsWith('/level-test');
}

async function fetchTenantBrand(slug: string): Promise<TenantBrand | null> {
  const cached = brandCache.get(slug);
  if (cached) return cached;

  const inflight = inflightRequests.get(slug);
  if (inflight) return inflight;

  const promise = fetch(`/api/academies/${encodeURIComponent(slug)}`, { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.academy) return null;
      const brand = mapPublicProfileToBrand(data.academy as PublicAcademyProfile);
      brandCache.set(slug, brand);
      return brand;
    })
    .catch(() => null)
    .finally(() => {
      inflightRequests.delete(slug);
    });

  inflightRequests.set(slug, promise);
  return promise;
}

export function withAcademyParam(path: string, slug: string): string {
  if (!slug || slug === DEFAULT_ACADEMY_SLUG) return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}academy=${encodeURIComponent(slug)}`;
}

export function getAcademyInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (name.trim().slice(0, 2) || 'AC').toUpperCase();
}

export function useTenantBranding(explicitSlug?: string | null): TenantBrand {
  const userAcademySlug = useAuthStore((s) => s.currentUser?.academySlug);
  const [brand, setBrand] = useState<TenantBrand>(() => {
    const cleanExplicit = normalizeClientSlug(explicitSlug);
    if (cleanExplicit && brandCache.has(cleanExplicit)) {
      return brandCache.get(cleanExplicit)!;
    }
    const cleanUser = normalizeClientSlug(userAcademySlug);
    if (cleanUser && brandCache.has(cleanUser)) {
      return brandCache.get(cleanUser)!;
    }
    return DEFAULT_TENANT_BRAND;
  });

  useEffect(() => {
    let targetSlug = normalizeClientSlug(explicitSlug);

    if (!targetSlug && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const querySlug = normalizeClientSlug(params.get('academy'));
      if (querySlug) {
        targetSlug = querySlug;
        try {
          if (querySlug === DEFAULT_ACADEMY_SLUG) {
            window.sessionStorage.removeItem(STORAGE_KEY);
          } else {
            window.sessionStorage.setItem(STORAGE_KEY, querySlug);
          }
        } catch {
          // Ignore storage errors
        }
      }
    }

    if (!targetSlug) {
      targetSlug = normalizeClientSlug(userAcademySlug);
    }

    if (!targetSlug && typeof window !== 'undefined' && isPublicPreAuthPath(window.location.pathname)) {
      try {
        targetSlug = normalizeClientSlug(window.sessionStorage.getItem(STORAGE_KEY));
      } catch {
        targetSlug = '';
      }
    }

    if (!targetSlug) {
      targetSlug = DEFAULT_ACADEMY_SLUG;
    }

    if (targetSlug === DEFAULT_ACADEMY_SLUG) {
      setBrand(DEFAULT_TENANT_BRAND);
      return;
    }

    let active = true;
    fetchTenantBrand(targetSlug).then((loaded) => {
      if (!active || !loaded) return;
      setBrand(loaded);
      if (typeof document !== 'undefined' && VALID_ACCENTS.has(loaded.accentColor)) {
        document.documentElement.setAttribute('data-accent', loaded.accentColor);
      }
    });

    return () => {
      active = false;
    };
  }, [explicitSlug, userAcademySlug]);

  useEffect(() => {
    if (
      typeof document !== 'undefined' &&
      !brand.isDefault &&
      VALID_ACCENTS.has(brand.accentColor)
    ) {
      document.documentElement.setAttribute('data-accent', brand.accentColor);
    }
  }, [brand.isDefault, brand.accentColor]);

  return brand;
}
