'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, ShieldAlert, Loader2 } from 'lucide-react';
import { useAuthStore, type UserAccount } from '@/lib/authStore';
import { useTenantBranding } from '@/lib/useTenantBranding';

interface ImpersonationInfo {
  actorEmail: string;
  expiresAt: number;
  targetEmail: string;
}

function formatCountdown(msLeft: number): string {
  const totalSec = Math.max(0, Math.floor(msLeft / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function ImpersonationBanner() {
  const router = useRouter();
  const brand = useTenantBranding();
  const [info, setInfo] = useState<ImpersonationInfo | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/auth/me?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'include',
    })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = await res.json().catch(() => null);
        if (!active || !data?.impersonation || !data?.user) return;
        useAuthStore.setState({ currentUser: data.user as UserAccount });
        setInfo({
          actorEmail: String(data.impersonation.actorEmail || 'Super Admin'),
          expiresAt: Number(data.impersonation.expiresAt) || Date.now(),
          targetEmail: String(data.user.email || ''),
        });
        setNowMs(Date.now());
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!info) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [info]);

  const handleExit = async () => {
    setExiting(true);
    try {
      await fetch('/api/super-admin/impersonate', {
        method: 'DELETE',
        credentials: 'include',
      }).catch(() => {});
      useAuthStore.setState({ currentUser: null });
      try {
        window.sessionStorage.removeItem('fa_active_academy_slug');
      } catch {
        // Ignore storage errors
      }
      router.replace('/super-admin');
    } finally {
      setExiting(false);
    }
  };

  if (!info) return null;

  const remainingMs = Math.max(0, info.expiresAt - nowMs);
  const urgent = remainingMs < 2 * 60 * 1000;

  return (
    <div
      className={`sticky top-0 z-50 rounded-2xl border px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-md backdrop-blur-md ${
        urgent
          ? 'bg-amber-950/90 border-amber-500/40 text-amber-100'
          : 'bg-[#08241A]/95 border-emerald-400/35 text-emerald-50'
      }`}
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0 text-xs">
        <ShieldAlert
          className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
            urgent ? 'text-amber-300' : 'text-emerald-300'
          }`}
        />
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          <span className="font-extrabold uppercase tracking-wide text-[10px] px-2 py-0.5 rounded-full bg-white/10">
            Impersonation Mode
          </span>
          <span>
            Viewing <strong className="font-bold">{brand.name}</strong> as{' '}
            <code className="font-mono text-[11px]">{info.targetEmail}</code>
          </span>
          <span className="opacity-75">&bull; Actor: {info.actorEmail}</span>
          <span
            className={`font-mono font-bold tabular-nums px-2 py-0.5 rounded-full text-[11px] ${
              urgent
                ? 'bg-amber-500/20 text-amber-200'
                : 'bg-emerald-500/20 text-emerald-200'
            }`}
          >
            Expires in {formatCountdown(remainingMs)}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleExit}
        disabled={exiting}
        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-[#08241A] hover:bg-emerald-50 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
      >
        {exiting ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <LogOut className="w-3.5 h-3.5" />
        )}
        <span>Exit &amp; Return to Super Admin</span>
      </button>
    </div>
  );
}
