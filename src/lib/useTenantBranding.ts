'use client';

import { useEffect, useState } from 'react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';
import { useAuthStore } from '@/lib/authStore';
import type { AcademyAccent, AcademyCategory, PublicAcademyProfile } from '@/lib/academiesStore';
import type { PlanFeatureDefaults } from '@/lib/saasPlatformStore';

export const DEFAULT_ACADEMY_SLUG = 'fuzion-academy';
const STORAGE_KEY = 'fa_active_academy_slug';
const VALID_ACCENTS = new Set<AcademyAccent>(['forest', 'ocean', 'teal', 'ember']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export const BRAND_CSS_VARS = [
  '--brand-primary',
  '--brand-secondary',
  '--brand-text',
  '--accent',
  '--accent-dark',
  '--fernly-accent',
  '--fernly-accent-hover',
  '--fernly-accent-text',
  '--fernly-accent-soft',
] as const;

export const BRAND_UPDATED_EVENT = 'tenant-branding-updated';

export interface TenantFeatures {
  portalAccess: boolean;
  aiSpeakingCoach: boolean;
  gamesLibrary: boolean;
  parentPortal: boolean;
  onlineClasses: boolean;
  admissionsTest: boolean;
  whatsappAlerts: boolean;
  aiCrm: boolean;
  feeCollection: boolean;
  recordedLectures: boolean;
  sharedPdfLibrary: boolean;
  pdfUploader: boolean;
  htmlGameUploader: boolean;
  activityPlanner: boolean;
}

export const DEFAULT_TENANT_FEATURES: TenantFeatures = {
  portalAccess: true,
  aiSpeakingCoach: true,
  gamesLibrary: true,
  parentPortal: true,
  onlineClasses: true,
  admissionsTest: true,
  whatsappAlerts: true,
  aiCrm: true,
  feeCollection: true,
  recordedLectures: true,
  sharedPdfLibrary: true,
  pdfUploader: true,
  htmlGameUploader: false,
  activityPlanner: true,
};

export type TenantSuspensionReason =
  | 'paused'
  | 'portal_disabled'
  | 'subscription_expired'
  | 'archived';

export interface TenantBrand {
  slug: string;
  isDefault: boolean;
  name: string;
  academyCategory: AcademyCategory;
  tagline: string;
  founderName: string;
  logoUrl: string | null;
  accentColor: AcademyAccent;
  primaryHex: string;
  secondaryHex: string;
  textHex: string;
  canEditBranding: boolean;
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
  features: TenantFeatures;
  status: 'active' | 'paused' | 'trial';
  subscriptionEndsAt: string | null;
  gracePeriodDays: number;
  isSuspended: boolean;
  suspensionReason: TenantSuspensionReason | null;
}

const DEFAULT_UPI_ID = (process.env.NEXT_PUBLIC_ACADEMY_UPI_ID || 'praveenthedaddy@ybl').trim();

export const DEFAULT_TENANT_BRAND: TenantBrand = {
  slug: DEFAULT_ACADEMY_SLUG,
  isDefault: true,
  name: ACADEMY_CONFIG.name,
  academyCategory: 'english',
  tagline: ACADEMY_CONFIG.tagline,
  founderName: ACADEMY_CONFIG.founder,
  logoUrl: '/fuzion-logo.jpg',
  accentColor: 'forest',
  primaryHex: '#0F5132',
  secondaryHex: '#082F1E',
  textHex: '#141816',
  canEditBranding: false,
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
  features: { ...DEFAULT_TENANT_FEATURES },
  status: 'active',
  subscriptionEndsAt: null,
  gracePeriodDays: 5,
  isSuspended: false,
  suspensionReason: null,
};

const ACCENT_DEFAULT_HEX: Record<AcademyAccent, string> = {
  forest: '#0F5132',
  ocean: '#1D4ED8',
  teal: '#0F766E',
  ember: '#9A3412',
};

const brandCache = new Map<string, TenantBrand>();
const inflightRequests = new Map<string, Promise<TenantBrand | null>>();

export function invalidateTenantBrandCache(slug?: string): void {
  if (slug) {
    brandCache.delete(normalizeClientSlug(slug));
  } else {
    brandCache.clear();
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BRAND_UPDATED_EVENT, { detail: { slug } }));
  }
}

export function applyTenantBrandCssVars(brand: TenantBrand): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const primary = HEX_COLOR_RE.test(brand.primaryHex) ? brand.primaryHex : '#0F5132';
  const secondary = HEX_COLOR_RE.test(brand.secondaryHex) ? brand.secondaryHex : '#082F1E';
  const text = HEX_COLOR_RE.test(brand.textHex) ? brand.textHex : '#141816';

  const hasCustomHex =
    primary.toUpperCase() !== ACCENT_DEFAULT_HEX[brand.accentColor]?.toUpperCase() ||
    secondary.toUpperCase() !== '#082F1E' ||
    text.toUpperCase() !== '#141816';

  if (brand.isDefault && !hasCustomHex) {
    for (const cssVar of BRAND_CSS_VARS) {
      root.style.removeProperty(cssVar);
    }
    return;
  }

  root.style.setProperty('--brand-primary', primary);
  root.style.setProperty('--brand-secondary', secondary);
  root.style.setProperty('--brand-text', text);
  root.style.setProperty('--accent', primary);
  root.style.setProperty('--accent-dark', secondary);
  root.style.setProperty('--fernly-accent', primary);
  root.style.setProperty('--fernly-accent-hover', secondary);
  root.style.setProperty('--fernly-accent-text', primary);
  root.style.setProperty('--fernly-accent-soft', `color-mix(in srgb, ${primary} 12%, transparent)`);
}

function mapFeatures(
  profile: PublicAcademyProfile,
  rawFeatures?: Partial<PlanFeatureDefaults> | null
): TenantFeatures {
  return {
    portalAccess: rawFeatures?.portal_access_enabled !== false,
    aiSpeakingCoach: rawFeatures?.ai_speaking_coach_enabled !== false,
    gamesLibrary:
      typeof rawFeatures?.games_library_enabled === 'boolean'
        ? rawFeatures.games_library_enabled
        : profile.gamesLibraryEnabled !== false,
    parentPortal: rawFeatures?.parent_portal_enabled !== false,
    onlineClasses: rawFeatures?.online_classes_enabled !== false,
    admissionsTest: rawFeatures?.admissions_test_enabled !== false,
    whatsappAlerts:
      typeof rawFeatures?.whatsapp_alerts_enabled === 'boolean'
        ? rawFeatures.whatsapp_alerts_enabled
        : profile.whatsappAlertsEnabled !== false,
    aiCrm: rawFeatures?.ai_crm_enabled !== false,
    feeCollection: rawFeatures?.fee_collection_enabled !== false,
    recordedLectures: rawFeatures?.recorded_lectures_enabled === true,
    sharedPdfLibrary: rawFeatures?.shared_pdf_library_enabled !== false,
    pdfUploader: rawFeatures?.pdf_uploader_enabled !== false,
    htmlGameUploader: rawFeatures?.html_game_uploader_enabled === true,
    activityPlanner: rawFeatures?.activity_planner_enabled !== false,
  };
}

function mapPublicProfileToBrand(
  profile: PublicAcademyProfile,
  rawFeatures?: Partial<PlanFeatureDefaults> | null
): TenantBrand {
  const isDefault = profile.slug === DEFAULT_ACADEMY_SLUG;
  const helplineDigits = (profile.helpline || '').replace(/\D/g, '');
  const waDigits = (profile.whatsappNumber || helplineDigits).replace(/\D/g, '');
  const accent: AcademyAccent = VALID_ACCENTS.has(profile.accentColor)
    ? profile.accentColor
    : 'forest';
  const features = mapFeatures(profile, rawFeatures);
  const status: 'active' | 'paused' | 'trial' =
    profile.status === 'paused' || profile.status === 'trial'
      ? profile.status
      : 'active';
  const gracePeriodDays =
    typeof profile.gracePeriodDays === 'number' &&
    Number.isFinite(profile.gracePeriodDays) &&
    profile.gracePeriodDays >= 0
      ? profile.gracePeriodDays
      : 5;
  const subscriptionEndsAt =
    typeof profile.subscriptionEndsAt === 'string' &&
    profile.subscriptionEndsAt.trim()
      ? profile.subscriptionEndsAt
      : null;
  const parsedEnd = subscriptionEndsAt ? Date.parse(subscriptionEndsAt) : NaN;
  const isSubscriptionExpired =
    Number.isFinite(parsedEnd) &&
    Date.now() > parsedEnd + gracePeriodDays * 86_400_000;

  let suspensionReason: TenantSuspensionReason | null = null;
  if (profile.deletedAt) {
    suspensionReason = 'archived';
  } else if (status === 'paused') {
    suspensionReason = 'paused';
  } else if (!features.portalAccess) {
    suspensionReason = 'portal_disabled';
  } else if (isSubscriptionExpired) {
    suspensionReason = 'subscription_expired';
  }
  const isSuspended = suspensionReason !== null;

  return {
    slug: profile.slug,
    isDefault,
    name: profile.name || (isDefault ? ACADEMY_CONFIG.name : 'Learning Portal'),
    academyCategory: profile.academyCategory === 'general' ? 'general' : 'english',
    tagline: profile.tagline || ACADEMY_CONFIG.tagline,
    founderName: profile.founderName || (isDefault ? ACADEMY_CONFIG.founder : ''),
    logoUrl: profile.logoUrl || (isDefault ? '/fuzion-logo.jpg' : null),
    accentColor: accent,
    primaryHex: HEX_COLOR_RE.test(profile.primaryHex || '') ? profile.primaryHex : '#0F5132',
    secondaryHex: HEX_COLOR_RE.test(profile.secondaryHex || '')
      ? (profile.secondaryHex as string)
      : '#082F1E',
    textHex: HEX_COLOR_RE.test(profile.textHex || '')
      ? (profile.textHex as string)
      : '#141816',
    canEditBranding: Boolean(profile.canEditBranding),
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
    gamesLibraryEnabled: features.gamesLibrary,
    whatsappAlertsEnabled: features.whatsappAlerts,
    features,
    status,
    subscriptionEndsAt,
    gracePeriodDays,
    isSuspended,
    suspensionReason,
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

async function fetchTenantBrand(slug: string, force = false): Promise<TenantBrand | null> {
  if (!force) {
    const cached = brandCache.get(slug);
    if (cached) return cached;
  }

  const inflight = inflightRequests.get(slug);
  if (inflight && !force) return inflight;

  const promise = fetch(`/api/academies/${encodeURIComponent(slug)}?t=${Date.now()}`, {
    cache: 'no-store',
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.academy) return null;
      const brand = mapPublicProfileToBrand(
        data.academy as PublicAcademyProfile,
        (data.features as Partial<PlanFeatureDefaults> | null) || null
      );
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

const DEFAULT_FLAGSHIP_ACADEMY_ID = '00000000-0000-4000-8000-000000000001';
let inflightMeSync: Promise<string | null> | null = null;
let healedSessionUserId: string | null = null;

const NEUTRAL_LOADING_BRAND: TenantBrand = {
  ...DEFAULT_TENANT_BRAND,
  slug: '',
  isDefault: false,
  name: 'Learning Portal',
  tagline: 'Online Learning Portal',
  founderName: '',
  logoUrl: null,
  accentColor: 'slate' as AcademyAccent,
  primaryHex: '#334155',
  secondaryHex: '#0F172A',
  textHex: '#141816',
  location: '',
  helpline: '',
  helplineTel: '',
  whatsappUrl: '',
  upiId: null,
  upiPayee: null,
  upiQrUrl: null,
  googleBusinessUrl: null,
  googleReviewUrl: null,
  status: 'active',
  subscriptionEndsAt: null,
  gracePeriodDays: 5,
  isSuspended: false,
  suspensionReason: null,
};

const SAAS_ROOT_DOMAIN = 'shineyourskill.com';
const RESERVED_SUBDOMAINS = new Set(['www', 'app', 'api', 'admin', 'owner', 'mail', 'smtp', 'cdn']);
const SUBDOMAIN_SLUG_ALIASES: Record<string, string> = {
  fuzion: 'fuzion-academy',
  wisdom: 'wisdom-academy',
};

function resolveSubdomainSlugFromLocation(): string {
  if (typeof window === 'undefined') return '';
  const host = window.location.hostname.trim().toLowerCase();
  if (!host.endsWith(`.${SAAS_ROOT_DOMAIN}`)) return '';
  const sub = host.slice(0, -(SAAS_ROOT_DOMAIN.length + 1));
  if (!sub || sub.includes('.') || RESERVED_SUBDOMAINS.has(sub)) return '';
  if (!/^[a-z0-9-]+$/.test(sub)) return '';
  return SUBDOMAIN_SLUG_ALIASES[sub] || normalizeClientSlug(sub);
}

export function useTenantBranding(explicitSlug?: string | null): TenantBrand {
  const currentUser = useAuthStore((s) => s.currentUser);
  const userAcademySlug = currentUser?.academySlug;
  const userAcademyId = currentUser?.academyId;
  const [refreshTick, setRefreshTick] = useState(0);
  // Keep initial SSR & hydration render 100% deterministic to prevent React hydration error #418
  // and avoid flashing Fuzion Academy branding on other coaching centers' subdomains.
  const [brand, setBrand] = useState<TenantBrand>(() => {
    const cleanExplicit = normalizeClientSlug(explicitSlug);
    if (cleanExplicit === DEFAULT_ACADEMY_SLUG) {
      return DEFAULT_TENANT_BRAND;
    }
    return { ...NEUTRAL_LOADING_BRAND, slug: cleanExplicit };
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = () => setRefreshTick((n) => n + 1);
    window.addEventListener(BRAND_UPDATED_EVENT, handler);
    return () => window.removeEventListener(BRAND_UPDATED_EVENT, handler);
  }, []);

  // Self-heal sessions and stale 7-day cookies from authoritative /api/auth/me once per user
  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser?.id) return;
    const needsSync =
      healedSessionUserId !== currentUser.id ||
      !userAcademySlug ||
      (Boolean(userAcademyId) &&
        userAcademyId !== DEFAULT_FLAGSHIP_ACADEMY_ID &&
        userAcademySlug === DEFAULT_ACADEMY_SLUG);
    if (!needsSync) return;

    let active = true;
    if (!inflightMeSync) {
      inflightMeSync = fetch(`/api/auth/me?t=${Date.now()}`, {
        credentials: 'include',
        cache: 'no-store',
      })
        .then(async (res) => {
          if (!res.ok) return null;
          const data = await res.json().catch(() => null);
          const serverSlug = normalizeClientSlug(data?.user?.academySlug);
          const serverId = typeof data?.user?.academyId === 'string' ? data.user.academyId : undefined;
          if (!serverSlug) return null;
          healedSessionUserId = currentUser.id;
          useAuthStore.setState((state) => {
            if (!state.currentUser) return state;
            if (
              state.currentUser.academySlug === serverSlug &&
              state.currentUser.academyId === serverId
            ) {
              return state;
            }
            return {
              currentUser: {
                ...state.currentUser,
                academyId: serverId || state.currentUser.academyId,
                academySlug: serverSlug,
              },
            };
          });
          try {
            if (serverSlug === DEFAULT_ACADEMY_SLUG) {
              window.sessionStorage.removeItem(STORAGE_KEY);
            } else {
              window.sessionStorage.setItem(STORAGE_KEY, serverSlug);
            }
          } catch {
            // Ignore storage errors
          }
          return serverSlug;
        })
        .catch(() => null)
        .finally(() => {
          inflightMeSync = null;
        });
    }

    inflightMeSync.then((slug) => {
      if (active && slug) setRefreshTick((n) => n + 1);
    });

    return () => {
      active = false;
    };
  }, [currentUser?.id, userAcademyId, userAcademySlug]);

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

    if (!targetSlug && typeof window !== 'undefined') {
      const subSlug = resolveSubdomainSlugFromLocation();
      if (subSlug) {
        targetSlug = subSlug;
        try {
          if (subSlug === DEFAULT_ACADEMY_SLUG) {
            window.sessionStorage.removeItem(STORAGE_KEY);
          } else {
            window.sessionStorage.setItem(STORAGE_KEY, subSlug);
          }
        } catch {
          // Ignore storage errors
        }
      }
    }

    if (!targetSlug) {
      targetSlug = normalizeClientSlug(userAcademySlug);
    }

    if (!targetSlug && typeof window !== 'undefined') {
      try {
        const storedSlug = normalizeClientSlug(window.sessionStorage.getItem(STORAGE_KEY));
        if (storedSlug && (isPublicPreAuthPath(window.location.pathname) || userAcademyId)) {
          targetSlug = storedSlug;
        }
      } catch {
        targetSlug = '';
      }
    }

    if (!targetSlug) {
      if (userAcademyId && userAcademyId !== DEFAULT_FLAGSHIP_ACADEMY_ID) {
        return;
      }
      targetSlug = DEFAULT_ACADEMY_SLUG;
    }

    // Extra safeguard: never load Fuzion Academy branding for a logged-in non-default tenant
    if (
      targetSlug === DEFAULT_ACADEMY_SLUG &&
      userAcademyId &&
      userAcademyId !== DEFAULT_FLAGSHIP_ACADEMY_ID
    ) {
      return;
    }

    let active = true;
    fetchTenantBrand(targetSlug, refreshTick > 0).then((loaded) => {
      if (!active) return;
      if (!loaded) {
        if (targetSlug === DEFAULT_ACADEMY_SLUG) {
          setBrand(DEFAULT_TENANT_BRAND);
          applyTenantBrandCssVars(DEFAULT_TENANT_BRAND);
        }
        return;
      }
      setBrand(loaded);
      if (typeof document !== 'undefined' && VALID_ACCENTS.has(loaded.accentColor)) {
        document.documentElement.setAttribute('data-accent', loaded.accentColor);
      }
      applyTenantBrandCssVars(loaded);
    });

    return () => {
      active = false;
    };
  }, [explicitSlug, userAcademySlug, userAcademyId, refreshTick]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (brand.slug === '' && !brand.isDefault) return;
    if (VALID_ACCENTS.has(brand.accentColor)) {
      document.documentElement.setAttribute('data-accent', brand.accentColor);
    }
    applyTenantBrandCssVars(brand);
  }, [brand]);

  return brand;
}
