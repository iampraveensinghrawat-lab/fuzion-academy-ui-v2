'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuthCardLayout from '@/components/auth/AuthCardLayout';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import { useAuthStore } from '@/lib/authStore';
import { Eye, EyeOff, Lock, Mail, ArrowRight, Loader2, AlertCircle, Info } from 'lucide-react';

export default function TeacherLoginPage() {
  const router = useRouter();
  const { loginWithSync } = useAuthStore();

  const [emailOrMobile, setEmailOrMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isPendingApproval, setIsPendingApproval] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gErr = params.get('google_error');
    if (!gErr) return;
    if (gErr === 'pending_approval') {
      setIsPendingApproval(true);
    } else if (gErr === 'wrong_role') {
      const actual = params.get('actual_role') || 'another';
      setErrorMessage(
        `This Google account is registered as a ${actual.toUpperCase()} account. Please use the ${actual} login portal.`
      );
    } else if (gErr === 'not_configured') {
      setErrorMessage('Google Sign-In is not configured on this server yet.');
    } else if (gErr === 'account_disabled') {
      setErrorMessage('Your account is currently disabled. Please contact an administrator.');
    } else if (gErr === 'cancelled') {
      setErrorMessage('Google sign-in was cancelled.');
    } else {
      setErrorMessage('Google sign-in could not be completed. Please try again.');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setIsLoading(true);
    setErrorMessage('');
    setIsPendingApproval(false);

    const res = await loginWithSync(emailOrMobile, password, 'teacher');
    setIsLoading(false);

    if (res.success) {
      router.push('/teacher/dashboard');
    } else {
      if (res.message.includes('pending Administrator approval')) {
        setIsPendingApproval(true);
      } else {
        setErrorMessage(res.message);
      }
    }
  };

  return (
    <AuthCardLayout
      role="teacher"
      badgeText="Faculty &amp; Trainer Portal"
      heroHeadline="Empower Students. Track Real-World Spoken Growth."
      heroDescription="Manage classroom batches, review speaking recordings, assign targeted grammar games, mark attendance, and upload customized curriculum materials."
      portalTitle="TEACHER LOGIN"
      portalSubtitle="Welcome, Faculty Member! Sign in to access your teaching hub."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-2xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {isPendingApproval && (
          <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium rounded-2xl space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-amber-800">
              <Info className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Registration Under Review</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              Your teacher registration has been received and is awaiting Super Administrator approval. You will be activated shortly.
            </p>
          </div>
        )}

        <GoogleSignInButton role="teacher" intent="login" label="Continue with Google" />

        <div className="relative flex items-center gap-3 py-0.5">
          <span className="h-px flex-1 bg-gray-200" />
          <span className="text-[11px] font-semibold text-gray-400">or sign in with email &amp; password</span>
          <span className="h-px flex-1 bg-gray-200" />
        </div>

        {/* Email or Mobile */}
        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">
            Registered Faculty Email
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={emailOrMobile}
              onChange={(e) => setEmailOrMobile(e.target.value)}
              placeholder="e.g. praveen@fuzion.com"
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] bg-white"
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-bold text-gray-700">Password</label>
            <Link
              href="/auth/forgot-password?role=teacher"
              className="text-[11px] font-bold hover:underline"
              style={{ color: 'var(--accent, #0F5132)' }}
            >
              Forgot Password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your faculty password"
              className="w-full pl-10 pr-10 py-2.5 rounded-2xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] bg-white"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="p-1 text-gray-400 hover:text-gray-600 absolute right-3 top-1/2 -translate-y-1/2"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full py-3 text-white font-bold text-xs rounded-2xl shadow-sm transition-opacity hover:opacity-95 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: 'var(--accent, #0F5132)' }}
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Verifying Faculty Authorization...</span>
            </>
          ) : (
            <>
              <span>LOGIN TO TEACHER DASHBOARD</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>

        {/* Sign-up link */}
        <div className="text-center pt-4 border-t border-slate-200/80 dark:border-white/10">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Invited by administration?{' '}
            <Link
              href="/auth/teacher/signup"
              className="font-bold hover:underline"
              style={{ color: 'var(--accent, #0F5132)' }}
            >
              Teacher Registration
            </Link>
          </p>
        </div>
      </form>
    </AuthCardLayout>
  );
}
