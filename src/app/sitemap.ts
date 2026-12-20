import type { MetadataRoute } from 'next';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    {
      url: ACADEMY_CONFIG.siteUrl,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${ACADEMY_CONFIG.siteUrl}/level-test`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${ACADEMY_CONFIG.siteUrl}/auth`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
  ];
}
