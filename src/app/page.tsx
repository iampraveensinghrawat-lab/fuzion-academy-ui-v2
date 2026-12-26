'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  Check,
  FileText,
  Gamepad2,
  Globe,
  GraduationCap,
  Layers,
  MapPin,
  MessageCircle,
  Palette,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Video,
} from 'lucide-react';
import { PLATFORM_CONFIG } from '@/lib/platformConfig';
import { useAuthStore } from '@/lib/authStore';

const FEATURES = [
  {
    icon: Palette,
    title: 'White-Label Branded Portals',
    desc: 'Every coaching center gets its own logo, exact hex colors, custom subdomain, and /c/slug portal for students, teachers, parents, and admins.',
  },
  {
    icon: Gamepad2,
    title: '200+ Interactive Learning Games',
    desc: 'Built-in HTML5 ESL & skill games with a real XP engine, streaks, levels, and live leaderboards that keep learners practicing daily.',
  },
  {
    icon: Users,
    title: 'Attendance & Batch ERP',
    desc: 'Organize batches, mark daily attendance, assign homework, track real IST active study time, and manage faculty roles from one workspace.',
  },
  {
    icon: QrCode,
    title: 'PDF Fee Receipts & UPI QR',
    desc: 'Generate downloadable PDF fee receipts with your own PhonePe/UPI QR code and payee details — zero third-party payment commissions.',
  },
  {
    icon: MessageCircle,
    title: '1-Tap WhatsApp Alerts',
    desc: 'Send instant absent alerts, weekly progress summaries, and fee reminders using each coaching center’s own branding and helpline number.',
  },
  {
    icon: TrendingUp,
    title: 'AI CRM & Lead Pipeline',
    desc: 'Capture admissions enquiries, score leads automatically, run WhatsApp follow-ups, and convert walk-ins and online demos faster.',
  },
  {
    icon: Video,
    title: 'Live Online Classes',
    desc: 'Schedule and manage Zoom & Google Meet classes across teachers with a clean student calendar and quick-join experience.',
  },
  {
    icon: ShieldCheck,
    title: 'Parent Portal & Data Isolation',
    desc: 'Read-only parent access to attendance, marks, and receipts, backed by strict multi-tenant center isolation and role-based security.',
  },
];

const PLANS = [
  {
    name: 'Starter',
    price: '₹1,499',
    period: '/month',
    tagline: 'For growing coaching centers launching digitally.',
    featured: false,
    items: [
      'Up to 200 students & 10 teachers',
      'Branded /c/your-academy portal',
      'Attendance, batches & fee receipts',
      '1-tap WhatsApp parent alerts',
      'Parent & Student portals',
    ],
  },
  {
    name: 'Pro',
    price: '₹2,999',
    period: '/month',
    tagline: 'Most popular for multi-batch institutes.',
    featured: true,
    items: [
      'Up to 500 students & 25 teachers',
      'Custom subdomain (name.shineyourskill.com)',
      '200+ interactive games & XP engine',
      'AI CRM & lead pipeline',
      'Live online classes (Zoom / Meet)',
      'PDF fee receipts with own UPI QR',
    ],
  },
  {
    name: 'White-Label',
    price: '₹5,999',
    period: '/month',
    tagline: 'Full brand ownership for flagship academies.',
    featured: false,
    items: [
      'Up to 1,000+ students & 40+ teachers',
      'Delegated Branding Studio (logo & hex colors)',
      'All ERP, LMS, CRM & AI features unlocked',
      'Custom domain mapping support',
      'Priority onboarding & support',
    ],
  },
];

const WHATSAPP_DEMO_URL =
  'https://wa.me/919582774387?text=' +
  encodeURIComponent(
    'Hi! I would like to launch my coaching center on Shine Your Skill (Online Learning ERP & LMS). Please share a free demo.'
  );

export default function ShineYourSkillHomePage() {
  const router = useRouter();
  const { currentUser } = useAuthStore();
  const [slugInput, setSlugInput] = useState('');

  const dashboardHref = useMemo(() => {
    if (!currentUser) return null;
    if (currentUser.role === 'admin') return '/admin/dashboard';
    if (currentUser.role === 'teacher') return '/teacher/dashboard';
    if (currentUser.role === 'parent') return '/parent/dashboard';
    return '/student/dashboard';
  }, [currentUser]);

  const handleFindAcademy = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = slugInput
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!cleaned) {
      router.push('/auth');
      return;
    }
    router.push(`/c/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#111524] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#E5E4DE] bg-[#F8F7F4]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0" aria-label={PLATFORM_CONFIG.name}>
            <img
              src={PLATFORM_CONFIG.logos.horizontalColor}
              alt={PLATFORM_CONFIG.name}
              className="h-8 sm:h-9 w-auto"
            />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#3C4459]">
            <a href="#features" className="hover:text-[#18224D] transition-colors">
              Features
            </a>
            <a href="#flagship" className="hover:text-[#18224D] transition-colors">
              Flagship Academy
            </a>
            <a href="#pricing" className="hover:text-[#18224D] transition-colors">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {dashboardHref ? (
              <Link
                href={dashboardHref}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#18224D] hover:bg-[#111524] text-white text-xs sm:text-sm font-bold transition-colors"
              >
                <span>Go to My Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#F59E0B]" />
              </Link>
            ) : (
              <>
                <Link
                  href="/c/fuzion-academy"
                  className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D4D3CC] bg-white hover:border-[#18224D]/40 text-[#111524] text-xs font-bold transition-colors"
                >
                  <span>Fuzion Academy</span>
                </Link>
                <a
                  href={WHATSAPP_DEMO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#18224D] hover:bg-[#111524] text-white text-xs font-bold transition-colors"
                >
                  <span>Launch Your Center</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#F59E0B]" />
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-20 sm:pb-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="lg:col-span-7 space-y-6"
              >
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18224D]/8 border border-[#18224D]/15 text-[#18224D] text-xs font-bold">
                  <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>{PLATFORM_CONFIG.tagline}</span>
                </span>

                <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.08] text-[#111524]">
                  Run Your Entire Coaching Center{' '}
                  <span className="text-[#18224D]">Under Your Own Brand.</span>
                </h1>

                <p className="text-base sm:text-lg text-[#4B5368] max-w-2xl leading-relaxed">
                  Shine Your Skill combines a complete coaching ERP with a modern LMS — white-label student, teacher, and parent portals, 200+ interactive games, UPI fee receipts, 1-tap WhatsApp alerts, and AI CRM.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={WHATSAPP_DEMO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#18224D] hover:bg-[#111524] text-white text-sm font-bold shadow-sm transition-colors"
                  >
                    <span>Start Free Trial</span>
                    <ArrowRight className="w-4 h-4 text-[#F59E0B]" />
                  </a>
                  <Link
                    href="/c/fuzion-academy"
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border border-[#D4D3CC] bg-white hover:border-[#18224D]/40 text-[#111524] text-sm font-bold transition-colors"
                  >
                    <span>Visit Fuzion Academy</span>
                    <ArrowRight className="w-4 h-4 text-[#D97706]" />
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-semibold text-[#525A6D]">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#D97706]" />
                    Custom subdomain &amp; logo
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#D97706]" />
                    Zero commission UPI fee collection
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#D97706]" />
                    Strict per-center data isolation
                  </span>
                </div>
              </motion.div>

              {/* Product Showcase Card */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1], delay: 0.08 }}
                className="lg:col-span-5"
              >
                <div
                  className="rounded-3xl p-6 sm:p-7 text-white shadow-xl border border-white/10 space-y-5 relative overflow-hidden"
                  style={{
                    background:
                      'linear-gradient(155deg, #18224D 0%, #111524 100%)',
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={PLATFORM_CONFIG.logos.symbolColorDark}
                        alt=""
                        className="w-8 h-8 shrink-0"
                      />
                      <div>
                        <p className="text-sm font-bold leading-tight">Multi-Tenant Control</p>
                        <p className="text-[11px] text-white/65">One platform • Every academy</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
                      LIVE ERP + LMS
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { icon: Globe, label: 'White-Label Portals', value: 'Subdomain + /c/slug' },
                      { icon: Gamepad2, label: 'Interactive Games', value: '200+ HTML5 Games' },
                      { icon: QrCode, label: 'Fee Receipts', value: 'PDF + UPI QR' },
                      { icon: MessageCircle, label: 'Parent Updates', value: '1-Tap WhatsApp' },
                    ].map((tile) => {
                      const Icon = tile.icon;
                      return (
                        <div
                          key={tile.label}
                          className="rounded-2xl bg-white/8 border border-white/10 p-3.5 space-y-1.5"
                        >
                          <Icon className="w-4 h-4 text-[#F59E0B]" />
                          <p className="text-[11px] text-white/70 font-medium">{tile.label}</p>
                          <p className="text-xs font-bold text-white">{tile.value}</p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-2xl bg-white/6 border border-white/10 p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] text-white/65 font-medium">Example Center URLs</p>
                      <p className="text-xs font-mono font-bold text-[#F59E0B] truncate">
                        fuzion.shineyourskill.com
                      </p>
                    </div>
                    <Layers className="w-4 h-4 text-white/60 shrink-0" />
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="py-16 sm:py-20 border-t border-[#E5E4DE] bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#D97706]">
                All-in-One Platform
              </p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111524]">
                Everything a modern coaching center needs
              </h2>
              <p className="text-sm sm:text-base text-[#525A6D]">
                Replace scattered spreadsheets, WhatsApp groups, and paper receipts with one white-label ERP &amp; LMS.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="rounded-3xl border border-[#E5E4DE] bg-[#F8F7F4] p-5 sm:p-6 space-y-3 hover:border-[#18224D]/30 transition-colors"
                  >
                    <span className="w-10 h-10 rounded-2xl bg-[#18224D] text-[#F59E0B] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </span>
                    <h3 className="text-base font-bold text-[#111524]">{feature.title}</h3>
                    <p className="text-xs sm:text-sm text-[#525A6D] leading-relaxed">
                      {feature.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Flagship Academy Spotlight + Portal Finder */}
        <section id="flagship" className="py-16 sm:py-20 bg-[#F8F7F4] border-t border-[#E5E4DE]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Fuzion Academy Flagship Card */}
            <div className="lg:col-span-7 rounded-3xl bg-[#18224D] text-white p-7 sm:p-9 flex flex-col justify-between gap-6 border border-[#18224D] shadow-sm">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[#F59E0B] text-[11px] font-bold">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Flagship Academy Inside Shine Your Skill</span>
                </div>
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-white p-1.5 shrink-0 flex items-center justify-center">
                    <img
                      src="/logo/Icon.png"
                      alt="Fuzion Academy"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      Fuzion Academy
                    </h2>
                    <p className="text-xs sm:text-sm text-white/75 flex items-center gap-1.5 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                      <span>{PLATFORM_CONFIG.flagshipAcademy.location}</span>
                    </p>
                  </div>
                </div>
                <p className="text-sm text-white/80 leading-relaxed max-w-xl">
                  Built and battle-tested every day at Fuzion Academy for Spoken English, Soft Skills, IELTS, 200+ interactive games, 120+ study PDFs, and real-time student progress tracking.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/c/fuzion-academy"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#F59E0B] hover:bg-[#D97706] text-[#111524] text-xs sm:text-sm font-extrabold transition-colors"
                >
                  <span>Open Fuzion Academy Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/auth"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  <span>Direct Login</span>
                </Link>
              </div>
            </div>

            {/* Quick Academy Portal Finder */}
            <div className="lg:col-span-5 rounded-3xl bg-white border border-[#E5E4DE] p-7 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-2.5">
                <span className="w-10 h-10 rounded-2xl bg-[#F8F7F4] border border-[#E5E4DE] text-[#18224D] flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </span>
                <h3 className="text-xl font-extrabold text-[#111524]">
                  Find Your Coaching Center
                </h3>
                <p className="text-xs sm:text-sm text-[#525A6D] leading-relaxed">
                  Student, parent, teacher, or academy owner? Enter your center slug to open your branded login portal directly.
                </p>
              </div>

              <form onSubmit={handleFindAcademy} className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="e.g. fuzion-academy or wisdom-academy"
                    className="w-full rounded-xl border border-[#D4D3CC] bg-[#F8F7F4] pl-10 pr-3.5 py-3 text-xs sm:text-sm text-[#111524] focus:outline-none focus:ring-2 focus:ring-[#18224D]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#18224D] hover:bg-[#111524] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <span>Open Center Portal</span>
                  <ArrowRight className="w-4 h-4 text-[#F59E0B]" />
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-[#6B7280] font-medium">Quick links:</span>
                <Link
                  href="/c/fuzion-academy"
                  className="px-2.5 py-1 rounded-full bg-[#F8F7F4] border border-[#E5E4DE] font-semibold text-[#18224D] hover:border-[#18224D]/40"
                >
                  fuzion-academy
                </Link>
                <Link
                  href="/c/wisdom-academy"
                  className="px-2.5 py-1 rounded-full bg-[#F8F7F4] border border-[#E5E4DE] font-semibold text-[#18224D] hover:border-[#18224D]/40"
                >
                  wisdom-academy
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="py-16 sm:py-20 bg-white border-t border-[#E5E4DE]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#D97706]">
                Simple Pricing
              </p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111524]">
                Built for Indian coaching centers
              </h2>
              <p className="text-sm sm:text-base text-[#525A6D]">
                Start small and scale seamlessly as your student enrollments grow. Pay directly via UPI — no hidden per-student transaction cuts.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`rounded-3xl p-7 flex flex-col justify-between gap-6 border ${
                    plan.featured
                      ? 'bg-[#18224D] text-white border-[#18224D] shadow-lg'
                      : 'bg-[#F8F7F4] text-[#111524] border-[#E5E4DE]'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-extrabold">{plan.name}</h3>
                      {plan.featured && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B] text-[#111524]">
                          POPULAR
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                        {plan.price}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          plan.featured ? 'text-white/70' : 'text-[#525A6D]'
                        }`}
                      >
                        {plan.period}
                      </span>
                    </div>
                    <p
                      className={`text-xs sm:text-sm ${
                        plan.featured ? 'text-white/80' : 'text-[#525A6D]'
                      }`}
                    >
                      {plan.tagline}
                    </p>
                    <ul className="space-y-2.5 pt-2">
                      {plan.items.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs sm:text-sm">
                          <Check
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              plan.featured ? 'text-[#F59E0B]' : 'text-[#D97706]'
                            }`}
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href={WHATSAPP_DEMO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-full inline-flex items-center justify-center gap-2 py-3 rounded-full text-xs sm:text-sm font-bold transition-colors ${
                      plan.featured
                        ? 'bg-[#F59E0B] hover:bg-[#D97706] text-[#111524]'
                        : 'bg-[#18224D] hover:bg-[#111524] text-white'
                    }`}
                  >
                    <span>Book Free Demo</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#111524] text-white border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col md:flex-row md:items-center md:justify-between gap-8">
          <div className="space-y-3">
            <img
              src={PLATFORM_CONFIG.logos.horizontalWhiteReversed}
              alt={PLATFORM_CONFIG.name}
              className="h-8 w-auto"
            />
            <p className="text-xs text-white/65 max-w-sm">
              {PLATFORM_CONFIG.tagline}. Empowering coaching centers with white-label learning portals, ERP automation, and interactive engagement tools.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-white/75">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#pricing" className="hover:text-white transition-colors">
              Pricing
            </a>
            <Link href="/c/fuzion-academy" className="hover:text-white transition-colors">
              Fuzion Academy
            </Link>
            <Link href="/auth" className="hover:text-white transition-colors">
              Portal Login
            </Link>
            <a
              href={WHATSAPP_DEMO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#F59E0B] hover:underline"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Request Demo</span>
            </a>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-white/55">
            <span>© 2026 {PLATFORM_CONFIG.name}. All rights reserved.</span>
            <span>{PLATFORM_CONFIG.domain}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
