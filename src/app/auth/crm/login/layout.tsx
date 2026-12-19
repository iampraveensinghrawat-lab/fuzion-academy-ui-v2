import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'CRM Counselor Login',
  description: 'Sign in to the Fuzion Academy AI CRM & Admissions Lead Management Portal.',
};

export default function CrmLoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
