import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Faculty Login',
  description: 'Sign in to the Fuzion Academy Faculty & Trainer Portal to manage batches, attendance, and resources.',
};

export default function TeacherLoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
