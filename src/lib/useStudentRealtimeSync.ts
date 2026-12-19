'use client';

import { useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';

/**
 * Keeps student records synchronized across all devices and sessions
 * via authenticated periodic API polling and window focus refresh.
 */
export function useStudentRealtimeSync() {
  const { reconcileStudentsFromServer, applyRemoteStudentDeletions } = useAppStore();
  const currentUser = useAuthStore((s) => s.currentUser);

  useEffect(() => {
    if (!currentUser) return;
    const syncAll = async () => {
      try {
        const res = await fetch(`/api/students?t=${Date.now()}`, {
          cache: 'no-store',
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = await res.json();
        const remoteStudents = Array.isArray(data.students) ? data.students : null;
        const deletedKeys = Array.isArray(data.deletedKeys) ? data.deletedKeys : [];

        if (deletedKeys.length > 0) {
          applyRemoteStudentDeletions(deletedKeys);
        }
        if (remoteStudents) {
          reconcileStudentsFromServer(remoteStudents, deletedKeys);
        }
      } catch {
        // Ignore transient network errors; keep current state until next poll
      }
    };

    syncAll();

    const onFocus = () => syncAll();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncAll();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') syncAll();
    }, 30000);

    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
    };
  }, [currentUser, reconcileStudentsFromServer, applyRemoteStudentDeletions]);
}
