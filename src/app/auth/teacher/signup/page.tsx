'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import AuthCardLayout from '@/components/auth/AuthCardLayout';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import {
  User,
  Phone,
  GraduationCap,
  Briefcase,
  Key,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle,
  Clock,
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

export default function TeacherSignUpPage() {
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
    setGoogleInfo((prev) => ({ ...prev, verified: false, email: undefined, name: undefined, picture: null }));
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
      badgeText="Faculty Registration"
      heroHeadline="Join Our Renowned Faculty Team."
      heroDescription="Fuzion Academy values passionate trainers who combine academic rigor with conversational confidence building. Registration requires a verified Google account and an authorized invitation code."
      portalTitle="TEACHER REGISTRATION"
      portalSubtitle="Verify your faculty Google account and submit your profile."
    >
      {isPendingSuccess ? (
        <div className="p-6 bg-amber-50 border-2 border-amber-200 rounded-3xl space-y-4 text-center animate-scale-in">
          <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto shadow-sm">
            <Clock className="w-8 h-8 animate-pulse" />
          </div>

          <h3 className="text-lg font-black text-amber-950">
            Registration Submitted &bull; Pending Approval
          </h3>

          <p className="text-xs text-amber-800 leading-relaxed max-w-sm mx-auto">
            Thank you, <span className="font-bold">{fullName}</span>! Your faculty registration with verified Google email <span className="font-bold">{googleInfo.email}</span> and invitation code <span className="font-mono font-bold">{invitationCode}</span> has been sent to Super Administration for review.
          </p>

          <Link
            href="/auth/teacher/login"
            className="inline-block px-6 py-2.5 text-white font-bold text-xs rounded-xl shadow-md transition-opacity hover:opacity-95"
            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
          >
            Go to Teacher Login Screen &rarr;
          </Link>
        </div>
      ) : checkingGoogle ? (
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
              <span>Google-Verified Faculty Registration</span>
            </div>
            <p className="text-[11px] text-emerald-800 leading-relaxed">
              Sign up with your Google account first to verify your faculty email. On the next step, enter your qualifications and authorized Teacher Invitation Code.
            </p>
          </div>

          <GoogleSignInButton role="teacher" intent="signup" label="Sign up with Google" />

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
              Already approved?{' '}
              <Link
                href="/auth/teacher/login"
                className="font-bold hover:underline"
                style={{ color: 'var(--accent, #0F5132)' }}
              >
                Sign in to Teacher Portal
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
                  {(fullName || googleInfo.email || 'T').charAt(0).toUpperCase()}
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
                  placeholder="e.g. Vikram Malhotra"
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-white"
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
                  placeholder="9812345678"
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-white"
                />
              </div>
            </div>
          </div>

          {/* Qualification & Experience */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Highest Qualification</label>
              <div className="relative">
                <GraduationCap className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="e.g. M.A. English / CELTA"
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Teaching Experience</label>
              <div className="relative">
                <Briefcase className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  placeholder="3+ Years"
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-white"
                />
              </div>
            </div>
          </div>

          {/* Specialisation & Invite Code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Teaching Specialisation</label>
              <select
                value={specialisation}
                onChange={(e) => setSpecialisation(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                {specialisations.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Teacher Invitation Code *</label>
              <div className="relative">
                <Key className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={invitationCode}
                  onChange={(e) => setInvitationCode(e.target.value)}
                  placeholder="ENTER INVITE CODE"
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
                <span>Submitting Faculty Application...</span>
              </>
            ) : (
              <>
                <span>SUBMIT FACULTY APPLICATION</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}
    </AuthCardLayout>
  );
}
