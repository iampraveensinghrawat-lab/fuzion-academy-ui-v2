import type { Metadata, Viewport } from 'next';
import { Geist_Mono, Inter, Playfair_Display, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { PLATFORM_CONFIG } from '@/lib/platformConfig';

const inter = Inter({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800', '900'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-geist-mono',
  display: 'swap',
});

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-playfair',
  display: 'swap',
});

const SITE_TITLE = `${PLATFORM_CONFIG.name} — ${PLATFORM_CONFIG.tagline}`;
const SITE_DESCRIPTION = PLATFORM_CONFIG.description;

export const metadata: Metadata = {
  metadataBase: new URL(PLATFORM_CONFIG.siteUrl),
  alternates: {
    canonical: './',
  },
  title: {
    default: SITE_TITLE,
    template: `%s | ${PLATFORM_CONFIG.name}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    PLATFORM_CONFIG.name,
    'Online Learning ERP',
    'White-Label LMS',
    'Coaching Center Software',
    'Student Management System',
    'Fuzion Academy',
  ],
  authors: [{ name: PLATFORM_CONFIG.name }],
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: PLATFORM_CONFIG.name,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/sys-symbol-small-16px.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
    other: [{ rel: 'mask-icon', url: '/safari-pinned-tab.svg', color: '#18224D' }],
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: PLATFORM_CONFIG.siteUrl,
    siteName: PLATFORM_CONFIG.name,
    type: 'website',
    images: [
      {
        url: PLATFORM_CONFIG.logos.ogHorizontalPng,
        alt: `${PLATFORM_CONFIG.name} — ${PLATFORM_CONFIG.tagline}`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [PLATFORM_CONFIG.logos.ogHorizontalPng],
  },
};

export const viewport: Viewport = {
  themeColor: PLATFORM_CONFIG.colors.primary,
};

const PLATFORM_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: PLATFORM_CONFIG.name,
  applicationCategory: 'EducationalApplication',
  operatingSystem: 'Web',
  url: PLATFORM_CONFIG.siteUrl,
  description: SITE_DESCRIPTION,
  provider: {
    '@type': 'Organization',
    name: PLATFORM_CONFIG.name,
    url: PLATFORM_CONFIG.siteUrl,
    logo: `${PLATFORM_CONFIG.siteUrl}${PLATFORM_CONFIG.logos.symbolPng}`,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${plusJakartaSans.variable} ${geistMono.variable} ${playfair.variable}`}>
      <body className={`${plusJakartaSans.className} antialiased min-h-screen bg-[#F8F7F4]`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(PLATFORM_JSON_LD) }}
        />
        {children}
      </body>
    </html>
  );
}
