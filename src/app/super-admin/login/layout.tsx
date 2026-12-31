import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Platform Owner Sign In',
  description: 'Restricted platform owner sign-in for Shine Your Skill multi-center control.',
  robots: { index: false, follow: false },
};

export default function SuperAdminLoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
