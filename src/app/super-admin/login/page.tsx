'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, KeyRound, Loader2, Lock, Mail } from 'lucide-react';
import { PLATFORM_CONFIG } from '@/lib/platformConfig';

export default function SuperAdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/super-admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Authentication failed.');
        return;
      }
      router.push('/super-admin');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6"
      style={{
        backgroundColor: PLATFORM_CONFIG.colors.ink,
        backgroundImage:
          'radial-gradient(ellipse at 50% 0%, rgba(24, 34, 77, 0.88) 0%, rgba(17, 21, 36, 1) 68%)',
      }}
    >
      <div className="w-full max-w-md rounded-3xl bg-[#F8F7F4] border border-white/15 shadow-2xl p-7 sm:p-9 space-y-6">
        <div className="space-y-4 text-center">
          <div className="flex justify-center">
            <img
              src={PLATFORM_CONFIG.logos.horizontalColor}
              alt={PLATFORM_CONFIG.name}
              className="h-10 sm:h-11 w-auto"
            />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-extrabold tracking-tight text-[#111524]">
              Platform Owner Sign In
            </h1>
            <p className="text-xs text-[#525A6D] leading-relaxed">
              {PLATFORM_CONFIG.tagline} — private multi-center control login for managing coaching centers, plans, and global feature toggles.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 px-3.5 py-2.5 text-xs font-semibold">
              {error}
            </div>
          )}

          <label className="block space-y-1.5 text-xs">
            <span className="font-bold text-[#111524]">Owner Email</span>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#525A6D] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="username"
                placeholder={`owner@${PLATFORM_CONFIG.domain}`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#DDDCD5] bg-white pl-10 pr-3.5 py-3 text-xs text-[#111524] focus:outline-none focus:ring-2 focus:ring-[#18224D]"
              />
            </div>
          </label>

          <label className="block space-y-1.5 text-xs">
            <span className="font-bold text-[#111524]">Owner Password</span>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#525A6D] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Enter private SaaS owner password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#DDDCD5] bg-white pl-10 pr-10 py-3 text-xs text-[#111524] focus:outline-none focus:ring-2 focus:ring-[#18224D]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#525A6D] hover:text-[#111524] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-2xl bg-[#18224D] hover:bg-[#111524] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#F59E0B]" />
                <span>Verifying Owner Access...</span>
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4 text-[#F59E0B]" />
                <span>Enter Multi-Center Control</span>
              </>
            )}
          </button>
        </form>

        <p className="text-[11px] text-center text-[#525A6D] pt-3 border-t border-[#DDDCD5]">
          Isolated SaaS owner session. Separate from Academy Owner, Teacher, Parent &amp; Student logins.
        </p>
      </div>
    </main>
  );
}
