'use client';

import React, { useEffect, useRef } from 'react';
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
const GameModal = dynamic(() => import('@/components/GameModal'), { ssr: false });
const CertificateModal = dynamic(() => import('@/components/CertificateModal'), { ssr: false });

export default function StudentDashboardPage() {
  const router = useRouter();
  const { activeTab } = useAppStore();
  const { currentUser } = useAuthStore();
  const hadUserRef = useRef(false);

  useEffect(() => {
    if (currentUser) {
      if (currentUser.role !== 'student') {
        router.replace('/auth/student/login');
        return;
      }
      hadUserRef.current = true;
    } else if (hadUserRef.current) {
      router.push('/auth/student/login');
    }
  }, [currentUser, router]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'student' || currentUser.studentCode) return;

    let cancelled = false;
    fetch(`/api/students?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.students)) return;
        const match = data.students.find(
          (s: { email?: string; studentCode?: string }) =>
            s.email?.toLowerCase() === currentUser.email.toLowerCase()
        );
        if (match?.studentCode) {
          useAuthStore.setState((state) => ({
            currentUser: state.currentUser
              ? { ...state.currentUser, studentCode: match.studentCode }
              : null,
          }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  return (
    <>
      <FernlyShell>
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
        {activeTab === 'profile' && <ProfileCertificatesTab />}
      </FernlyShell>

      {/* Global Sandboxed Modals */}
      <GameModal />
      <CertificateModal />
    </>
  );
}
