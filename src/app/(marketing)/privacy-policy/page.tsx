import type { Metadata } from 'next';
import { PrivacyPolicyPage } from '@/components/marketing/pages/PrivacyPolicyPage';

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Shine Your Skill collects, isolates, protects, and handles coaching center, student, parent, and staff data.",
};

export default function Page() {
  return <PrivacyPolicyPage />;
}
