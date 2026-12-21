'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ExternalLink, MapPin, MessageCircle, Phone, Star } from 'lucide-react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export interface RoundedForestFooterProps {
  onOpenEnquiry: () => void;
}

export default function RoundedForestFooter({ onOpenEnquiry }: RoundedForestFooterProps) {
  return (
    <div id="footer-campus" className="bg-[#F4F5F2] pt-8 sm:pt-12 scroll-mt-20">
      <footer className="rounded-t-[36px] sm:rounded-t-[48px] bg-[#0F5132] text-white px-5 sm:px-8 lg:px-12 pt-14 sm:pt-20 pb-10">
        <div className="mx-auto max-w-[1220px] space-y-14">
          {/* Editorial Conversion Banner */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 pb-12 border-b border-white/15">
            <div className="max-w-2xl space-y-3">
              <h2 className="font-editorial text-4xl sm:text-5xl lg:text-[3.6rem] font-normal tracking-[-0.03em] leading-[1.02] text-white">
                <span className="block">Start speaking clearly</span>
                <span className="block italic text-[#A7F3D0]">starting this week.</span>
              </h2>
              <p className="text-sm sm:text-base text-[#D1FAE5] max-w-[52ch]">
                Join live classroom batches at {ACADEMY_CONFIG.location} or interactive online cohorts with full access to 160+ games and study materials.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/level-test"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white hover:bg-[#ECFDF5] text-[#0F5132] text-sm font-bold transition-colors"
              >
                <span>Take Free Level Test</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={onOpenEnquiry}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border border-white/30 hover:bg-white/10 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>Book Free Demo</span>
              </button>
            </div>
          </div>

          {/* Columns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 text-sm">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center shrink-0">
                  <Image
                    src="/logo/Icon.svg"
                    alt={`${ACADEMY_CONFIG.name} emblem`}
                    width={22}
                    height={22}
                    unoptimized
                    className="w-5 h-5"
                  />
                </span>
                <span className="text-base font-bold tracking-tight">{ACADEMY_CONFIG.name}</span>
              </div>
              <p className="text-xs leading-relaxed text-[#D1FAE5] max-w-[30ch]">
                Founded by {ACADEMY_CONFIG.founder}. Spoken English, soft skills, public speaking, and IELTS readiness.
              </p>
              <a
                href={ACADEMY_CONFIG.helplineTel}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-[#0F5132] text-xs font-bold hover:bg-[#ECFDF5] transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call {ACADEMY_CONFIG.helpline}</span>
              </a>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#A7F3D0]">
                Portals
              </h3>
              <ul className="space-y-2.5 text-xs text-[#E7F8EF]">
                <li><Link href="/auth/student/login" className="hover:underline">Student Login</Link></li>
                <li><Link href="/auth/student/signup" className="hover:underline">Student Sign Up</Link></li>
                <li><Link href="/auth/teacher/login" className="hover:underline">Teacher Login</Link></li>
                <li><Link href="/auth/parent/login" className="hover:underline">Parent Portal</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#A7F3D0]">
                Operations
              </h3>
              <ul className="space-y-2.5 text-xs text-[#E7F8EF]">
                <li><Link href="/level-test" className="hover:underline">Free CEFR Level Test</Link></li>
                <li><Link href="/auth/admin/login" className="hover:underline">Admin Dashboard</Link></li>
                <li><Link href="/auth/crm/login" className="hover:underline">Admissions CRM</Link></li>
                <li><Link href="/auth" className="hover:underline">All Sign-In Options</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#A7F3D0]">
                Visit &amp; Reviews
              </h3>
              <ul className="space-y-2.5 text-xs text-[#E7F8EF]">
                <li className="flex items-start gap-2 text-[#D1FAE5]">
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#A7F3D0]" />
                  <span>{ACADEMY_CONFIG.location}</span>
                </li>
                <li>
                  <a
                    href={ACADEMY_CONFIG.helplineWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:underline"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#A7F3D0]" />
                    WhatsApp Admissions
                  </a>
                </li>
                <li>
                  <a
                    href={ACADEMY_CONFIG.googleBusinessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#A7F3D0]" />
                    Google Maps Profile
                  </a>
                </li>
                <li>
                  <a
                    href={ACADEMY_CONFIG.googleReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:underline"
                  >
                    <Star className="w-3.5 h-3.5 text-[#FDE68A]" />
                    Read &amp; Leave a Review
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#A7F3D0]">
            <p>&copy; {new Date().getFullYear()} {ACADEMY_CONFIG.name}. All rights reserved.</p>
            <p className="font-editorial italic text-sm text-white">Speak confidently beyond ordinary.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
