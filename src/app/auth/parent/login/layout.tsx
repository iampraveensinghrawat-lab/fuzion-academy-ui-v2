import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Parent Login',
  description: 'Sign in to the Fuzion Academy Parent Portal to monitor your child’s attendance, fees, and study activity.',
};

export default function ParentLoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
