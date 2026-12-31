import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Admin Login',
  description: 'Restricted administrator sign-in for your coaching portal control room.',
};

export default function AdminLoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
