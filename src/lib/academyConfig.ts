/**
 * Shared public Fuzion Academy configuration backed by NEXT_PUBLIC_ACADEMY_* env vars.
 */

function resolveSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    const clean = vercelUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    return `https://${clean}`;
  }
  return 'https://fuzion-academy-ui-v2.vercel.app';
}

const helplineRaw = process.env.NEXT_PUBLIC_ACADEMY_HELPLINE?.trim() || '9582774387';
const helplineDigits = helplineRaw.replace(/\D/g, '') || '9582774387';

export const ACADEMY_CONFIG = {
  name: process.env.NEXT_PUBLIC_ACADEMY_NAME?.trim() || 'Fuzion Academy',
  tagline:
    process.env.NEXT_PUBLIC_ACADEMY_TAGLINE?.trim() ||
    'Learn English. Speak Confidently. Grow Professionally.',
  location:
    process.env.NEXT_PUBLIC_ACADEMY_LOCATION?.trim() ||
    'Sector-11, Pratap Vihar, Ghaziabad',
  helpline: helplineRaw,
  helplineDigits,
  helplineTel: `tel:${helplineDigits}`,
  helplineWhatsappUrl: `https://wa.me/${helplineDigits.length === 10 ? `91${helplineDigits}` : helplineDigits}`,
  founder: process.env.NEXT_PUBLIC_ACADEMY_FOUNDER?.trim() || 'Praveen Singh Rawat',
  siteUrl: resolveSiteUrl(),
  googleBusinessUrl:
    process.env.NEXT_PUBLIC_GOOGLE_BUSINESS_URL?.trim() ||
    'https://share.google/iYf9SRsUXTZf9IVwD',
  googleReviewUrl:
    process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL?.trim() ||
    'https://g.page/r/CWYDz1b1WszHEBM/review',
  googleMapsEmbedUrl:
    'https://www.google.com/maps?q=Fuzion+Academy+Sector+11+Pratap+Vihar+Ghaziabad&output=embed',
} as const;
