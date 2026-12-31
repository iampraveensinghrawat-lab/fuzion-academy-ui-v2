'use client';

import { HeroScrollStage } from '@/components/marketing/home/HeroScrollStage';
import { ChaosToClarity } from '@/components/marketing/home/ChaosToClarity';
import { ModulesShowcase } from '@/components/marketing/home/ModulesShowcase';
import { CoachingJourney } from '@/components/marketing/home/CoachingJourney';
import { CustomersStrip } from '@/components/marketing/home/CustomersStrip';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';

export function HomePage() {
  return (
    <>
      <HeroScrollStage />
      <ChaosToClarity />
      <ModulesShowcase />
      <CoachingJourney />
      <CustomersStrip />
      <FinalCtaBanner />
    </>
  );
}
