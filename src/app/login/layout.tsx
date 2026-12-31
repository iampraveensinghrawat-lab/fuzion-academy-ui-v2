import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Redirecting to your Shine Your Skill portal sign-in.',
  robots: { index: false, follow: false },
};

export default function LoginRedirectLayout({ children }: { children: React.ReactNode }) {
  return children;
}
