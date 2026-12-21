'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import LandingPage from '@/components/LandingPage';
import { useAuthStore } from '@/lib/authStore';

export default function Home() {
  const router = useRouter();
  const { currentUser } = useAuthStore();

  // Redirect signed-in users straight to their role dashboard,
  // unless they explicitly pass ?landing=1 or ?preview=1 to inspect the showcase.
  useEffect(() => {
    if (!currentUser) return;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('landing') === '1' || params.get('preview') === '1') {
        return;
      }
    }
    if (currentUser.role === 'admin') {
      router.replace('/admin/dashboard');
    } else if (currentUser.role === 'teacher') {
      router.replace('/teacher/dashboard');
    } else if (currentUser.role === 'parent') {
      router.replace('/parent/dashboard');
    } else if (currentUser.role === 'student') {
      router.replace('/student/dashboard');
    }
  }, [currentUser, router]);

  return <LandingPage />;
}
