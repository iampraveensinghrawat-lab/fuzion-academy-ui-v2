import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Completing Sign In',
  description: 'Finishing secure Google account sign-in for your learning portal.',
  robots: { index: false, follow: false },
};

export default function GoogleCompleteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
