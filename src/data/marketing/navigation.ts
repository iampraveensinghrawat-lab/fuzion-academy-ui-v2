export interface NavDropdownItem {
  to: string;
  label: string;
  description: string;
  icon:
    | 'apps'
    | 'palette'
    | 'monitoring'
    | 'support_agent'
    | 'sports_esports'
    | 'qr_code_2'
    | 'play_circle'
    | 'family_restroom'
    | 'verified_user';
  colorClass: string;
}

export const PRODUCT_DROPDOWN_LEFT: NavDropdownItem[] = [
  {
    to: '/products',
    label: 'All 7 Modules',
    description: 'Complete coaching suite',
    icon: 'apps',
    colorClass: 'text-sys-primary',
  },
  {
    to: '/white-label',
    label: 'White-Label LMS',
    description: 'Own-brand site & theme',
    icon: 'palette',
    colorClass: 'text-sys-module-student',
  },
  {
    to: '/admin-profit-tracker',
    label: 'Admin & Profit Tracker',
    description: 'Fees, expenses & net P&L',
    icon: 'monitoring',
    colorClass: 'text-sys-module-admin',
  },
  {
    to: '/ai-crm-whatsapp-leads',
    label: 'AI CRM & WhatsApp',
    description: 'Admission pipeline & leads',
    icon: 'support_agent',
    colorClass: 'text-sys-module-classes',
  },
  {
    to: '/games',
    label: '200+ Games Library',
    description: 'XP, streaks & certificates',
    icon: 'sports_esports',
    colorClass: 'text-sys-module-teacher',
  },
];

export const PRODUCT_DROPDOWN_RIGHT: NavDropdownItem[] = [
  {
    to: '/#modules',
    label: '0% Commission UPI Fee Collection',
    description: 'Per-center QR, UTR verification & sequential PDF receipts',
    icon: 'qr_code_2',
    colorClass: 'text-sys-on-surface',
  },
  {
    to: '/#modules',
    label: 'Recorded Video Lectures Library',
    description: 'Unlisted YouTube & Drive replays with student watermarks',
    icon: 'play_circle',
    colorClass: 'text-sys-on-surface',
  },
  {
    to: '/#spotlights',
    label: 'Dedicated Parent & Teacher Portals',
    description: 'Live attendance alerts, 5-day fee reminders & homework',
    icon: 'family_restroom',
    colorClass: 'text-sys-on-surface',
  },
  {
    to: '/security',
    label: 'Multi-Tenant RLS Security',
    description: 'Isolated per-academy data & dynamic WA-STU / WA-TCH IDs',
    icon: 'verified_user',
    colorClass: 'text-sys-on-surface',
  },
];

export const PRIMARY_NAV_LINKS = [
  { to: '/why-shine-your-skill', label: 'Why Shine Your Skill' },
  { to: '/institutes', label: 'Institutes' },
  { to: '/customers', label: 'Customers' },
  { to: '/about', label: 'About Us' },
];

export const FOOTER_COLUMNS = [
  {
    heading: 'Products',
    links: [
      { to: '/products', label: 'All 7 Modules' },
      { to: '/games', label: 'Student LMS & Games' },
      { to: '/admin-profit-tracker', label: 'Admin & Profit Tracker' },
      { to: '/white-label', label: 'White-Label LMS' },
    ],
  },
  {
    heading: 'Company',
    links: [
      { to: '/why-shine-your-skill', label: 'Why Shine Your Skill' },
      { to: '/institutes', label: 'Institutes' },
      { to: '/customers', label: 'Customers' },
      { to: '/about', label: 'About Us' },
      { to: '/demo', label: 'Request a demo' },
    ],
  },
  {
    heading: 'Legal & Support',
    links: [
      { to: '/privacy-policy', label: 'Privacy Policy' },
      { to: '/terms', label: 'Terms & Conditions' },
      { to: '/security', label: 'Security' },
      { to: '/contact', label: 'Contact Us' },
      { to: '/level-test', label: 'Free Level Test' },
      { to: '/auth', label: 'Portal Login' },
    ],
  },
];

export const SOCIAL_LINKS = [
  { name: 'YouTube', href: 'https://www.youtube.com/@shineyourskill' },
  { name: 'Instagram', href: 'https://www.instagram.com/shineyourskill' },
  { name: 'LinkedIn', href: 'https://www.linkedin.com/company/shineyourskill' },
  { name: 'X', href: 'https://x.com/shineyourskill' },
  { name: 'Facebook', href: 'https://www.facebook.com/shineyourskill' },
];
