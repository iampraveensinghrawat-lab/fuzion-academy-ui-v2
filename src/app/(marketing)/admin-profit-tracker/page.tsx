import type { Metadata } from 'next';
import { AdminProfitTrackerPage } from '@/components/marketing/pages/AdminProfitTrackerPage';

export const metadata: Metadata = {
  title: "Admin Expense & Profit Tracker",
  description: "Auto-sync verified fee collections against rent, salaries, and recurring expenses for live monthly P&L clarity.",
};

export default function Page() {
  return <AdminProfitTrackerPage />;
}
