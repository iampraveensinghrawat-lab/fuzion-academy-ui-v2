'use client';

import { useState } from 'react';
import { Award, Globe, Smartphone } from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';

const THEME_SWATCHES = [
  { id: 'crimson', label: 'Crimson Rose', bgClass: 'bg-sys-primary', hex: '#D6284F' },
  { id: 'admin', label: 'Royal Cobalt', bgClass: 'bg-sys-module-admin', hex: '#2563EB' },
  { id: 'teacher', label: 'Emerald Teal', bgClass: 'bg-sys-module-teacher', hex: '#0D9488' },
  { id: 'parent', label: 'Berry Wine', bgClass: 'bg-sys-module-parent', hex: '#9F1239' },
];

export function WhiteLabelPage() {
  const [name, setName] = useState('Fuzion Academy');
  const [sub, setSub] = useState('fuzion');
  const [theme, setTheme] = useState(THEME_SWATCHES[0]);

  const cleanSub = (sub || 'yourinstitute').toLowerCase().replace(/[^a-z0-9-]/g, '');

  return (
    <>
      <section className="bg-sys-surface-alt border-b border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          <div className="lg:col-span-5 flex flex-col gap-gutter-md items-start">
            <Badge variant="surface">WHITE-LABEL &amp; BRAND STUDIO</Badge>
            <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface text-balance">
              Your logo. Your domain. Your institute.
            </h1>
            <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty">
              Students and parents never see our name. Customize your institute&apos;s theme color, subdomain, and welcome banner in seconds.
            </p>

            {/* Interactive Controls */}
            <div className="w-full bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="wl-name" className="font-label text-label-md text-sys-on-surface">
                  Institute Name
                </label>
                <input
                  id="wl-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Institute Name"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md focus:border-sys-primary focus:ring-1 focus:ring-sys-primary"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="wl-sub" className="font-label text-label-md text-sys-on-surface">
                  Subdomain
                </label>
                <div className="flex items-center rounded-lg bg-sys-surface border border-sys-outline-variant overflow-hidden">
                  <input
                    id="wl-sub"
                    type="text"
                    value={sub}
                    onChange={(e) => setSub(e.target.value)}
                    placeholder="yourinstitute"
                    className="flex-1 min-h-[44px] px-3.5 py-2 bg-transparent text-sys-on-surface font-body text-body-md focus:outline-none"
                  />
                  <span className="px-3 text-body-sm text-sys-on-surface-variant bg-sys-surface-alt border-l border-sys-outline-variant min-h-[44px] flex items-center">
                    .shineyourskill.com
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-label text-label-md text-sys-on-surface">
                  Accent Theme Color
                </span>
                <div className="flex flex-wrap gap-2">
                  {THEME_SWATCHES.map((sw) => {
                    const active = theme.id === sw.id;
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTheme(sw)}
                        className={`inline-flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-lg border font-label text-label-sm transition-colors ${
                          active
                            ? 'border-sys-on-surface bg-sys-surface-alt text-sys-on-surface'
                            : 'border-sys-outline-variant bg-sys-surface-card text-sys-on-surface-variant hover:border-sys-outline'
                        }`}
                      >
                        <span className={`w-4 h-4 rounded-full ${sw.bgClass}`} />
                        {sw.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div className="lg:col-span-7">
            <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl overflow-hidden shadow-ambient">
              <div className="bg-sys-surface-alt border-b border-sys-outline-variant px-gutter-md py-2.5 flex items-center gap-gutter-sm">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-sys-error/60" />
                  <span className="w-2.5 h-2.5 rounded-full bg-sys-warning/60" />
                  <span className="w-2.5 h-2.5 rounded-full bg-sys-success/60" />
                </div>
                <div
                  id="wl-preview-url"
                  className="flex-1 text-center font-body text-body-sm text-sys-on-surface-variant bg-sys-surface-card border border-sys-outline-variant rounded-md px-3 py-1 truncate"
                >
                  https://{cleanSub}.shineyourskill.com
                </div>
              </div>

              <div
                id="wl-preview-bar"
                className={`${theme.bgClass} text-sys-on-primary px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-sm transition-colors duration-300`}
              >
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-sys-surface-card/15 border border-sys-on-primary/25 p-1.5 shrink-0">
                    <img
                      src="/brand/shine-your-skill/svg/symbol/sys-symbol-white-reversed.svg"
                      alt="White-label institute logo"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <p
                      id="wl-preview-name"
                      className="font-headline text-title-md text-sys-on-primary truncate"
                    >
                      {name || 'Your Institute Name'}
                    </p>
                    <p className="font-body text-body-sm text-sys-on-primary/85 truncate">
                      Student &amp; Parent Learning Portal
                    </p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-sys-surface-card/20 font-label text-label-sm shrink-0">
                  SSL Active
                </span>
              </div>

              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <img
                  src="/marketing/images/room_student_portal.jpg"
                  alt="White-labeled student portal preview"
                  decoding="async"
                  className="w-full rounded-xl object-cover aspect-[16/9] border border-sys-outline-variant"
                />
                <div className="grid grid-cols-3 gap-gutter-sm">
                  <div className="bg-sys-surface-alt border border-sys-outline-variant rounded-lg p-gutter-sm text-center">
                    <p className="font-headline text-title-md text-sys-on-surface tabular-nums">200+</p>
                    <p className="font-body text-body-sm text-sys-on-surface-variant">Games</p>
                  </div>
                  <div className="bg-sys-surface-alt border border-sys-outline-variant rounded-lg p-gutter-sm text-center">
                    <p className="font-headline text-title-md text-sys-on-surface tabular-nums">0%</p>
                    <p className="font-body text-body-sm text-sys-on-surface-variant">UPI Fee</p>
                  </div>
                  <div className="bg-sys-surface-alt border border-sys-outline-variant rounded-lg p-gutter-sm text-center">
                    <p className="font-headline text-title-md text-sys-on-surface tabular-nums">5</p>
                    <p className="font-body text-body-sm text-sys-on-surface-variant">Portals</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-sys-surface py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
          {[
            {
              icon: Globe,
              title: 'Custom Domain & SSL',
              desc: 'Host on portal.yourinstitute.com or yourinstitute.shineyourskill.com with automatic HTTPS.',
            },
            {
              icon: Award,
              title: 'Branded PDF Receipts & Certificates',
              desc: "Every fee receipt and 3/6/12-month completion certificate carries your institute's seal and signature.",
            },
            {
              icon: Smartphone,
              title: 'Installable Mobile Web App',
              desc: 'Students and parents pin your institute icon directly to their Android or iPhone home screen.',
            },
          ].map((feat) => (
            <div
              key={feat.title}
              className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg flex flex-col gap-gutter-sm shadow-sm"
            >
              <div className="w-11 h-11 rounded-lg bg-sys-primary-container text-sys-on-primary-container flex items-center justify-center">
                <feat.icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="font-headline text-headline-sm text-sys-on-surface">
                {feat.title}
              </h2>
              <p className="font-body text-body-md text-sys-on-surface-variant">
                {feat.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <FinalCtaBanner />
    </>
  );
}
