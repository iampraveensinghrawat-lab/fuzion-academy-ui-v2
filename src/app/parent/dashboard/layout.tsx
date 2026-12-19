import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Parent Dashboard',
  description: 'Monitor your child’s attendance, fee status, study time, games played, and trainer remarks.',
};

export default function ParentDashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
