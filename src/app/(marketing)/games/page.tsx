import type { Metadata } from 'next';
import { GamesPage } from '@/components/marketing/pages/GamesPage';

export const metadata: Metadata = {
  title: "200+ Interactive Speaking Games Library",
  description: "Zero-prep classroom and home speaking games with XP, streaks, leaderboards, and 120+ study PDFs.",
};

export default function Page() {
  return <GamesPage />;
}
