'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import AuthCardLayout from '@/components/auth/AuthCardLayout';
import {
  getAcademyInitials,
  useTenantBranding,
  withAcademyParam,
} from '@/lib/useTenantBranding';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, AlertCircle, CheckCircle, Clock } from 'lucide-react';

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

export default function TeacherSignUpPage() {
  const brand = useTenantBranding();
  const [checkingGoogle, setCheckingGoogle] = useState(true);
  const [googleInfo, setGoogleInfo] = useState<PendingGoogleInfo>({
    verified: false,
    configured: true,
  });

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [qualification, setQualification] = useState('');
  const [experienceYears, setExperienceYears] = useState('3+ Years');
  const [specialisation, setSpecialisation] = useState('Spoken English');
  const [invitationCode, setInvitationCode] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isPendingSuccess, setIsPendingSuccess] = useState(false);

  const specialisations = [
    'Spoken English',
    'Grammar',
    'Communication Skills',
    'Public Speaking',
    'Interview Preparation',
    'IELTS',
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

    fetch(`/api/auth/google/pending?role=teacher&t=${Date.now()}`, {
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

    if (!googleInfo.verified || !googleInfo.email) {
      setErrorMessage('Please verify your faculty email using "Sign up with Google" first.');
      return;
    }

    setIsLoading(true);

    try {
      const apiRes = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          mode: 'signup',
          name: fullName.trim(),
          email: googleInfo.email,
          mobile: mobile.trim(),
          role: 'teacher',
          status: 'pending_approval',
          qualification: qualification.trim(),
          experienceYears: experienceYears.trim(),
          specialisation,
          invitationCodeUsed: invitationCode.trim().toUpperCase(),
          academySlug: brand.slug || undefined,
        }),
      });

      const apiData = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        setIsLoading(false);
        setErrorMessage(
          apiData.error ||
            'Invalid or expired Teacher Invitation Code. Please contact administration.'
        );
        return;
      }

      setIsLoading(false);
      setIsPendingSuccess(true);
    } catch {
      setIsLoading(false);
      setErrorMessage('Registration failed. Please try again.');
    }
  };

  return (
    <AuthCardLayout
      role="teacher"
      minimalCard
      badgeText="Faculty Registration"
      heroHeadline="Join Our Renowned Faculty Team."
      heroDescription={`${brand.name} values passionate trainers who combine academic rigor with conversational confidence building. Registration requires a verified Google account and an authorized invitation code.`}
      portalTitle="TEACHER REGISTRATION"
      portalSubtitle="Verify your faculty Google account and submit your profile."
    >
      <div
        className={`w-full mx-auto rounded-2xl border border-[#E5E4DE] dark:border-[#242C27] bg-white dark:bg-[#111513] px-7 py-9 shadow-sm flex flex-col gap-7 ${
          googleInfo.verified && !isPendingSuccess ? 'max-w-md' : 'max-w-[390px]'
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
            Create Teacher Account
          </h1>
          <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
            {isPendingSuccess
              ? 'Your application has been sent for review.'
              : googleInfo.verified
                ? 'Complete your faculty profile and invite code.'
                : 'Verify your faculty email with Google first.'}
          </p>
        </div>

        {isPendingSuccess ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <Clock className="size-6" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-[#131A15] dark:text-[#E7EEE9]">
                Pending Admin Approval
              </h2>
              <p className="text-xs text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
                Thank you, <span className="font-semibold text-[#131A15] dark:text-[#E7EEE9]">{fullName}</span>! Your faculty application for{' '}
                <span className="font-semibold text-[#131A15] dark:text-[#E7EEE9]">{googleInfo.email}</span> with code{' '}
                <span className="font-mono font-semibold text-[#131A15] dark:text-[#E7EEE9]">{invitationCode}</span> is awaiting Super Administrator approval.
              </p>
            </div>

            <Link
              href={withAcademyParam('/auth/teacher/login', brand.slug)}
              className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[var(--accent,#0F5132)] text-white text-sm font-medium hover:opacity-92 transition-opacity"
            >
              Back to Teacher Login
            </Link>
          </div>
        ) : checkingGoogle ? (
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

            <GoogleSignInButton role="teacher" intent="signup" label="Sign up with Google" />

            <p className="text-[11px] text-center text-[#646D67] dark:text-[#9BA69F] leading-relaxed">
              On the next step, you&apos;ll enter your qualifications and authorized Teacher Invitation Code.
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
              <span>Already approved? </span>
              <Link
                href={withAcademyParam('/auth/teacher/login', brand.slug)}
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
                    {(fullName || googleInfo.email || 'T').charAt(0).toUpperCase()}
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
                  placeholder="Vikram Malhotra"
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
                  placeholder="9812345678"
                  className="h-10"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLASS}>Highest qualification</label>
                <Input
                  type="text"
                  required
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="M.A. English / CELTA"
                  className="h-10"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Experience</label>
                <Input
                  type="text"
                  required
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  placeholder="3+ Years"
                  className="h-10"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLASS}>Specialisation</label>
                <select
                  value={specialisation}
                  onChange={(e) => setSpecialisation(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {specialisations.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Invitation code *</label>
                <Input
                  type="text"
                  required
                  value={invitationCode}
                  onChange={(e) => setInvitationCode(e.target.value)}
                  placeholder="INVITE CODE"
                  className="h-10 font-mono uppercase font-semibold"
                />
              </div>
            </div>

            <Button type="submit" disabled={isLoading} className="w-full mt-1">
              {isLoading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Submitting application...</span>
                </>
              ) : (
                <span>Submit application</span>
              )}
            </Button>

            <div className="text-center text-sm text-[#646D67] dark:text-[#9BA69F] pt-1">
              <span>Already approved? </span>
              <Link
                href={withAcademyParam('/auth/teacher/login', brand.slug)}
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
