'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuthCardLayout from '@/components/auth/AuthCardLayout';
import {
  getAcademyInitials,
  useTenantBranding,
  withAcademyParam,
} from '@/lib/useTenantBranding';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/lib/authStore';
import { useAppStore } from '@/lib/store';
import { Loader2, AlertCircle, CheckCircle } from 'lucide-react';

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

const SELECT_CLASS =
  'flex h-10 w-full rounded-lg border border-[#DCDBD5] dark:border-[#2A332E] bg-white dark:bg-[#111513] px-3 text-sm text-[#131A15] dark:text-[#E7EEE9] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent,#0F5132)] focus-visible:border-[var(--accent,#0F5132)]';

const LABEL_CLASS = 'block text-xs font-medium text-[#4A534D] dark:text-[#B0BBB4] mb-1';

export default function StudentSignUpPage() {
  const router = useRouter();
  const brand = useTenantBranding();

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
      } else if (gErr === 'wrong_academy') {
        const actualAcademy = params.get('actual_academy');
        setErrorMessage(
          actualAcademy
            ? `This Google account is registered with a different academy (${actualAcademy}). Please sign in through that academy's portal.`
            : 'This Google account is registered with a different academy. Please sign in through your academy portal.'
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
    setGoogleInfo((prev) => ({
      ...prev,
      verified: false,
      email: undefined,
      name: undefined,
      picture: null,
    }));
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
          academySlug: brand.slug || undefined,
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
        academyId: st.academyId,
        academySlug: st.academySlug || brand.slug || undefined,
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
      if (typeof window !== 'undefined') {
        try {
          if (userObj.academySlug && userObj.academySlug !== 'fuzion-academy') {
            window.sessionStorage.setItem('fa_active_academy_slug', userObj.academySlug);
          } else {
            window.sessionStorage.removeItem('fa_active_academy_slug');
          }
        } catch {}
      }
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
      minimalCard
      badgeText="Student Registration"
      heroHeadline={`Join ${brand.name}. Learn English Naturally.`}
      heroDescription="Join 5,000+ confident speakers across Ghaziabad and NCR. Benefit from structured CEFR modules, interactive games, and live classes."
      portalTitle="STUDENT REGISTRATION"
      portalSubtitle="Sign up with your verified Google account in seconds."
    >
      <div
        className={`w-full mx-auto rounded-2xl border border-[#E5E4DE] dark:border-[#242C27] bg-white dark:bg-[#111513] px-7 py-9 shadow-sm flex flex-col gap-7 ${
          googleInfo.verified ? 'max-w-md' : 'max-w-[390px]'
        }`}
      >
        {/* Centered Brand Lockup + Heading */}
        <div className="flex flex-col items-center gap-2 text-center">
          <Link href={withAcademyParam('/auth', brand.slug)} className="inline-flex items-center gap-2.5">
            {brand.logoUrl ? (
              <img
                src={brand.logoUrl}
                alt={brand.name}
                className="w-8 h-8 rounded-lg object-contain bg-white border border-[#E5E4DE] dark:border-[#242C27] p-0.5 shrink-0"
              />
            ) : (
              <span
                className="w-8 h-8 rounded-lg text-white font-extrabold text-[11px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: brand.primaryHex }}
              >
                {getAcademyInitials(brand.name)}
              </span>
            )}
            <span className="text-base font-semibold tracking-tight text-[#131A15] dark:text-[#E7EEE9]">
              {brand.name}
            </span>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-[#131A15] dark:text-[#E7EEE9] mt-2">
            Create Student Account
          </h1>
          <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
            {googleInfo.verified
              ? 'Finish your profile details to start learning.'
              : 'Verify your real email automatically with Google.'}
          </p>
        </div>

        {checkingGoogle ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-[#646D67] dark:text-[#9BA69F]">
            <Loader2 className="size-5 animate-spin text-[var(--accent,#0F5132)] dark:text-[#6EE7B7]" />
            <span>Checking Google verification status...</span>
          </div>
        ) : !googleInfo.verified ? (
          <div className="flex flex-col gap-5">
            {errorMessage && (
              <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-start gap-2">
                <AlertCircle className="size-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            <GoogleSignInButton role="student" intent="signup" label="Sign up with Google" />

            <p className="text-[11px] text-center text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
              No OTP or password required. Google verifies your email so your account is always secure and recoverable.
            </p>

            {!googleInfo.configured && googleInfo.redirectUri && (
              <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-semibold">Admin Setup Required:</p>
                <p>
                  Add <code>GOOGLE_CLIENT_ID</code> &amp; <code>GOOGLE_CLIENT_SECRET</code> in Vercel / <code>.env.local</code>, and register this Redirect URI in Google Cloud Console:
                </p>
                <code className="block break-all bg-white/80 dark:bg-black/30 px-2 py-1 rounded border border-amber-200 dark:border-amber-500/30 text-[10px]">
                  {googleInfo.redirectUri}
                </code>
              </div>
            )}

            <div className="text-center text-sm text-[#646D67] dark:text-[#9BA69F]">
              <span>Already have an account? </span>
              <Link
                href={withAcademyParam('/auth/student/login', brand.slug)}
                className="font-semibold text-[var(--accent,#0F5132)] dark:text-[#6EE7B7] hover:underline"
              >
                Login
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {errorMessage && (
              <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-start gap-2">
                <AlertCircle className="size-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 text-xs font-medium flex items-center gap-2">
                <CheckCircle className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Compact Verified Google Chip */}
            <div className="p-2.5 rounded-lg border border-[#E5E4DE] dark:border-[#242C27] bg-[#F7F6F3] dark:bg-[#171C19] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {googleInfo.picture ? (
                  <img
                    src={googleInfo.picture}
                    alt={fullName || googleInfo.email || 'Google user'}
                    className="w-8 h-8 rounded-full object-cover border border-[#DCDBD5] dark:border-[#2A332E] shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[var(--accent,#0F5132)] text-white font-semibold text-xs flex items-center justify-center shrink-0">
                    {(fullName || googleInfo.email || 'S').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--accent,#0F5132)] dark:text-[#6EE7B7]">
                    <CheckCircle className="size-3" />
                    Verified via Google
                  </span>
                  <p className="text-xs font-medium text-[#131A15] dark:text-[#E7EEE9] truncate">
                    {googleInfo.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSwitchGoogle}
                className="text-xs font-medium text-[var(--accent,#0F5132)] dark:text-[#6EE7B7] hover:underline shrink-0 cursor-pointer"
              >
                Switch
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLASS}>Full name</label>
                <Input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aman Verma"
                  className="h-10"
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Mobile number</label>
                <Input
                  type="tel"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="9876543210"
                  className="h-10"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLASS}>Age</label>
                <Input
                  type="text"
                  required
                  value={ageOrDob}
                  onChange={(e) => setAgeOrDob(e.target.value)}
                  placeholder="22"
                  className="h-10"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Level</label>
                <select
                  value={cefrLevel}
                  onChange={(e) => setCefrLevel(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {proficiencyLevels.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Batch</label>
                <select
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="B1-Evening">B1-Evening</option>
                  <option value="A2-Morning">A2-Morning</option>
                  <option value="B2-Advanced">B2-Advanced</option>
                  <option value="IELTS-Batch">IELTS-Batch</option>
                </select>
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS}>Primary course</label>
              <select
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                className={SELECT_CLASS}
              >
                {courses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-start gap-2 text-xs text-[#646D67] dark:text-[#9BA69F] cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 rounded border-[#DCDBD5] dark:border-[#2A332E] accent-[var(--accent,#0F5132)]"
              />
              <span>I accept the Academy Terms of Service and Privacy Policy.</span>
            </label>

            <Button type="submit" disabled={isLoading} className="w-full mt-1">
              {isLoading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Creating account...</span>
                </>
              ) : (
                <span>Create account</span>
              )}
            </Button>

            <div className="text-center text-sm text-[#646D67] dark:text-[#9BA69F] pt-1">
              <span>Already have an account? </span>
              <Link
                href={withAcademyParam('/auth/student/login', brand.slug)}
                className="font-semibold text-[var(--accent,#0F5132)] dark:text-[#6EE7B7] hover:underline"
              >
                Login
              </Link>
            </div>
          </form>
        )}
      </div>
    </AuthCardLayout>
  );
}
