import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: {
    default: 'Portals & Sign In | Fuzion Academy',
    template: '%s | Fuzion Academy',
  },
  description: 'Select your Fuzion Academy portal — Student, Faculty, Parent, Admin, or Admissions CRM.',
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
