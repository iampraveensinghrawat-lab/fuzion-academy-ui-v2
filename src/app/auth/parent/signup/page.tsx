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
import {
  getAcademyCodePrefixFromName,
  isValidClientStudentCode,
  useAuthStore,
} from '@/lib/authStore';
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

export default function ParentSignUpPage() {
  const router = useRouter();
  const brand = useTenantBranding();
  const exampleStudentCode = `${getAcademyCodePrefixFromName(brand.name)}-STU_101`;

  const [checkingGoogle, setCheckingGoogle] = useState(true);
  const [googleInfo, setGoogleInfo] = useState<PendingGoogleInfo>({
    verified: false,
    configured: true,
  });

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [relationship, setRelationship] = useState<
    'Father' | 'Mother' | 'Guardian' | 'Other authorised guardian'
  >('Mother');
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
      setErrorMessage('Please verify your email using "Sign up with Google" first.');
      return;
    }

    const cleanCode = studentCode.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMessage(`Please enter your child's Student ID Code (e.g. ${exampleStudentCode}).`);
      return;
    }
    if (!isValidClientStudentCode(cleanCode)) {
      setErrorMessage(
        `Invalid Student ID format. Please enter a valid Student ID Code (e.g. ${exampleStudentCode}).`
      );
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
          academySlug: brand.slug || undefined,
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
        academyId: userSyncData.user.academyId,
        academySlug: userSyncData.user.academySlug || brand.slug || undefined,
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
      if (typeof window !== 'undefined') {
        try {
          if (savedUser.academySlug && savedUser.academySlug !== 'fuzion-academy') {
            window.sessionStorage.setItem('fa_active_academy_slug', savedUser.academySlug);
          } else {
            window.sessionStorage.removeItem('fa_active_academy_slug');
          }
        } catch {}
      }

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
      minimalCard
      badgeText="Parent &amp; Guardian Enrollment"
      heroHeadline="Stay Connected to Your Child's Success."
      heroDescription="Get instant transparency on attendance logs, fee status, games played, and teacher recommendations with one-click verified Google registration."
      portalTitle="PARENT REGISTRATION"
      portalSubtitle="Sign up with your verified Google account to link your child."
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
            Create Parent Account
          </h1>
          <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
            {googleInfo.verified
              ? "Link your child's Student ID to finish setup."
              : 'Verify your email with Google to link your child.'}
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

            <GoogleSignInButton role="parent" intent="signup" label="Sign up with Google" />

            <p className="text-[11px] text-center text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
              On the next step, you&apos;ll enter your child&apos;s Student ID Code (e.g. {exampleStudentCode}) to connect your account.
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
              <span>Already registered? </span>
              <Link
                href={withAcademyParam('/auth/parent/login', brand.slug)}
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
                    {(fullName || googleInfo.email || 'P').charAt(0).toUpperCase()}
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
                <label className={LABEL_CLASS}>Parent full name</label>
                <Input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Sunita Sharma"
                  className="h-10"
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Contact mobile</label>
                <Input
                  type="tel"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="9876500001"
                  className="h-10"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLASS}>Relationship</label>
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value as typeof relationship)}
                  className={SELECT_CLASS}
                >
                  {relationships.map((rel) => (
                    <option key={rel} value={rel}>
                      {rel}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={LABEL_CLASS}>Student ID code *</label>
                <Input
                  type="text"
                  required
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder={exampleStudentCode}
                  className="h-10 font-mono uppercase font-semibold"
                />
              </div>
            </div>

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
              <span>Already registered? </span>
              <Link
                href={withAcademyParam('/auth/parent/login', brand.slug)}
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
