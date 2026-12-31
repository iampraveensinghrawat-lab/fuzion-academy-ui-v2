import type { Metadata } from 'next';
import { ResourcesPage } from '@/components/marketing/pages/ResourcesPage';

export const metadata: Metadata = {
  title: "Resources & Coaching Playbooks",
  description: "Practical guides, growth playbooks, and checklists for coaching institute founders and counselors.",
};

export default function Page() {
  return <ResourcesPage />;
}
