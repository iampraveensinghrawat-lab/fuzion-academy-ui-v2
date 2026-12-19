import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Student Registration',
  description: 'Create your Fuzion Academy student account to start Spoken English, IELTS, and Soft Skills training.',
};

export default function StudentSignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
