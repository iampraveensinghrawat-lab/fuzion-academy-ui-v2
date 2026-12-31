import type { Metadata } from 'next';
import { TermsPage } from '@/components/marketing/pages/TermsPage';

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Terms governing access, white-label subscriptions, fee verification, recorded lectures, and platform usage on Shine Your Skill.",
};

export default function Page() {
  return <TermsPage />;
}
