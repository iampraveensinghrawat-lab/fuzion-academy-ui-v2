'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useTenantBranding, withAcademyParam } from '@/lib/useTenantBranding';
import { useAuthStore } from '@/lib/authStore';
import { useAppStore } from '@/lib/store';

export default function GoogleAuthCompletePage() {
  const router = useRouter();
  const brand = useTenantBranding();
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const roleHint = params.get('role') || 'student';

    fetch(`/api/auth/me?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'include',
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok || !data?.authenticated || !data?.user) {
          setErrorMsg('Could not verify your Google sign-in session. Please try again.');
          return;
        }

        const user = data.user;
        if (typeof window !== 'undefined') {
          try {
            if (user.academySlug && user.academySlug !== 'fuzion-academy') {
              window.sessionStorage.setItem('fa_active_academy_slug', user.academySlug);
            } else {
              window.sessionStorage.removeItem('fa_active_academy_slug');
            }
          } catch {}
        }
        useAuthStore.setState((state) => {
          const exists = state.accounts.some(
            (a) => a.email.toLowerCase() === String(user.email || '').toLowerCase()
          );
          return {
            currentUser: user,
            accounts: exists
              ? state.accounts.map((a) =>
                  a.email.toLowerCase() === String(user.email || '').toLowerCase()
                    ? { ...a, ...user }
                    : a
                )
              : [user, ...state.accounts],
          };
        });

        if (user.role === 'student') {
          useAppStore.getState().setRole('student');
          useAppStore.setState({
            studentName: user.name || 'Student',
            studentBatch: user.batch || 'B1-Evening',
            studentCefr: user.cefrLevel || 'B1 Intermediate',
            studentXp: typeof user.xp === 'number' ? user.xp : 200,
            studentAttendance:
              typeof user.attendanceRate === 'number' ? user.attendanceRate : 100,
          });
          router.replace('/student/dashboard');
        } else if (user.role === 'teacher') {
          useAppStore.getState().setRole('teacher');
          router.replace('/teacher/dashboard');
        } else if (user.role === 'parent') {
          useAppStore.getState().setRole('parent');
          router.replace('/parent/dashboard');
        } else if (user.role === 'admin') {
          useAppStore.getState().setRole('admin');
          router.replace('/admin/dashboard');
        } else {
          router.replace(`/auth/${roleHint}/login?google_error=session_failed`);
        }
      })
      .catch(() => {
        if (active) {
          setErrorMsg('Network error while completing sign-in. Please try again.');
        }
      });

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="min-h-screen w-full flex items-center justify-center bg-[#F7F6F3] dark:bg-[#0A0E0B] text-[#131A15] dark:text-[#E7EEE9] p-6">
      <div className="max-w-sm w-full rounded-3xl border border-[#E3E7E4] dark:border-[#243029] bg-white dark:bg-[#172019] p-7 text-center shadow-sm space-y-3">
        {errorMsg ? (
          <>
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <p className="text-sm font-bold">{errorMsg}</p>
            <Link
              href={withAcademyParam('/auth', brand.slug)}
              className="inline-block px-5 py-2 rounded-full text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--accent, #0F5132)' }}
            >
              Return to Portals
            </Link>
          </>
        ) : (
          <>
            <Loader2 className="w-7 h-7 animate-spin mx-auto" style={{ color: 'var(--accent, #0F5132)' }} />
            <p className="text-sm font-bold">Signing you in with Google...</p>
            <p className="text-xs text-[#646D67] dark:text-[#9BA69F]">
              Loading your verified {brand.name} workspace.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
