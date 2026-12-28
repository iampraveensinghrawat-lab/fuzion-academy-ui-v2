import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Free English Level Test (CEFR A1–C1)',
  description:
    'Take a free 3-minute CEFR English placement test. Discover your speaking, grammar, and vocabulary level with a personalized course recommendation.',
  openGraph: {
    title: 'Free English Level Test (CEFR A1–C1)',
    description:
      'Check your English level in 3 minutes and get a personalized batch recommendation.',
  },
};

export default function LevelTestLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
