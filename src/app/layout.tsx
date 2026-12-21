import type { Metadata, Viewport } from 'next';
import { Inter, Newsreader, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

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

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-newsreader',
  display: 'swap',
});

const SITE_TITLE = `${ACADEMY_CONFIG.name} — Spoken English, Soft Skills & AI Learning Hub`;
const SITE_DESCRIPTION = `Premier English Learning Management System featuring 100+ Games Hub, Study Materials, and Faculty Portal in ${ACADEMY_CONFIG.location}.`;

export const metadata: Metadata = {
  metadataBase: new URL(ACADEMY_CONFIG.siteUrl),
  title: {
    default: SITE_TITLE,
    template: `%s | ${ACADEMY_CONFIG.name}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    'Spoken English',
    ACADEMY_CONFIG.name,
    'IELTS Preparation',
    'Soft Skills',
    'AI Speaking Coach',
    'Ghaziabad English Institute',
  ],
  authors: [{ name: ACADEMY_CONFIG.founder }],
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Fuzion',
  },
  icons: {
    icon: [
      { url: '/logo/Icon.svg', type: 'image/svg+xml' },
      { url: '/logo/Icon.png', type: 'image/png' },
    ],
    apple: '/logo/Icon.png',
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: ACADEMY_CONFIG.siteUrl,
    siteName: ACADEMY_CONFIG.name,
    type: 'website',
    images: [
      {
        url: '/logo/Colorful logo.png',
        alt: `${ACADEMY_CONFIG.name} Logo`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/logo/Colorful logo.png'],
  },
};

export const viewport: Viewport = {
  themeColor: '#0F5132',
};

const LOCAL_BUSINESS_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'EducationalOrganization',
  name: ACADEMY_CONFIG.name,
  url: ACADEMY_CONFIG.siteUrl,
  description: SITE_DESCRIPTION,
  telephone:
    ACADEMY_CONFIG.helplineDigits.length === 10
      ? `+91-${ACADEMY_CONFIG.helplineDigits}`
      : `+${ACADEMY_CONFIG.helplineDigits}`,
  founder: {
    '@type': 'Person',
    name: ACADEMY_CONFIG.founder,
  },
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Sector-11, Pratap Vihar',
    addressLocality: 'Ghaziabad',
    addressRegion: 'UP',
    addressCountry: 'IN',
  },
  hasMap: ACADEMY_CONFIG.googleBusinessUrl,
  sameAs: [ACADEMY_CONFIG.googleBusinessUrl],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${plusJakartaSans.variable} ${newsreader.variable}`}>
      <body className={`${plusJakartaSans.className} antialiased min-h-screen bg-[#F7F6F3]`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(LOCAL_BUSINESS_JSON_LD) }}
        />
        {children}
      </body>
    </html>
  );
}
