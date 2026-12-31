import type { MetadataRoute } from 'next';
import { PLATFORM_CONFIG } from '@/lib/platformConfig';

const PUBLIC_ROUTES: Array<{ path: string; priority: number; changeFrequency: 'weekly' | 'monthly' }> = [
  { path: '', priority: 1, changeFrequency: 'weekly' },
  { path: '/products', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/institutes', priority: 0.85, changeFrequency: 'weekly' },
  { path: '/why-shine-your-skill', priority: 0.85, changeFrequency: 'weekly' },
  { path: '/customers', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/demo', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/white-label', priority: 0.85, changeFrequency: 'monthly' },
  { path: '/games', priority: 0.85, changeFrequency: 'weekly' },
  { path: '/admin-profit-tracker', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/ai-crm-whatsapp-leads', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/security', priority: 0.75, changeFrequency: 'monthly' },
  { path: '/resources', priority: 0.75, changeFrequency: 'weekly' },
  { path: '/about', priority: 0.75, changeFrequency: 'monthly' },
  { path: '/contact', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/privacy-policy', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/terms', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/level-test', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/auth', priority: 0.7, changeFrequency: 'monthly' },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return PUBLIC_ROUTES.map((route) => ({
    url: `${PLATFORM_CONFIG.siteUrl}${route.path}`,
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
