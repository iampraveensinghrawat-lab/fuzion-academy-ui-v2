import type { Metadata } from 'next';
import './globals.css';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased min-h-screen bg-[#F7F6F3] font-['Plus_Jakarta_Sans','Inter',sans-serif]">
        {children}
      </body>
    </html>
  );
}
