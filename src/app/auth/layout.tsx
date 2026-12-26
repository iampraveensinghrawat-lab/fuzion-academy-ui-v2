import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: {
    default: 'Portals & Sign In',
    template: '%s | Shine Your Skill',
  },
  description: 'Select your portal — Student, Faculty, Parent, Admin, or Admissions CRM.',
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
