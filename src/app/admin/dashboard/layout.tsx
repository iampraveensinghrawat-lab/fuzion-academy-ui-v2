import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Admin Control Room',
  description: 'Super Administrator oversight for accounts, faculty approvals, curriculum, notifications, and security.',
};

export default function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
