import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Faculty Registration',
  description: 'Apply for a Fuzion Academy trainer account with your institutional invitation code.',
};

export default function TeacherSignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
