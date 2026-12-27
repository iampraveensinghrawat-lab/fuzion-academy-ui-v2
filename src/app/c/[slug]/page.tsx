import { cache } from 'react';
import type { Metadata } from 'next';
import { getAcademyBySlug, sanitizePublicAcademy } from '@/lib/academiesStore';
import { getAcademyFeatureFlags } from '@/lib/saasPlatformStore';
import TenantPortalClient from './TenantPortalClient';

export const dynamic = 'force-dynamic';

const getCachedAcademyBySlug = cache(async (slug: string) => getAcademyBySlug(slug));

interface TenantPortalPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: TenantPortalPageProps): Promise<Metadata> {
  const { slug } = await params;
  const academy = await getCachedAcademyBySlug(slug);

  if (!academy) {
    return {
      title: { absolute: 'Coaching Center Not Found' },
      description: 'This coaching center portal could not be found.',
      keywords: ['Online Learning Portal'],
      robots: { index: false, follow: false },
    };
  }

  const title = `${academy.name} — Official Learning Portal`;
  const description = academy.tagline || `${academy.name} Official Learning Portal`;
  const images = academy.logoUrl ? [{ url: academy.logoUrl, alt: academy.name }] : [];

  return {
    title: { absolute: title },
    description,
    keywords: [
      academy.name,
      'Online Learning Portal',
      'Student Portal',
      'Teacher Portal',
    ],
    authors: academy.founderName ? [{ name: academy.founderName }] : [],
    appleWebApp: {
      capable: true,
      statusBarStyle: 'default',
      title: academy.name,
    },
    icons: academy.logoUrl
      ? {
          icon: [{ url: academy.logoUrl }],
          apple: [{ url: academy.logoUrl }],
        }
      : undefined,
    openGraph: {
      title,
      description,
      siteName: academy.name,
      type: 'website',
      images,
    },
    twitter: {
      card: images.length > 0 ? 'summary_large_image' : 'summary',
      title,
      description,
      images: academy.logoUrl ? [academy.logoUrl] : [],
    },
  };
}

export default async function TenantPortalPage({
  params,
}: TenantPortalPageProps) {
  const { slug } = await params;
  const academy = await getCachedAcademyBySlug(slug);
  const publicProfile = academy ? sanitizePublicAcademy(academy) : null;
  const initialFeatures = academy ? await getAcademyFeatureFlags(academy.id) : null;

  return (
    <TenantPortalClient
      slug={slug}
      initialAcademy={publicProfile}
      initialFeatures={initialFeatures}
    />
  );
}
