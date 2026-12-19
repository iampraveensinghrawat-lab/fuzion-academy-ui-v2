import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Teacher Dashboard',
  description: 'Manage student records, attendance, batches, quizzes, homework, HTML5 games, and PDF study materials.',
};

export default function TeacherDashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
