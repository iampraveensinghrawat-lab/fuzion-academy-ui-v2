'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle,
  KeyRound,
  Loader2,
  Mail,
  Send,
} from 'lucide-react';

export interface EmailVerificationFieldProps {
  label: string;
  placeholder: string;
  role: 'student' | 'teacher' | 'parent';
  name?: string;
  email: string;
  onEmailChange: (nextEmail: string) => void;
  verificationToken: string;
  onVerified: (token: string, verifiedEmail: string) => void;
  onClearVerification: () => void;
}

export default function EmailVerificationField({
  label,
  placeholder,
  role,
  name,
  email,
  onEmailChange,
  verificationToken,
  onVerified,
  onClearVerification,
}: EmailVerificationFieldProps) {
  const [codeSent, setCodeSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusError, setStatusError] = useState('');
  const [statusInfo, setStatusInfo] = useState('');

  const isVerified = Boolean(verificationToken);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleInputChange = (next: string) => {
    onEmailChange(next);
    if (isVerified || codeSent) {
      onClearVerification();
      setCodeSent(false);
      setOtpCode('');
    }
    setStatusError('');
    setStatusInfo('');
  };

  const handleChangeVerifiedEmail = () => {
    onClearVerification();
    setCodeSent(false);
    setOtpCode('');
    setCooldown(0);
    setStatusError('');
    setStatusInfo('');
  };

  const handleSendCode = async () => {
    if (sending || cooldown > 0) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setStatusError('Please enter a valid email address before sending the code.');
      setStatusInfo('');
      return;
    }

    setSending(true);
    setStatusError('');
    setStatusInfo('');

    try {
      const res = await fetch('/api/auth/verify-email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          name: name?.trim() || '',
          role,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0) {
          setCooldown(data.retryAfterSeconds);
        }
        setStatusError(
          data.error || 'Could not send verification code. Please check your email address.'
        );
        return;
      }

      setCodeSent(true);
      setOtpCode('');
      setCooldown(typeof data.cooldownSeconds === 'number' ? data.cooldownSeconds : 30);
      setStatusInfo(
        data.message ||
          '6-digit code sent! Check your Inbox and Spam folder, then enter it below.'
      );
    } catch {
      setStatusError('Network error while sending code. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmCode = async () => {
    if (verifying) return;
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setStatusError('Enter the 6-digit numeric code sent to your email.');
      return;
    }

    setVerifying(true);
    setStatusError('');
    setStatusInfo('');

    try {
      const res = await fetch('/api/auth/verify-email/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          code: cleanCode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.verificationToken) {
        setStatusError(data.error || 'Invalid or expired code. Please try again.');
        return;
      }

      onVerified(data.verificationToken, data.verifiedEmail || cleanEmail);
      setCodeSent(false);
      setOtpCode('');
      setStatusInfo('Email verified — Forgot Password recovery enabled.');
    } catch {
      setStatusError('Network error while verifying code. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-bold text-gray-700">{label}</label>
        {isVerified && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
            <CheckCircle className="w-3 h-3" />
            Verified
          </span>
        )}
      </div>

      <div className="flex items-stretch gap-2">
        <div className="relative flex-1 min-w-0">
          <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="email"
            required
            readOnly={isVerified}
            value={email}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={placeholder}
            className={`w-full pl-10 pr-3 py-2 rounded-xl border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] ${
              isVerified
                ? 'border-emerald-300 bg-emerald-50/50 text-gray-800'
                : 'border-gray-200 bg-white'
            }`}
          />
        </div>

        {isVerified ? (
          <button
            type="button"
            onClick={handleChangeVerifiedEmail}
            className="px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-[11px] font-bold text-gray-700 shrink-0 cursor-pointer transition-colors"
          >
            Change
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSendCode}
            disabled={sending || cooldown > 0}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold text-white shrink-0 disabled:opacity-60 cursor-pointer transition-opacity hover:opacity-95"
            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
          >
            {sending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              {sending
                ? 'Sending...'
                : cooldown > 0
                ? `Resend (${cooldown}s)`
                : codeSent
                ? 'Resend'
                : 'Send Code'}
            </span>
          </button>
        )}
      </div>

      {codeSent && !isVerified && (
        <div className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="relative flex-1 min-w-[140px]">
            <KeyRound className="w-3.5 h-3.5 text-emerald-700 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpCode}
              onChange={(e) => {
                setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                setStatusError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleConfirmCode();
                }
              }}
              placeholder="Enter 6-digit OTP"
              aria-label="6-digit email verification code"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-emerald-300 bg-white text-xs font-mono font-bold tracking-[0.25em] text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <button
            type="button"
            onClick={handleConfirmCode}
            disabled={verifying || otpCode.length !== 6}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0 disabled:opacity-55 cursor-pointer transition-colors"
          >
            {verifying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{verifying ? 'Verifying...' : 'Verify'}</span>
          </button>
        </div>
      )}

      {statusError && (
        <p className="flex items-start gap-1.5 text-[11px] font-semibold text-rose-600 leading-snug">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{statusError}</span>
        </p>
      )}

      {statusInfo && !statusError && (
        <p className="flex items-start gap-1.5 text-[11px] font-semibold text-emerald-700 leading-snug">
          <CheckCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{statusInfo}</span>
        </p>
      )}
    </div>
  );
}
