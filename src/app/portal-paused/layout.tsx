import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Portal Paused',
  description: 'This coaching center portal is currently paused or temporarily unavailable.',
  robots: { index: false, follow: false },
};

export default function PortalPausedLayout({ children }: { children: React.ReactNode }) {
  return children;
}
