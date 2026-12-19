import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AI CRM & Lead Hub',
  description: 'Manage admission enquiries, lead pipeline stages, WhatsApp follow-ups, and demo scheduling.',
};

export default function CrmDashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
