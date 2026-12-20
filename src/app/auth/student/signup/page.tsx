'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuthCardLayout from '@/components/auth/AuthCardLayout';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import { useAuthStore } from '@/lib/authStore';
import { useAppStore } from '@/lib/store';
import {
  User,
  Phone,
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

export default function StudentSignUpPage() {
  const router = useRouter();

  const [checkingGoogle, setCheckingGoogle] = useState(true);
  const [googleInfo, setGoogleInfo] = useState<PendingGoogleInfo>({
    verified: false,
    configured: true,
  });

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [ageOrDob, setAgeOrDob] = useState('22');
  const [cefrLevel, setCefrLevel] = useState('Intermediate');
  const [course, setCourse] = useState('Spoken English');
  const [batchCode, setBatchCode] = useState('B1-Evening');
  const [acceptTerms, setAcceptTerms] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const proficiencyLevels = [
    'Beginner',
    'Elementary',
    'Pre-Intermediate',
    'Intermediate',
    'Upper-Intermediate',
    'Advanced',
  ];

  const courses = [
    'Spoken English',
    'Grammar',
    'Communication Skills',
    'Public Speaking',
    'Interview Preparation',
    'IELTS Preparation',
    'Personality Development',
  ];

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

    fetch(`/api/auth/google/pending?role=student&t=${Date.now()}`, {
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
      setErrorMessage('Please verify your account using "Sign up with Google" first.');
      return;
    }

    if (!acceptTerms) {
      setErrorMessage('Please accept the Academy Terms of Service and Privacy Policy to proceed.');
      return;
    }

    setIsLoading(true);

    try {
      const apiRes = await fetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          mode: 'signup',
          name: fullName.trim(),
          email: googleInfo.email,
          mobile: mobile.trim(),
          ageOrDob,
          course,
          batch: batchCode || 'B1-Evening',
          cefrLevel,
          xp: 200,
          attendanceRate: 100,
          status: 'Active',
        }),
      });

      const apiData = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        setIsLoading(false);
        setErrorMessage(
          apiData.error || 'Unable to register student account. Please try again.'
        );
        return;
      }

      const st = apiData.student || {};
      const userObj = {
        id: st.id || '',
        name: st.name || fullName.trim(),
        email: st.email || googleInfo.email,
        mobile: st.mobile || mobile.trim(),
        role: 'student' as const,
        status: 'active' as const,
        avatar: googleInfo.picture || undefined,
        studentCode: st.studentCode,
        ageOrDob,
        cefrLevel: st.cefrLevel || cefrLevel,
        course,
        batch: st.batch || batchCode || 'B1-Evening',
        xp: typeof st.xp === 'number' ? st.xp : 200,
        level: 1,
        streak: 1,
        attendanceRate: typeof st.attendanceRate === 'number' ? st.attendanceRate : 100,
        createdDate: new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      };

      useAuthStore.setState((state) => ({
        currentUser: userObj,
        accounts: [
          userObj,
          ...state.accounts.filter((a) => a.email.toLowerCase() !== userObj.email.toLowerCase()),
        ],
      }));
      useAppStore.getState().setRole('student');
      useAppStore.getState().syncEnrolledStudents([{ ...userObj, status: 'Active' }]);
      useAppStore.setState({
        studentName: userObj.name,
        studentBatch: userObj.batch,
        studentCefr: userObj.cefrLevel,
        studentXp: userObj.xp,
        studentAttendance: userObj.attendanceRate,
      });

      setSuccessMessage('Account created with your verified Google email! Redirecting...');
      setTimeout(() => {
        router.push('/student/dashboard');
      }, 900);
    } catch {
      setIsLoading(false);
      setErrorMessage('Registration failed. Please try again.');
    }
  };

  return (
    <AuthCardLayout
      role="student"
      badgeText="Student Registration"
      heroHeadline="Join Fuzion Academy. Learn English Naturally."
      heroDescription="Join 5,000+ confident speakers across Ghaziabad and NCR. Benefit from structured CEFR modules, interactive games, and live classes."
      portalTitle="STUDENT REGISTRATION"
      portalSubtitle="Sign up with your verified Google account in seconds."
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
              <span>Google-Verified Sign-Up Only</span>
            </div>
            <p className="text-[11px] text-emerald-800 leading-relaxed">
              No OTP typing or passwords to forget. Signing up with Google verifies your real email automatically so your account is always secure and recoverable.
            </p>
          </div>

          <GoogleSignInButton role="student" intent="signup" label="Sign up with Google" />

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
              Already have an account?{' '}
              <Link
                href="/auth/student/login"
                className="font-bold hover:underline"
                style={{ color: 'var(--accent, #0F5132)' }}
              >
                Sign in to Student Portal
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
                  {(fullName || googleInfo.email || 'S').charAt(0).toUpperCase()}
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
              <label className="block text-xs font-bold text-gray-700 mb-1">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Aman Verma"
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Mobile Number</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="9876543210"
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] bg-white"
                />
              </div>
            </div>
          </div>

          {/* Age, Proficiency & Batch */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Age</label>
              <input
                type="text"
                required
                value={ageOrDob}
                onChange={(e) => setAgeOrDob(e.target.value)}
                placeholder="22"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Level</label>
              <select
                value={cefrLevel}
                onChange={(e) => setCefrLevel(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200 text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                {proficiencyLevels.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Batch</label>
              <select
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200 text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <option value="B1-Evening">B1-Evening</option>
                <option value="A2-Morning">A2-Morning</option>
                <option value="B2-Advanced">B2-Advanced</option>
                <option value="IELTS-Batch">IELTS-Batch</option>
              </select>
            </div>
          </div>

          {/* Course */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Primary Course</label>
            <select
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              {courses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Terms */}
          <label className="flex items-start gap-2 text-[11px] text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              className="mt-0.5 rounded border-gray-300"
            />
            <span>I accept the Academy Terms of Service and Privacy Policy.</span>
          </label>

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
                <span>Creating Student Account...</span>
              </>
            ) : (
              <>
                <span>COMPLETE STUDENT REGISTRATION</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}
    </AuthCardLayout>
  );
}
