import type { Metadata } from 'next';
import { AboutPage } from '@/components/marketing/pages/AboutPage';

export const metadata: Metadata = {
  title: "About Us",
  description: "Built inside a real coaching institute — the story, mission, and team behind Shine Your Skill.",
};

export default function Page() {
  return <AboutPage />;
}
