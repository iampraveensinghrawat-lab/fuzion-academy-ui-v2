'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuthCardLayout from '@/components/auth/AuthCardLayout';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import { useAuthStore } from '@/lib/authStore';
import {
  User,
  Phone,
  HeartHandshake,
  KeyRound,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle,
  ShieldCheck,
} from 'lucide-react';

interface PendingGoogleInfo {
  verified: boolean;
  configured: boolean;
  redirectUri?: string;
  email?: string;
  name?: string;
  picture?: string | null;
}

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  not_configured:
    'Google Sign-Up is not configured on this server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel / .env.local.',
  cancelled: 'Google sign-in was cancelled. Please try again to register.',
  invalid_state: 'Security verification expired. Please click "Sign up with Google" again.',
  email_unverified: 'Your Google account email is not verified by Google.',
  oauth_failed: 'Could not complete Google verification. Please try again.',
};

export default function ParentSignUpPage() {
  const router = useRouter();

  const [checkingGoogle, setCheckingGoogle] = useState(true);
  const [googleInfo, setGoogleInfo] = useState<PendingGoogleInfo>({
    verified: false,
    configured: true,
  });

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [relationship, setRelationship] = useState<'Father' | 'Mother' | 'Guardian' | 'Other authorised guardian'>('Mother');
  const [studentCode, setStudentCode] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const relationships = ['Father', 'Mother', 'Guardian', 'Other authorised guardian'] as const;

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const gErr = params.get('google_error');
    if (gErr) {
      if (gErr === 'wrong_role') {
        const actual = params.get('actual_role') || 'another';
        setErrorMessage(
          `This Google account is already registered as a ${actual.toUpperCase()} account. Please sign in through the ${actual} portal.`
        );
      } else {
        setErrorMessage(GOOGLE_ERROR_MESSAGES[gErr] || 'Google sign-up could not be completed.');
      }
    }

    fetch(`/api/auth/google/pending?role=parent&t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setGoogleInfo(data);
        if (data.verified && data.name) {
          setFullName(data.name);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingGoogle(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSwitchGoogle = async () => {
    await fetch('/api/auth/google/pending', {
      method: 'DELETE',
      credentials: 'include',
    }).catch(() => {});
    setGoogleInfo((prev) => ({ ...prev, verified: false, email: undefined, name: undefined, picture: null }));
    setFullName('');
    setErrorMessage('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setErrorMessage('');
    setSuccessMessage('');

    if (!googleInfo.verified || !googleInfo.email) {
      setErrorMessage('Please verify your email using "Sign up with Google" first.');
      return;
    }

    const cleanCode = studentCode.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMessage("Please enter your child's Student ID Code (e.g. FA-STU-103).");
      return;
    }

    setIsLoading(true);

    try {
      // 1. Verify child's Student ID Code against server registry
      const verifyRes = await fetch(
        `/api/parent/verify-code?code=${encodeURIComponent(cleanCode)}&t=${Date.now()}`,
        { cache: 'no-store' }
      );
      const verifyData = await verifyRes.json().catch(() => ({}));

      if (!verifyRes.ok || !verifyData.valid || !verifyData.student) {
        setIsLoading(false);
        setErrorMessage(
          verifyData.error ||
            `No student was found with Student ID "${cleanCode}". Please verify your child's admission code.`
        );
        return;
      }

      // 2. Persist parent account with verified Google identity (server mints fa_session)
      const userSyncRes = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          mode: 'signup',
          name: fullName.trim(),
          email: googleInfo.email,
          mobile: mobile.trim(),
          role: 'parent',
          relationship,
        }),
      });

      const userSyncData = await userSyncRes.json().catch(() => ({}));
      if (!userSyncRes.ok || !userSyncData.user) {
        setIsLoading(false);
        setErrorMessage(
          userSyncData.error || 'Could not register parent account. Please try again.'
        );
        return;
      }

      const savedUser = {
        ...userSyncData.user,
        relationship,
        linkedStudentCodes: [verifyData.student.studentCode],
      };

      // Also link the child code via authenticated parent endpoint if available
      await fetch('/api/parent/children', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ studentCode: verifyData.student.studentCode }),
      }).catch(() => {});

      useAuthStore.setState((state) => ({
        currentUser: savedUser,
        accounts: [
          savedUser,
          ...state.accounts.filter((a) => a.email.toLowerCase() !== savedUser.email.toLowerCase()),
        ],
      }));

      setSuccessMessage('Parent account created with your verified Google email! Redirecting...');
      setTimeout(() => {
        router.push('/parent/dashboard');
      }, 900);
    } catch {
      setIsLoading(false);
      setErrorMessage('Registration failed. Please try again.');
    }
  };

  return (
    <AuthCardLayout
      role="parent"
      badgeText="Parent &amp; Guardian Enrollment"
      heroHeadline="Stay Connected to Your Child's Success."
      heroDescription="Get instant transparency on attendance logs, fee status, games played, and teacher recommendations with one-click verified Google registration."
      portalTitle="PARENT REGISTRATION"
      portalSubtitle="Sign up with your verified Google account to link your child."
    >
      {checkingGoogle ? (
        <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-gray-500">
          <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--accent, #0F5132)' }} />
          <span>Checking Google verification status...</span>
        </div>
      ) : !googleInfo.verified ? (
        <div className="space-y-4">
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-2xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Google-Verified Parent Access</span>
            </div>
            <p className="text-[11px] text-emerald-800 leading-relaxed">
              Sign up with Google first to verify your email address. Then link your child&apos;s Student ID Code on the next step.
            </p>
          </div>

          <GoogleSignInButton role="parent" intent="signup" label="Sign up with Google" />

          {!googleInfo.configured && googleInfo.redirectUri && (
            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-[11px] text-amber-900 space-y-1">
              <p className="font-bold">Admin Setup Required:</p>
              <p>
                Add <code>GOOGLE_CLIENT_ID</code> &amp; <code>GOOGLE_CLIENT_SECRET</code> in Vercel / <code>.env.local</code>, and register this Redirect URI in Google Cloud Console:
              </p>
              <code className="block break-all bg-white/80 px-2 py-1 rounded border border-amber-200 text-[10px]">
                {googleInfo.redirectUri}
              </code>
            </div>
          )}

          <div className="text-center pt-3 border-t border-slate-200/80">
            <p className="text-xs text-gray-600">
              Already registered?{' '}
              <Link
                href="/auth/parent/login"
                className="font-bold hover:underline"
                style={{ color: 'var(--accent, #0F5132)' }}
              >
                Sign in to Parent Portal
              </Link>
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-2xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-2xl flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Verified Google Identity Card */}
          <div className="p-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {googleInfo.picture ? (
                <img
                  src={googleInfo.picture}
                  alt={fullName || googleInfo.email || 'Google user'}
                  className="w-9 h-9 rounded-full object-cover border border-emerald-300 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-emerald-700 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {(fullName || googleInfo.email || 'P').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                  <CheckCircle className="w-3 h-3" />
                  Google Email Verified
                </span>
                <p className="text-xs font-bold text-gray-900 truncate">{googleInfo.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSwitchGoogle}
              className="text-[11px] font-bold text-emerald-800 hover:underline shrink-0 cursor-pointer"
            >
              Switch
            </button>
          </div>

          {/* Full Name & Mobile */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Parent Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Sunita Sharma"
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Contact Mobile</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="9876500001"
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-white"
                />
              </div>
            </div>
          </div>

          {/* Relationship & Child's Student Code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Relationship</label>
              <div className="relative">
                <HeartHandshake className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value as typeof relationship)}
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                >
                  {relationships.map((rel) => (
                    <option key={rel} value={rel}>
                      {rel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Child&apos;s Student ID Code *
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="e.g. FA-STU-103"
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-mono uppercase font-bold focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-white"
                />
              </div>
            </div>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 text-white font-bold text-xs rounded-2xl shadow-sm hover:opacity-95 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Linking Child &amp; Creating Account...</span>
              </>
            ) : (
              <>
                <span>COMPLETE PARENT REGISTRATION</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}
    </AuthCardLayout>
  );
}
