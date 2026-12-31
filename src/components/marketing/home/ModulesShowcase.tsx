'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Award,
  BarChart3,
  BellRing,
  Bot,
  CheckSquare,
  ChevronRight,
  Download,
  Gamepad2,
  Globe,
  HelpCircle,
  History,
  MessageSquare,
  Network,
  Palette,
  PlayCircle,
  QrCode,
  Shield,
  Trophy,
  UserPlus,
  Verified,
  Video,
  Wallet,
} from 'lucide-react';
import { MODULE_SHOWCASE, type ModuleShowcaseItem } from '@/data/marketing/home';
import { Reveal } from '@/components/marketing/ui/Reveal';

function ModuleTabIcon({ icon }: { icon: ModuleShowcaseItem['icon'] }) {
  switch (icon) {
    case 'palette':
      return <Palette className="w-5 h-5" aria-hidden="true" />;
    case 'games':
      return <Gamepad2 className="w-5 h-5" aria-hidden="true" />;
    case 'fees':
      return <QrCode className="w-5 h-5" aria-hidden="true" />;
    case 'admin':
      return <BarChart3 className="w-5 h-5" aria-hidden="true" />;
    case 'video':
      return <PlayCircle className="w-5 h-5" aria-hidden="true" />;
    case 'crm':
      return <Bot className="w-5 h-5" aria-hidden="true" />;
  }
}

function FeatureIcon({ name }: { name: string }) {
  const cls = 'w-5 h-5 text-sys-primary';
  switch (name) {
    case 'globe':
      return <Globe className={cls} aria-hidden="true" />;
    case 'verified':
      return <Verified className={cls} aria-hidden="true" />;
    case 'hub':
      return <Network className={cls} aria-hidden="true" />;
    case 'games':
      return <Gamepad2 className={cls} aria-hidden="true" />;
    case 'trophy':
      return <Trophy className={cls} aria-hidden="true" />;
    case 'award':
      return <Award className={cls} aria-hidden="true" />;
    case 'qr':
      return <QrCode className={cls} aria-hidden="true" />;
    case 'check':
      return <CheckSquare className={cls} aria-hidden="true" />;
    case 'bell':
      return <BellRing className={cls} aria-hidden="true" />;
    case 'chart':
      return <BarChart3 className={cls} aria-hidden="true" />;
    case 'wallet':
      return <Wallet className={cls} aria-hidden="true" />;
    case 'download':
      return <Download className={cls} aria-hidden="true" />;
    case 'video':
      return <Video className={cls} aria-hidden="true" />;
    case 'history':
      return <History className={cls} aria-hidden="true" />;
    case 'shield':
      return <Shield className={cls} aria-hidden="true" />;
    case 'quiz':
      return <HelpCircle className={cls} aria-hidden="true" />;
    case 'chat':
      return <MessageSquare className={cls} aria-hidden="true" />;
    case 'user-plus':
      return <UserPlus className={cls} aria-hidden="true" />;
    default:
      return <Verified className={cls} aria-hidden="true" />;
  }
}

export function ModulesShowcase() {
  const [activeIdx, setActiveIdx] = useState(0);
  const active = MODULE_SHOWCASE[activeIdx];

  return (
    <section id="modules" className="bg-sys-surface py-section-md">
      <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
        <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-sys-primary">
              THE 7-MODULE ECOSYSTEM
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface text-balance">
              Everything a coaching owner needs. Under your own brand.
            </h2>
          </div>
          <Link
            href="/products"
            className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-sys-primary hover:text-sys-primary-hover transition-colors shrink-0 min-h-[44px] py-2"
          >
            Explore all 7 modules →
          </Link>
        </Reveal>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          <div
            className="lg:col-span-5 flex flex-col gap-gutter-xs"
            role="tablist"
            aria-label="Platform modules"
          >
            {MODULE_SHOWCASE.map((mod, idx) => {
              const isActive = idx === activeIdx;
              return (
                <button
                  key={mod.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveIdx(idx)}
                  className={`w-full text-left rounded-xl border p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change min-h-[68px] ${
                    isActive
                      ? 'border-sys-primary bg-sys-surface-card shadow-sm'
                      : 'border-sys-outline-variant bg-sys-surface-alt/50 hover:bg-sys-surface-card'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-lg ${mod.tabBgClass} ${mod.tabIconColorClass} flex items-center justify-center shrink-0`}
                  >
                    <ModuleTabIcon icon={mod.icon} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-title text-title-md text-sys-on-surface truncate">
                      {mod.tabTitle}
                    </p>
                    <p className="font-body text-body-sm text-sys-on-surface-variant truncate">
                      {mod.tabSubtitle}
                    </p>
                  </div>
                  <ChevronRight
                    className={`w-5 h-5 shrink-0 transition-[color,transform] duration-state-change ease-state-change ${
                      isActive ? 'text-sys-primary translate-x-0.5' : 'text-sys-on-surface-variant'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 flex">
            <article
              key={active.id}
              role="tabpanel"
              className="animate-panel-in w-full bg-sys-primary text-sys-on-primary border border-sys-primary-hover rounded-xl p-gutter-xl flex flex-col justify-between gap-gutter-lg"
            >
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm text-sys-on-primary">
                    {active.eyebrow}
                  </span>
                  <span className="font-label text-label-sm px-gutter-sm py-1 rounded-full bg-sys-primary-container text-sys-on-primary-container">
                    {active.pill}
                  </span>
                </div>
                <h3 className="font-headline text-headline-md text-sys-on-primary">
                  {active.title}
                </h3>
                <p className="font-body text-body-lg text-sys-on-primary">
                  {active.description}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm pt-gutter-xs">
                  {active.features.map((feat) => (
                    <div
                      key={feat.title}
                      className="bg-sys-surface-card border border-sys-outline-variant rounded-lg p-gutter-md flex flex-col gap-1"
                    >
                      <FeatureIcon name={feat.icon} />
                      <p className="font-title text-title-md text-sys-on-surface">
                        {feat.title}
                      </p>
                      <p className="font-body text-body-sm text-sys-on-surface-variant">
                        {feat.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="pt-gutter-md border-t border-sys-on-primary/20 flex flex-wrap items-center justify-between gap-gutter-md">
                <span className="font-body text-body-sm text-sys-on-primary">
                  {active.footerMeta}
                </span>
                <Link
                  href={active.ctaTo}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 min-h-[44px] rounded bg-sys-surface-card text-sys-primary hover:bg-sys-surface-alt active:scale-[0.98] transition-[color,background-color,border-color,transform] duration-state-change ease-state-change font-label text-label-lg"
                >
                  {active.ctaLabel}
                </Link>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
