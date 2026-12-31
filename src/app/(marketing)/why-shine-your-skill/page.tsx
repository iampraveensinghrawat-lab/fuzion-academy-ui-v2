import type { Metadata } from 'next';
import { WhyShineYourSkillPage } from '@/components/marketing/pages/WhyShineYourSkillPage';

export const metadata: Metadata = {
  title: "Why Shine Your Skill",
  description: "See why modern coaching owners replace paper registers, fee diaries, and WhatsApp chaos with one own-brand ERP & LMS.",
};

export default function Page() {
  return <WhyShineYourSkillPage />;
}
