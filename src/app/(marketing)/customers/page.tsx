import type { Metadata } from 'next';
import { CustomersPage } from '@/components/marketing/pages/CustomersPage';

export const metadata: Metadata = {
  title: "Customers & Pricing",
  description: "Transparent monthly and yearly plans for coaching institutes of every size — zero commission on fee collections.",
};

export default function Page() {
  return <CustomersPage />;
}
