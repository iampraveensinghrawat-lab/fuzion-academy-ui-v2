'use client';

import {
  BarChart3,
  Bot,
  Gamepad2,
  LayoutGrid,
  Palette,
  PlayCircle,
  QrCode,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { NavDropdownItem } from '@/data/marketing/navigation';

interface NavIconProps {
  name: NavDropdownItem['icon'];
  className?: string;
}

export function NavIcon({ name, className = 'w-5 h-5' }: NavIconProps) {
  switch (name) {
    case 'apps':
      return <LayoutGrid className={className} aria-hidden="true" />;
    case 'palette':
      return <Palette className={className} aria-hidden="true" />;
    case 'monitoring':
      return <BarChart3 className={className} aria-hidden="true" />;
    case 'support_agent':
      return <Bot className={className} aria-hidden="true" />;
    case 'sports_esports':
      return <Gamepad2 className={className} aria-hidden="true" />;
    case 'qr_code_2':
      return <QrCode className={className} aria-hidden="true" />;
    case 'play_circle':
      return <PlayCircle className={className} aria-hidden="true" />;
    case 'family_restroom':
      return <Users className={className} aria-hidden="true" />;
    case 'verified_user':
      return <ShieldCheck className={className} aria-hidden="true" />;
  }
}
