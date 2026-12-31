import '@/styles/marketing.css';
import { Layout } from '@/components/marketing/layout/Layout';
import { ScrollToTop } from '@/components/marketing/layout/ScrollToTop';

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="sys-marketing min-h-screen flex flex-col">
      <ScrollToTop />
      <Layout>{children}</Layout>
    </div>
  );
}
