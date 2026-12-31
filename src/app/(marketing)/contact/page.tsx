import type { Metadata } from 'next';
import { ContactPage } from '@/components/marketing/pages/ContactPage';

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Reach the Shine Your Skill team for onboarding, pricing, multi-branch plans, or technical support.",
};

export default function Page() {
  return <ContactPage />;
}
