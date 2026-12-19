import type { MetadataRoute } from 'next';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/auth'],
        disallow: ['/api/', '/admin/', '/teacher/', '/student/', '/parent/', '/crm/'],
      },
    ],
    sitemap: `${ACADEMY_CONFIG.siteUrl}/sitemap.xml`,
  };
}
