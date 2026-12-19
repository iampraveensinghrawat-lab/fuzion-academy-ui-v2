import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Student Login',
  description: 'Sign in to the Fuzion Academy Student Portal to access games, PDFs, quizzes, and XP progress.',
};

export default function StudentLoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
