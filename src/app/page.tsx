'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import FernlyShell from '@/components/FernlyShell';
import DashboardTab from '@/components/DashboardTab';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { FEATURE_FLAGS } from '@/lib/featureFlags';

function TabLoadingSkeleton() {
  return (
    <div className="w-full space-y-5 animate-pulse py-2">
      <div className="h-24 rounded-3xl bg-slate-200/70 dark:bg-white/10" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-44 rounded-3xl bg-slate-200/60 dark:bg-white/5" />
        <div className="h-44 rounded-3xl bg-slate-200/60 dark:bg-white/5" />
      </div>
    </div>
  );
}

const GamesHubTab = dynamic(() => import('@/components/GamesHubTab'), {
  ssr: false,
  loading: () => <TabLoadingSkeleton />,
});
const SpeakingCoachTab = dynamic(() => import('@/components/SpeakingCoachTab'), {
  ssr: false,
  loading: () => <TabLoadingSkeleton />,
});
const MaterialsTab = dynamic(() => import('@/components/MaterialsTab'), {
  ssr: false,
  loading: () => <TabLoadingSkeleton />,
});
const LeaderboardTab = dynamic(() => import('@/components/LeaderboardTab'), {
  ssr: false,
  loading: () => <TabLoadingSkeleton />,
});
const ProfileCertificatesTab = dynamic(() => import('@/components/ProfileCertificatesTab'), {
  ssr: false,
  loading: () => <TabLoadingSkeleton />,
});
const OnlineClassesModule = dynamic(() => import('@/components/OnlineClassesModule'), {
  ssr: false,
  loading: () => <TabLoadingSkeleton />,
});
const GameModal = dynamic(() => import('@/components/GameModal'), { ssr: false });
const CertificateModal = dynamic(() => import('@/components/CertificateModal'), { ssr: false });
const PublicEnquiryWidget = dynamic(() => import('@/components/PublicEnquiryWidget'), { ssr: false });

export default function Home() {
  const router = useRouter();
  const { activeTab } = useAppStore();
  const { currentUser } = useAuthStore();
  const [enquiryOpen, setEnquiryOpen] = useState(false);

  // Redirect signed-in Admin, Teacher, or Parent to their own portal instead of showing Student Dashboard
  useEffect(() => {
    if (!currentUser) return;
    if (typeof window !== 'undefined' && window.location.search.includes('preview=1')) return;
    if (currentUser.role === 'admin') {
      router.replace('/admin/dashboard');
    } else if (currentUser.role === 'teacher') {
      router.replace('/teacher/dashboard');
    } else if (currentUser.role === 'parent') {
      router.replace('/parent/dashboard');
    }
  }, [currentUser, router]);

  return (
    <>
      <FernlyShell
        promoCard={{
          badge: 'Live Hybrid Batches',
          description: 'Pratap Vihar, Ghaziabad & Interactive Online Classes.',
          ctaLabel: 'Book Free Demo',
          onCtaClick: () => setEnquiryOpen(true),
        }}
      >
        {(activeTab === 'dashboard' ||
          (!FEATURE_FLAGS.SPEAKING_LAB_ENABLED && activeTab === 'speaking')) && (
          <DashboardTab />
        )}
        {activeTab === 'games' && <GamesHubTab />}
        {FEATURE_FLAGS.SPEAKING_LAB_ENABLED && activeTab === 'speaking' && (
          <SpeakingCoachTab />
        )}
        {activeTab === 'materials' && <MaterialsTab />}
        {activeTab === 'leaderboard' && <LeaderboardTab />}
        {FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && activeTab === 'online-classes' && (
          <OnlineClassesModule mode="student" />
        )}
        {activeTab === 'profile' && <ProfileCertificatesTab />}
      </FernlyShell>

      {/* Global Modals & Public Admissions Enquiry Widget */}
      <GameModal />
      <CertificateModal />
      <PublicEnquiryWidget open={enquiryOpen} onOpenChange={setEnquiryOpen} />
    </>
  );
}
