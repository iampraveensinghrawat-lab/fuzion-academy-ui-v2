import type { Metadata } from 'next';
import { InstitutesPage } from '@/components/marketing/pages/InstitutesPage';

export const metadata: Metadata = {
  title: "For Coaching Institutes",
  description: "Built for Spoken English, IELTS, competitive exam, and multi-branch coaching centers across India.",
};

export default function Page() {
  return <InstitutesPage />;
}
