import type { Metadata } from 'next';
import { HomePage } from '@/components/marketing/pages/HomePage';

export const metadata: Metadata = {
  title: { absolute: "Shine Your Skill — Online Learning ERP & LMS" },
  description: "Run your coaching institute under your own brand with 5 connected portals, 200+ speaking games, 0% UPI fee receipts, recorded lectures, and AI CRM.",
};

export default function Page() {
  return <HomePage />;
}
