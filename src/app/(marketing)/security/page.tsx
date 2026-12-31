import type { Metadata } from 'next';
import { SecurityPage } from '@/components/marketing/pages/SecurityPage';

export const metadata: Metadata = {
  title: "Security & Multi-Tenant Architecture",
  description: "Strict per-academy Supabase RLS isolation, dynamic student/teacher IDs, watermarked video lectures, and audit controls.",
};

export default function Page() {
  return <SecurityPage />;
}
