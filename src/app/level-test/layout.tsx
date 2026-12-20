import type { Metadata } from 'next';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export const metadata: Metadata = {
  title: 'Free English Level Test (CEFR A1–C1)',
  description: `Take ${ACADEMY_CONFIG.name}'s free 3-minute CEFR English placement test. Discover your speaking, grammar, and vocabulary level with a personalized course recommendation.`,
  openGraph: {
    title: `Free English Level Test (CEFR A1–C1) | ${ACADEMY_CONFIG.name}`,
    description: `Check your English level in 3 minutes and get a personalized batch recommendation from ${ACADEMY_CONFIG.name}, ${ACADEMY_CONFIG.location}.`,
  },
};

export default function LevelTestLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
