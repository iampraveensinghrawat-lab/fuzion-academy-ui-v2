/**
 * Central SaaS platform configuration for Shine Your Skill.
 * Individual coaching centers (including Fuzion Academy as Tenant #1)
 * use their own white-label branding from academiesStore / useTenantBranding.
 */

function resolvePlatformSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_PLATFORM_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return 'https://shineyourskill.com';
}

export const PLATFORM_CONFIG = {
  name: 'Shine Your Skill',
  tagline: 'Online Learning ERP & LMS',
  domain: 'shineyourskill.com',
  siteUrl: resolvePlatformSiteUrl(),
  description:
    'Online Learning ERP & LMS for modern coaching centers — white-label student portals, 200+ interactive games, attendance, UPI fee receipts, WhatsApp alerts, and AI CRM.',
  colors: {
    primary: '#18224D',
    accent: '#D97706',
    accentDark: '#F59E0B',
    ink: '#111524',
    alabaster: '#F8F7F4',
  },
  logos: {
    horizontalColor: '/brand/shine-your-skill/svg/horizontal/sys-horizontal-color.svg',
    horizontalColorDark: '/brand/shine-your-skill/svg/horizontal/sys-horizontal-color-dark.svg',
    horizontalWhiteReversed:
      '/brand/shine-your-skill/svg/horizontal/sys-horizontal-white-reversed.svg',
    horizontalMonoIndigo:
      '/brand/shine-your-skill/svg/horizontal/sys-horizontal-mono-indigo.svg',
    symbolColor: '/brand/shine-your-skill/svg/symbol/sys-symbol-color.svg',
    symbolColorDark: '/brand/shine-your-skill/svg/symbol/sys-symbol-color-dark.svg',
    symbolWhiteReversed: '/brand/shine-your-skill/svg/symbol/sys-symbol-white-reversed.svg',
    symbolSmall: '/brand/shine-your-skill/svg/symbol/sys-symbol-small-16px.svg',
    ogHorizontalPng: '/brand/shine-your-skill/png/sys-horizontal-color-1200.png',
    symbolPng: '/brand/shine-your-skill/png/sys-symbol-color-512.png',
  },
  flagshipAcademy: {
    slug: 'fuzion-academy',
    name: 'Fuzion Academy',
    location: 'Sector-11, Pratap Vihar, Ghaziabad',
    portalPath: '/c/fuzion-academy',
  },
} as const;
