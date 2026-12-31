import type { Metadata } from 'next';
import { ProductsPage } from '@/components/marketing/pages/ProductsPage';

export const metadata: Metadata = {
  title: "Products & All 7 Modules",
  description: "Explore every module inside Shine Your Skill: Student LMS, Teacher Suite, Parent Portal, Admin Profit Tracker, AI CRM, UPI Fees, and Recorded Lectures.",
};

export default function Page() {
  return <ProductsPage />;
}
