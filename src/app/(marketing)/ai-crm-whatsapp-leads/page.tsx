import type { Metadata } from 'next';
import { AiCrmWhatsappLeadsPage } from '@/components/marketing/pages/AiCrmWhatsappLeadsPage';

export const metadata: Metadata = {
  title: "AI CRM & WhatsApp Leads",
  description: "Capture enquiries from your branded CEFR level test, manage follow-up pipelines, and reply on WhatsApp in one tap.",
};

export default function Page() {
  return <AiCrmWhatsappLeadsPage />;
}
