'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import FernlyShell from '@/components/FernlyShell';
import DashboardTab from '@/components/DashboardTab';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { useTenantBranding, withAcademyParam } from '@/lib/useTenantBranding';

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
const StudentRecordedClassesTab = dynamic(
  () => import('@/components/lectures/StudentRecordedClassesTab'),
  {
    ssr: false,
    loading: () => <TabLoadingSkeleton />,
  }
);
const ActivitiesAndGalleryTab = dynamic(
  () => import('@/components/activities/ActivitiesAndGalleryTab'),
  {
    ssr: false,
    loading: () => <TabLoadingSkeleton />,
  }
);
const GameModal = dynamic(() => import('@/components/GameModal'), { ssr: false });
const CertificateModal = dynamic(() => import('@/components/CertificateModal'), { ssr: false });

export default function StudentDashboardPage() {
  const router = useRouter();
  const { activeTab } = useAppStore();
  const { currentUser } = useAuthStore();
  const brand = useTenantBranding();
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    setAuthChecked(true);
  }, []);

  const lastAcademySlugRef = useRef('');
  useEffect(() => {
    if (currentUser?.academySlug) {
      lastAcademySlugRef.current = currentUser.academySlug;
    }
  }, [currentUser?.academySlug]);

  useEffect(() => {
    if (!authChecked) return;
    if (!currentUser || currentUser.role !== 'student') {
      let fallbackSlug = '';
      try {
        fallbackSlug = window.sessionStorage.getItem('fa_active_academy_slug') || '';
      } catch {}
      router.replace(
        withAcademyParam('/auth/student/login', lastAcademySlugRef.current || fallbackSlug)
      );
    }
  }, [authChecked, currentUser, router]);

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

  if (!authChecked || currentUser?.role !== 'student') {
    return (
      <main className="min-h-screen w-full flex items-center justify-center bg-[#F7F6F3] dark:bg-[#0A0E0B] text-[#131A15] dark:text-[#E7EEE9] p-6">
        <div className="rounded-3xl border border-[#E3E7E4] dark:border-[#243029] bg-white dark:bg-[#172019] px-7 py-6 text-center shadow-sm space-y-2">
          <p className="text-sm font-bold">Verifying Student Session...</p>
          <p className="text-xs text-[#646D67] dark:text-[#9BA69F]">
            Redirecting to Student Login if not signed in.
          </p>
        </div>
      </main>
    );
  }

  return (
    <>
      <FernlyShell>
        {(activeTab === 'dashboard' ||
          (!FEATURE_FLAGS.SPEAKING_LAB_ENABLED && activeTab === 'speaking') ||
          (!brand.features.recordedLectures && activeTab === 'recorded-classes') ||
          (!brand.features.activityPlanner && activeTab === 'activities')) && (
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
        {brand.features.recordedLectures && activeTab === 'recorded-classes' && (
          <StudentRecordedClassesTab />
        )}
        {brand.features.activityPlanner && activeTab === 'activities' && (
          <ActivitiesAndGalleryTab
            role="student"
            studentBatch={currentUser?.batch}
          />
        )}
        {activeTab === 'profile' && <ProfileCertificatesTab />}
      </FernlyShell>

      {/* Global Sandboxed Modals */}
      <GameModal />
      <CertificateModal />
    </>
  );
}
