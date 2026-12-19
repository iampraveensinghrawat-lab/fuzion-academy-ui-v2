import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Parent Registration',
  description: 'Register a Fuzion Academy parent account and link your child’s progress dashboard.',
};

export default function ParentSignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
