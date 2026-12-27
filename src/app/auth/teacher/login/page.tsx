'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AuthCardLayout from '@/components/auth/AuthCardLayout';
import { Login1 } from '@/components/ui/login-1';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding, withAcademyParam } from '@/lib/useTenantBranding';
import { AlertCircle, Info } from 'lucide-react';

export default function TeacherLoginPage() {
  const router = useRouter();
  const { loginWithSync } = useAuthStore();
  const brand = useTenantBranding();

  const [emailOrMobile, setEmailOrMobile] = useState('');
  const [password, setPassword] = useState('');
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
    } else if (gErr === 'wrong_academy') {
      const actualAcademy = params.get('actual_academy');
      setErrorMessage(
        actualAcademy
          ? `This Google account is registered with a different academy (${actualAcademy}). Please sign in through that academy's portal.`
          : 'This Google account is registered with a different academy. Please sign in through your academy portal.'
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

    const res = await loginWithSync(emailOrMobile, password, 'teacher', brand.slug || undefined);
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

  const alerts =
    errorMessage || isPendingApproval ? (
      <div className="flex flex-col gap-2">
        {errorMessage && (
          <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-start gap-2">
            <AlertCircle className="size-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}
        {isPendingApproval && (
          <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
              <Info className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Registration Under Review</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              Your teacher registration has been received and is awaiting Super Administrator approval. You will be activated shortly.
            </p>
          </div>
        )}
      </div>
    ) : null;

  return (
    <AuthCardLayout
      role="teacher"
      minimalCard
      badgeText="Faculty &amp; Trainer Portal"
      heroHeadline="Empower Students. Track Real-World Spoken Growth."
      heroDescription="Manage classroom batches, review speaking recordings, assign targeted grammar games, mark attendance, and upload customized curriculum materials."
      portalTitle="TEACHER LOGIN"
      portalSubtitle="Welcome, Faculty Member! Sign in to access your teaching hub."
    >
      <Login1
        embedded
        heading="Teacher Login"
        subheading="Sign in to access your faculty workspace."
        emailType="text"
        emailAutoComplete="username"
        emailPlaceholder="Faculty email"
        emailValue={emailOrMobile}
        onEmailChange={setEmailOrMobile}
        passwordPlaceholder="Password"
        passwordValue={password}
        onPasswordChange={setPassword}
        forgotPasswordHref={withAcademyParam('/auth/forgot-password?role=teacher', brand.slug)}
        buttonText="Sign in"
        loadingText="Verifying..."
        isLoading={isLoading}
        googleHref={`/api/auth/google/start?role=teacher&intent=login${brand.slug ? `&academy=${encodeURIComponent(brand.slug)}` : ''}`}
        googleText="Continue with Google"
        footerText="Invited by administration?"
        footerLinkText="Register"
        footerHref={withAcademyParam('/auth/teacher/signup', brand.slug)}
        onSubmit={handleSubmit}
        alertSlot={alerts}
      />
    </AuthCardLayout>
  );
}
