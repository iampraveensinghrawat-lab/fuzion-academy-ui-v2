import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Super Admin — Multi-Center Control' },
  description: 'Platform owner multi-tenant coaching center management console.',
  robots: { index: false, follow: false },
};

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
