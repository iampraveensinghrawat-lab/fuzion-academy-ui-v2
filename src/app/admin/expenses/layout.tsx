import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Expense & Profit Tracker',
  description: 'Admin-only P&L ledger, expense breakdown, recurring costs, and fee revenue analytics.',
};

export default function AdminExpensesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
