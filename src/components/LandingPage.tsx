'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { MotionConfig } from 'framer-motion';
import MorphingPillNavbar from '@/components/landing/MorphingPillNavbar';
import OrbitCardsHero from '@/components/landing/OrbitCardsHero';
import FeatureGalleryShowcase from '@/components/landing/FeatureGalleryShowcase';
import RoundedForestFooter from '@/components/landing/RoundedForestFooter';

const PublicEnquiryWidget = dynamic(() => import('@/components/PublicEnquiryWidget'), {
  ssr: false,
});
const PwaInstallPrompt = dynamic(() => import('@/components/PwaInstallPrompt'), {
  ssr: false,
});

export default function LandingPage() {
  const [enquiryOpen, setEnquiryOpen] = useState(false);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full overflow-x-clip bg-[#FBFAF7] text-[#141414]">
        <MorphingPillNavbar onOpenEnquiry={() => setEnquiryOpen(true)} />

        <main>
          <OrbitCardsHero onOpenEnquiry={() => setEnquiryOpen(true)} />
          <FeatureGalleryShowcase onOpenEnquiry={() => setEnquiryOpen(true)} />
        </main>

        <RoundedForestFooter onOpenEnquiry={() => setEnquiryOpen(true)} />

        <PublicEnquiryWidget open={enquiryOpen} onOpenChange={setEnquiryOpen} />
        <PwaInstallPrompt />
      </div>
    </MotionConfig>
  );
}
