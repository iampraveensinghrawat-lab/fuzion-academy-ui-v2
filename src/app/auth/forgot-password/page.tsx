'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import AuthCardLayout from '@/components/auth/AuthCardLayout';
import { useTenantBranding, withAcademyParam } from '@/lib/useTenantBranding';
import { UserRole } from '@/lib/authStore';
import { Mail, ArrowRight, Loader2, AlertCircle, CheckCircle, KeyRound } from 'lucide-react';

export const dynamic = 'force-dynamic';

const VALID_ROLES = new Set<UserRole>(['student', 'teacher', 'admin', 'parent']);

function ForgotPasswordContent() {
  const brand = useTenantBranding();
  const searchParams = useSearchParams();
  const rawRole = (searchParams.get('role') || '').trim().toLowerCase() as UserRole;
  const initialRole: UserRole = VALID_ROLES.has(rawRole) ? rawRole : 'student';

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>(initialRole);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successData, setSuccessData] = useState<{ message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setIsLoading(true);
    setErrorMessage('');
    setSuccessData(null);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          role,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        setSuccessData({
          message:
            data.message ||
            `If an account exists for ${email.trim().toLowerCase()}, a password reset link has been sent to your email.`,
        });
      } else {
        setErrorMessage(
          data.error || 'Could not dispatch password reset email. Please try again.'
        );
      }
    } catch {
      setErrorMessage('Network error while contacting mail server. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthCardLayout
      role={role}
      badgeText="Account Security"
      heroHeadline="Recover Your Account Securely."
      heroDescription={`Enter your verified ${brand.name} email address. We will generate a cryptographically secure, time-limited single-use reset token.`}
      portalTitle="FORGOT PASSWORD"
      portalSubtitle="Enter your registered email address to receive a password reset link."
    >
      {successData ? (
        <div className="p-6 bg-emerald-50 border-2 border-emerald-200 rounded-3xl space-y-4 animate-scale-in">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle className="w-8 h-8" />
          </div>

          <div className="text-center space-y-1">
            <h3 className="font-extrabold text-sm sm:text-base text-emerald-950">
              Reset Link Dispatched
            </h3>
            <p className="text-xs text-emerald-800 leading-relaxed">
              {successData.message}
            </p>
          </div>

          <div className="p-3 bg-white rounded-2xl border border-emerald-200 text-xs text-center text-gray-600">
            Check your Gmail Inbox, Spam, or Promotions folder for an email from <strong>{brand.name}</strong>.
          </div>

          <div className="pt-2 text-center">
            <Link
              href={withAcademyParam(`/auth/${role}/login`, brand.slug)}
              className="text-xs font-bold hover:underline"
              style={{ color: 'var(--fernly-accent-text, #0F5132)' }}
            >
              &larr; Back to {role.toUpperCase()} Login
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && (
            <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-2xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Role selector */}
          <div>
            <span className="block text-xs font-bold text-gray-700 mb-1">Select User Portal</span>
            <div className="grid grid-cols-4 gap-2">
              {(['student', 'teacher', 'admin', 'parent'] as UserRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  style={role === r ? { backgroundColor: 'var(--accent, #0F5132)' } : undefined}
                  className={`py-1.5 text-xs font-bold rounded-xl capitalize transition-all cursor-pointer ${
                    role === r
                      ? 'text-white shadow-sm'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Email */}
          <div>
            <label htmlFor="forgot-email" className="block text-xs font-bold text-gray-700 mb-1">
              Registered Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="forgot-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. rahul@example.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-gray-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600/30 bg-white"
              />
            </div>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading}
            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
            className="w-full py-3 hover:opacity-95 text-white font-extrabold text-xs rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2 cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating Cryptographic Token...</span>
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4" />
                <span>SEND PASSWORD RESET LINK</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <div className="text-center pt-4 border-t border-gray-100">
            <Link
              href={withAcademyParam(`/auth/${role}/login`, brand.slug)}
              className="text-xs font-bold text-gray-600 hover:text-indigo-600"
            >
              &larr; Remember your password? Return to login
            </Link>
          </div>
        </form>
      )}
    </AuthCardLayout>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center p-8 text-indigo-600 font-bold">Loading Password Reset...</div>}>
      <ForgotPasswordContent />
    </Suspense>
  );
}
