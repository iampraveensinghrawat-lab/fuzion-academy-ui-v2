import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Student Dashboard',
  description: 'Track your XP, CEFR level, interactive games, study PDFs, quizzes, and certificates.',
};

export default function StudentDashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
