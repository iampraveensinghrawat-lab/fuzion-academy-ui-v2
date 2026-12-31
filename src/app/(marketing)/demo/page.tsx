import type { Metadata } from 'next';
import { DemoPage } from '@/components/marketing/pages/DemoPage';

export const metadata: Metadata = {
  title: "Request a Demo",
  description: "Book a free personalised 15-minute walkthrough of Shine Your Skill under your institute branding.",
};

export default function Page() {
  return <DemoPage />;
}
