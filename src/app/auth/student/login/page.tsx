'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AuthCardLayout from '@/components/auth/AuthCardLayout';
import { Login1 } from '@/components/ui/login-1';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding, withAcademyParam } from '@/lib/useTenantBranding';
import { AlertCircle } from 'lucide-react';

export default function StudentLoginPage() {
  const router = useRouter();
  const { loginWithSync } = useAuthStore();
  const brand = useTenantBranding();

  const [emailOrMobile, setEmailOrMobile] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gErr = params.get('google_error');
    if (!gErr) return;
    if (gErr === 'wrong_role') {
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

    const res = await loginWithSync(emailOrMobile, password, 'student', brand.slug || undefined);
    setIsLoading(false);

    if (res.success) {
      router.push('/student/dashboard');
    } else {
      setErrorMessage(res.message);
    }
  };

  return (
    <AuthCardLayout
      role="student"
      minimalCard
      badgeText="Student Portal"
      heroHeadline="Speak Confidently. Unlock Global Opportunities."
      heroDescription="Access your daily speaking streaks, 200+ interactive arcade games, AI Speaking Lab, and teacher feedback in one unified platform."
      portalTitle="STUDENT LOGIN"
      portalSubtitle="Welcome back, student! Continue your English learning journey."
    >
      <Login1
        embedded
        heading="Student Login"
        subheading="Continue your English learning journey."
        emailType="text"
        emailAutoComplete="username"
        emailPlaceholder="Email or registered mobile"
        emailValue={emailOrMobile}
        onEmailChange={setEmailOrMobile}
        passwordPlaceholder="Password"
        passwordValue={password}
        onPasswordChange={setPassword}
        forgotPasswordHref={withAcademyParam('/auth/forgot-password?role=student', brand.slug)}
        buttonText="Sign in"
        loadingText="Signing in..."
        isLoading={isLoading}
        googleHref={`/api/auth/google/start?role=student&intent=login${brand.slug ? `&academy=${encodeURIComponent(brand.slug)}` : ''}`}
        googleText="Continue with Google"
        footerText="Don't have an account?"
        footerLinkText="Sign up"
        footerHref={withAcademyParam('/auth/student/signup', brand.slug)}
        onSubmit={handleSubmit}
        alertSlot={
          errorMessage ? (
            <div
              role="alert"
              className="p-3 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="size-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          ) : null
        }
      />
    </AuthCardLayout>
  );
}
