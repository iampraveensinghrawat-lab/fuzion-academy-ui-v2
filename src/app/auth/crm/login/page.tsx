'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  getAcademyInitials,
  useTenantBranding,
  withAcademyParam,
} from '@/lib/useTenantBranding';
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  Mail,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Sparkles,
  Kanban,
  MessageCircle,
  Phone,
  MapPin,
  CheckCircle2,
  LogOut,
  ShieldCheck,
} from 'lucide-react';

interface CrmCounselor {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'counselor' | 'admin' | 'teacher';
}

const CRM_HIGHLIGHTS = [
  { icon: Sparkles, label: 'AI Hot / Warm / Cold Lead Scoring' },
  { icon: Kanban, label: '5-Stage Kanban Admissions Pipeline' },
  { icon: MessageCircle, label: 'Instant WhatsApp Queue & Bot Simulator' },
];

export default function CrmLoginPage() {
  const router = useRouter();
  const brand = useTenantBranding();

  useEffect(() => {
    if (typeof document !== 'undefined' && !brand.isDefault) {
      document.title = `AI CRM Login | ${brand.name}`;
    }
  }, [brand.isDefault, brand.name]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeCounselor, setActiveCounselor] = useState<CrmCounselor | null>(null);
  const [activeIsAdmin, setActiveIsAdmin] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function checkAuth() {
      try {
        const res = await fetch('/api/crm/auth', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.authenticated && data?.counselor) {
          setActiveCounselor(data.counselor);
          setActiveIsAdmin(Boolean(data.isAdmin));
        }
      } catch {
        // Ignore transient check failure and render login form
      } finally {
        if (!cancelled) setCheckingSession(false);
      }
    }
    checkAuth();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setIsLoading(true);
    setErrorMessage('');

    try {
      const res = await fetch('/api/crm/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.success) {
        setErrorMessage(
          data?.error || data?.message || 'Invalid counselor email or password.'
        );
        setIsLoading(false);
        return;
      }

      router.push('/crm/dashboard');
    } catch {
      setErrorMessage('Network error while connecting to CRM authentication.');
      setIsLoading(false);
    }
  };

  const handleSignOutExisting = async () => {
    setSigningOut(true);
    try {
      await fetch('/api/crm/auth', {
        method: 'DELETE',
        credentials: 'include',
      });
      setActiveCounselor(null);
      setActiveIsAdmin(false);
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div
      className="min-h-screen grid grid-cols-1 lg:grid-cols-12 font-sans antialiased selection:text-white"
      style={{
        backgroundColor: 'var(--fernly-canvas)',
        color: 'var(--fernly-text)',
      }}
    >
      {/* LEFT PANEL — DEEP BOTANICAL BRAND PANEL (5/12 cols) */}
      <aside
        className="lg:col-span-5 relative overflow-hidden text-white flex flex-col justify-between px-7 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-12"
        style={{
          background:
            'linear-gradient(155deg, var(--accent, #0F5132) 0%, var(--accent-dark, #072819) 100%)',
        }}
      >
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.11]"
          viewBox="0 0 600 800"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="510" cy="110" r="85" stroke="white" strokeWidth="1.2" />
          <circle cx="510" cy="110" r="145" stroke="white" strokeWidth="1.2" />
          <circle cx="510" cy="110" r="205" stroke="white" strokeWidth="1" />
          <circle cx="70" cy="700" r="95" stroke="white" strokeWidth="1.2" />
          <circle cx="70" cy="700" r="165" stroke="white" strokeWidth="1.2" />
          <circle cx="70" cy="700" r="235" stroke="white" strokeWidth="1" />
        </svg>

        {/* Top Brand Mark */}
        <div className="relative z-10">
          <Link href={brand.isDefault || !brand.slug ? '/' : `/c/${encodeURIComponent(brand.slug)}`} className="inline-flex items-center gap-3 group">
            <div
              className="w-10 h-10 rounded-xl p-1 shadow-sm flex items-center justify-center overflow-hidden shrink-0 group-hover:scale-105 transition-transform font-extrabold text-xs"
              style={{
                backgroundColor: brand.logoUrl ? 'rgba(255,255,255,0.95)' : brand.primaryHex,
                color: '#FFFFFF',
                border: brand.logoUrl ? undefined : '1px solid rgba(255,255,255,0.35)',
              }}
            >
              {brand.logoUrl ? (
                <img
                  src={brand.logoUrl}
                  alt={brand.name}
                  className="w-full h-full object-contain"
                />
              ) : (
                getAcademyInitials(brand.name)
              )}
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white block leading-tight">
                {brand.name}
              </span>
              <span className="text-[11px] font-medium text-white/80 block">
                AI CRM &amp; Admissions Command
              </span>
            </div>
          </Link>
        </div>

        {/* Center Hero */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 my-10 lg:my-0 space-y-6"
        >
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold uppercase tracking-wider text-white">
              <ShieldCheck className="w-3.5 h-3.5" />
              Counselor &amp; Admissions Portal
            </span>
            <h1 className="text-3xl sm:text-4xl xl:text-[40px] font-bold tracking-tight leading-[1.12] text-white">
              Convert Enquiries Into
              <br />
              Confident Speakers
            </h1>
            <p className="text-sm sm:text-base text-white/80 font-normal max-w-md leading-relaxed">
              Manage walk-ins, phone enquiries, AI lead scores, follow-up schedules, and WhatsApp outreach from one command center.
            </p>
          </div>

          <div className="space-y-2.5 max-w-sm">
            {CRM_HIGHLIGHTS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.35, delay: 0.1 + idx * 0.07 }}
                  className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-black/20 border border-white/15 backdrop-blur-xs text-sm font-medium text-white/95"
                >
                  <Icon className="w-4 h-4 text-white/85 shrink-0" />
                  <span>{item.label}</span>
                </motion.div>
              );
            })}
          </div>
        </motion.div>

        {/* Bottom Campus & Helpline */}
        <div className="relative z-10 pt-4 border-t border-white/15 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-white/75">
          {brand.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              {brand.location}
            </span>
          )}
          {brand.location && brand.helpline && <span className="opacity-40">&bull;</span>}
          {brand.helpline && (
            <a
              href={brand.helplineTel}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors font-medium tabular-nums"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" />
              Helpline: {brand.helpline}
            </a>
          )}
        </div>
      </aside>

      {/* RIGHT PANEL — COUNSELOR LOGIN CARD (7/12 cols) */}
      <main className="lg:col-span-7 flex flex-col justify-between px-5 py-7 sm:px-10 sm:py-10 lg:px-14 lg:py-12">
        {/* Top Bar with Back Link */}
        <div className="flex items-center justify-between gap-3">
          <Link
            href={withAcademyParam('/auth', brand.slug)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-semibold shadow-2xs transition-colors"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to All Portals</span>
          </Link>

          <span
            className="text-[11px] font-semibold px-3 py-1 rounded-full border"
            style={{
              backgroundColor: 'var(--fernly-accent-soft)',
              borderColor: 'var(--fernly-accent-border)',
              color: 'var(--fernly-accent-text)',
            }}
          >
            Authorized Staff Only
          </span>
        </div>

        {/* Center Card */}
        <div className="my-auto py-8 max-w-md w-full mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="rounded-3xl border p-6 sm:p-8 shadow-sm space-y-6"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div className="space-y-1.5">
              <h2 className="text-2xl font-bold tracking-tight">
                Counselor Sign In
              </h2>
              <p
                className="text-xs sm:text-sm leading-relaxed"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                Access the {brand.name} AI CRM &amp; Admissions Dashboard.
              </p>
            </div>

            {checkingSession ? (
              <div
                className="py-10 flex flex-col items-center justify-center gap-2.5 text-xs"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                <Loader2
                  className="w-5 h-5 animate-spin"
                  style={{ color: 'var(--fernly-accent-text)' }}
                />
                <span>Checking active counselor session...</span>
              </div>
            ) : activeCounselor ? (
              <div className="space-y-4">
                <div
                  className="p-4 rounded-2xl border space-y-2"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft)',
                    borderColor: 'var(--fernly-accent-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-bold"
                      style={{ color: 'var(--fernly-accent-text)' }}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Active CRM Session Detected
                    </span>
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        color: 'var(--fernly-accent-text)',
                      }}
                    >
                      {activeIsAdmin ? 'Admin' : activeCounselor.role}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-bold">{activeCounselor.name}</p>
                    <p
                      className="text-xs"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      {activeCounselor.email}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => router.push('/crm/dashboard')}
                  className="w-full py-3 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-opacity hover:opacity-95"
                  style={{
                    backgroundColor: 'var(--fernly-accent)',
                    color: 'var(--fernly-accent-contrast)',
                  }}
                >
                  <span>Continue to CRM Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={signingOut}
                  onClick={handleSignOutExisting}
                  className="w-full py-2.5 px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors hover:opacity-85 disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text-muted)',
                  }}
                >
                  {signingOut ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogOut className="w-3.5 h-3.5" />
                  )}
                  <span>Sign Out &amp; Switch Counselor</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {errorMessage && (
                  <div className="p-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="crm-email"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Counselor or Admin Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    />
                    <input
                      id="crm-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={brand.isDefault ? 'counselor@fuzion.com' : `counselor@${brand.slug}.com`}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm focus:outline-none transition-colors"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="crm-password"
                      className="block text-xs font-semibold"
                    >
                      Password
                    </label>
                    <Link
                      href={withAcademyParam('/auth/forgot-password', brand.slug)}
                      className="text-[11px] font-semibold hover:underline"
                      style={{ color: 'var(--fernly-accent-text, #0F5132)' }}
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    />
                    <input
                      id="crm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your CRM password"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border text-sm focus:outline-none transition-colors"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                        color: 'var(--fernly-text)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="p-1 absolute right-3 top-1/2 -translate-y-1/2 transition-opacity hover:opacity-80"
                      style={{ color: 'var(--fernly-text-muted)' }}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-opacity hover:opacity-95 disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--fernly-accent)',
                    color: 'var(--fernly-accent-contrast)',
                  }}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to CRM Dashboard</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <div
                  className="pt-3 border-t text-[11px] leading-relaxed space-y-1"
                  style={{
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text-muted)',
                  }}
                >
                  <p>
                    {brand.isDefault ? (
                      <>
                        Demo counselor email:{' '}
                        <button
                          type="button"
                          onClick={() => setEmail('counselor@fuzion.com')}
                          className="font-semibold underline hover:opacity-80"
                          style={{ color: 'var(--fernly-accent-text)' }}
                        >
                          counselor@fuzion.com
                        </button>
                        {' '}&bull; Admins can also sign in with their admin credentials.
                      </>
                    ) : (
                      <>
                        Sign in with your assigned {brand.name} counselor or admin credentials.
                      </>
                    )}
                  </p>
                </div>
              </form>
            )}
          </motion.div>
        </div>

        {/* Bottom Note */}
        <p
          className="text-[11px] text-center lg:text-left"
          style={{ color: 'var(--fernly-text-muted)' }}
        >
          {brand.name} Admissions Command
          {brand.helpline && (
            <>
              {' '}&bull; Need access? Contact{' '}
              <a href={brand.helplineTel} className="font-semibold underline tabular-nums">
                {brand.helpline}
              </a>
            </>
          )}
        </p>
      </main>
    </div>
  );
}
