import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Super Admin — Shine Your Skill' },
  description: 'Shine Your Skill Online Learning ERP & LMS — multi-center platform control console.',
  robots: { index: false, follow: false },
};

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
