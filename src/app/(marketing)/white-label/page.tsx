import type { Metadata } from 'next';
import { WhiteLabelPage } from '@/components/marketing/pages/WhiteLabelPage';

export const metadata: Metadata = {
  title: "White-Label LMS & Brand Studio",
  description: "Launch your own coaching website, custom subdomain, logo, hex palette, branded certificates, and PDF receipts.",
};

export default function Page() {
  return <WhiteLabelPage />;
}
