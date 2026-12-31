export interface BubbleStage {
  startPct: number;
  endPct: number;
  icon: 'schedule' | 'receipt_long' | 'record_voice_over' | 'account_balance_wallet' | 'search' | 'verified';
  label: string;
  text: string;
  dotIndex: number;
  showSearch: boolean;
  showBadges: boolean;
  leftPct: number;
  topPct: number;
  pointerSide?: 'left' | 'right';
  positive: boolean;
}

export const HERO_BUBBLE_STAGES: BubbleStage[] = [
  {
    startPct: 0,
    endPct: 0.16,
    icon: 'schedule',
    label: 'Subah ke 11 baje',
    text: '“Aaj phir 3 demo leads miss ho gaye, aur register abhi tak pending hai.”',
    dotIndex: -1,
    showSearch: false,
    showBadges: false,
    leftPct: 70.8,
    topPct: 15.2,
    pointerSide: 'left',
    positive: false,
  },
  {
    startPct: 0.16,
    endPct: 0.416,
    icon: 'receipt_long',
    label: 'Roz ki tension',
    text: '“Har mahine parents ko baar-baar fees ka reminder send karo…”',
    dotIndex: 0,
    showSearch: false,
    showBadges: false,
    leftPct: 74.2,
    topPct: 9,
    pointerSide: 'left',
    positive: false,
  },
  {
    startPct: 0.416,
    endPct: 0.52,
    icon: 'record_voice_over',
    label: 'Roz ki tension',
    text: '“Class ke baad students English speaking practice bhool jaate hain...”',
    dotIndex: 1,
    showSearch: false,
    showBadges: false,
    leftPct: 66.6,
    topPct: 62.2,
    positive: false,
  },
  {
    startPct: 0.52,
    endPct: 0.595,
    icon: 'account_balance_wallet',
    label: 'Roz ki tension',
    text: '“Kal ki demo leads kahan gayi? Profit ka bhi kuch pata nahi chal raha.”',
    dotIndex: 2,
    showSearch: false,
    showBadges: false,
    leftPct: 66.6,
    topPct: 62.2,
    positive: false,
  },
  {
    startPct: 0.595,
    endPct: 0.77,
    icon: 'search',
    label: 'Ab solution chahiye',
    text: '',
    dotIndex: -1,
    showSearch: true,
    showBadges: false,
    leftPct: 66.6,
    topPct: 62.2,
    positive: false,
  },
  {
    startPct: 0.77,
    endPct: 0.915,
    icon: 'verified',
    label: 'Yehi chahiye',
    text: '“Haan, yehi chahiye — apni academy ke naam aur logo ke saath.”',
    dotIndex: -1,
    showSearch: false,
    showBadges: false,
    leftPct: 72.2,
    topPct: 12.8,
    positive: true,
  },
  {
    startPct: 0.915,
    endPct: 1.01,
    icon: 'verified',
    label: 'Ek platform, full control',
    text: '“Paperwork khatam. Ab sab kuch ek hi dashboard pe live hai.”',
    dotIndex: -1,
    showSearch: false,
    showBadges: true,
    leftPct: 77.4,
    topPct: 61.7,
    positive: true,
  },
];

export interface PortalLink {
  to: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  bgClass: string;
  iconColorClass: string;
  icon: 'games' | 'teacher' | 'parent' | 'admin' | 'classes' | 'crm' | 'fees';
}

export const PORTAL_LINKS: PortalLink[] = [
  {
    to: '/games',
    title: 'Student LMS & 200+ Games',
    shortTitle: 'Student LMS',
    subtitle: 'Practice, XP, PDFs & streaks',
    bgClass: 'bg-sys-module-student',
    iconColorClass: 'text-sys-on-primary',
    icon: 'games',
  },
  {
    to: '/products#module-bands',
    title: 'Teacher Console',
    shortTitle: 'Teacher',
    subtitle: 'Batches, attendance & homework',
    bgClass: 'bg-sys-module-teacher',
    iconColorClass: 'text-sys-on-primary',
    icon: 'teacher',
  },
  {
    to: '/products#module-bands',
    title: 'Parent Portal',
    shortTitle: 'Parent',
    subtitle: 'Progress, 5-day fee alerts & receipts',
    bgClass: 'bg-sys-module-parent',
    iconColorClass: 'text-sys-on-primary',
    icon: 'parent',
  },
  {
    to: '/admin-profit-tracker',
    title: 'Admin & Profit Tracker',
    shortTitle: 'Admin & Profit',
    subtitle: 'Control room, expenses & net profit',
    bgClass: 'bg-sys-module-admin',
    iconColorClass: 'text-sys-on-primary',
    icon: 'admin',
  },
  {
    to: '/products#module-bands',
    title: 'Live & Recorded Classes',
    shortTitle: 'Live Classes',
    subtitle: 'Meet/Zoom + YouTube & Drive replay',
    bgClass: 'bg-sys-module-classes',
    iconColorClass: 'text-sys-on-primary',
    icon: 'classes',
  },
  {
    to: '/ai-crm-whatsapp-leads',
    title: 'AI CRM & WhatsApp Leads',
    shortTitle: 'AI CRM',
    subtitle: 'Enquiries, follow-ups & admissions',
    bgClass: 'bg-sys-module-crm',
    iconColorClass: 'text-sys-on-primary',
    icon: 'crm',
  },
  {
    to: '/products#module-bands',
    title: 'Online Fees & PDF Receipts',
    shortTitle: 'UPI Fees',
    subtitle: '0% commission UPI QR & auto-receipts',
    bgClass: 'bg-sys-module-fees',
    iconColorClass: 'text-sys-on-warning',
    icon: 'fees',
  },
];

export interface ModuleShowcaseItem {
  id: number;
  eyebrow: string;
  pill: string;
  tabTitle: string;
  tabSubtitle: string;
  title: string;
  description: string;
  footerMeta: string;
  ctaLabel: string;
  ctaTo: string;
  tabBgClass: string;
  tabIconColorClass: string;
  icon: 'palette' | 'games' | 'fees' | 'admin' | 'video' | 'crm';
  features: { title: string; desc: string; icon: string }[];
}

export const MODULE_SHOWCASE: ModuleShowcaseItem[] = [
  {
    id: 0,
    eyebrow: '01 · BRAND STUDIO & WHITE-LABEL',
    pill: '24-Hour Launch',
    tabTitle: 'Own-Brand Website & White-Label LMS',
    tabSubtitle: 'Custom subdomain, logo & 5-role portals',
    title: 'Own-Brand Website & White-Label LMS',
    description:
      'Launch on your custom subdomain with your institute logo, exact brand colors, and 5 dedicated portals. Students never see third-party branding.',
    footerMeta: 'yourinstitute.shineyourskill.com',
    ctaLabel: 'Explore White-Label →',
    ctaTo: '/white-label',
    tabBgClass: 'bg-sys-module-student',
    tabIconColorClass: 'text-sys-on-primary',
    icon: 'palette',
    features: [
      { title: 'Custom Domain', desc: 'Your own URL & brand studio', icon: 'globe' },
      { title: '100% White-Label', desc: 'Zero third-party logos', icon: 'verified' },
      { title: '5-Role Portals', desc: 'Student, Teacher, Parent, Admin, CRM', icon: 'hub' },
    ],
  },
  {
    id: 1,
    eyebrow: '02 · STUDENT LMS & GAMIFICATION',
    pill: '200+ Games · 120+ PDFs',
    tabTitle: 'Student Learning, 200+ Games & Certificates',
    tabSubtitle: 'XP streaks, batch ranks & auto-certificates',
    title: 'Student Learning, 200+ Games & Certificates',
    description:
      'Keep students practicing daily with interactive skill games, XP streaks, isolated batch leaderboards, and auto-issued milestone certificates.',
    footerMeta: 'Built-in CEFR, Phonics, Grammar & Spoken drills',
    ctaLabel: 'Browse Games Library →',
    ctaTo: '/games',
    tabBgClass: 'bg-sys-module-teacher',
    tabIconColorClass: 'text-sys-on-primary',
    icon: 'games',
    features: [
      { title: '200+ Skill Games', desc: 'Interactive daily practice', icon: 'games' },
      { title: 'XP & Batch Ranks', desc: 'Isolated per-batch leaderboards', icon: 'trophy' },
      { title: 'PDF Certificates', desc: '3, 6 & 12-month milestones', icon: 'award' },
    ],
  },
  {
    id: 2,
    eyebrow: '03 · FEES, UPI & RECEIPTS',
    pill: '0% Platform Fee',
    tabTitle: 'Online Fee Collection & PDF Receipts',
    tabSubtitle: '0% commission UPI QR & UTR approval',
    title: 'Online Fee Collection & PDF Receipts',
    description:
      "Collect fees directly into your institute's bank account via UPI/QR with 0% commission, 1-tap UTR approval, and automatic GST/PDF receipts.",
    footerMeta: 'Sequential PDF receipts sent straight to parents',
    ctaLabel: 'See Fee Workflow →',
    ctaTo: '/products#module-bands',
    tabBgClass: 'bg-sys-module-fees',
    tabIconColorClass: 'text-sys-on-warning',
    icon: 'fees',
    features: [
      { title: 'Direct UPI QR', desc: '0% gateway commission', icon: 'qr' },
      { title: 'UTR Queue', desc: '1-tap payment verification', icon: 'check' },
      { title: '5-Day Alerts', desc: 'Early WhatsApp fee reminders', icon: 'bell' },
    ],
  },
  {
    id: 3,
    eyebrow: '04 · ADMIN CONTROL ROOM',
    pill: 'Live Net Profit',
    tabTitle: 'Admin Expense & Profit Tracker',
    tabSubtitle: 'Fees vs. expenses, net profit & P&L CSV',
    title: 'Admin Expense & Profit Tracker',
    description:
      'Sync collected fees against rent, salaries, and marketing bills to see real-time net profit, margin %, and export monthly P&L CSVs in one click.',
    footerMeta: 'Built for multi-branch coaching owners',
    ctaLabel: 'Open Profit Tracker →',
    ctaTo: '/admin-profit-tracker',
    tabBgClass: 'bg-sys-module-admin',
    tabIconColorClass: 'text-sys-on-primary',
    icon: 'admin',
    features: [
      { title: 'Live Margin %', desc: 'Instant income vs. expense view', icon: 'chart' },
      { title: 'Recurring Bills', desc: 'Rent, salary & utility tracking', icon: 'wallet' },
      { title: 'P&L Export', desc: '1-click monthly CSV reports', icon: 'download' },
    ],
  },
  {
    id: 4,
    eyebrow: '05 · LIVE & RECORDED CLASSES',
    pill: 'Zero Storage Cost',
    tabTitle: 'Recorded Video Lectures Library',
    tabSubtitle: 'YouTube Unlisted, Drive & student watermarks',
    title: 'Recorded Video Lectures Library',
    description:
      'Embed YouTube Unlisted & Google Drive replays with missed-class catch-up strips and dynamic student ID watermarks to stop piracy.',
    footerMeta: 'Pair with Google Meet & Zoom live class links',
    ctaLabel: 'See Video Features →',
    ctaTo: '/products#module-bands',
    tabBgClass: 'bg-sys-module-classes',
    tabIconColorClass: 'text-sys-on-primary',
    icon: 'video',
    features: [
      { title: 'YouTube & Drive', desc: 'Unlisted embeds inside LMS', icon: 'video' },
      { title: 'Catch-Up Strips', desc: 'Auto-flag missed class replays', icon: 'history' },
      { title: 'ID Watermark', desc: 'Dynamic student ID overlay', icon: 'shield' },
    ],
  },
  {
    id: 5,
    eyebrow: '06 · AI CRM & WHATSAPP ADMISSIONS',
    pill: '1-Tap Follow-Up',
    tabTitle: 'AI CRM, Admissions & 1-Tap WhatsApp',
    tabSubtitle: 'CEFR lead tests & 1-click WA-STU IDs',
    title: 'AI CRM, Admissions & 1-Tap WhatsApp',
    description:
      'Capture walk-in and online leads via free CEFR level tests, track counsellor follow-ups, and convert enquiries to WA-STU IDs in one click.',
    footerMeta: 'Zero lost leads between counsellors & front desk',
    ctaLabel: 'Explore AI CRM & WhatsApp →',
    ctaTo: '/ai-crm-whatsapp-leads',
    tabBgClass: 'bg-sys-module-crm',
    tabIconColorClass: 'text-sys-on-primary',
    icon: 'crm',
    features: [
      { title: 'Free CEFR Test', desc: 'Built-in lead capture magnet', icon: 'quiz' },
      { title: '1-Tap WhatsApp', desc: 'Instant templated follow-ups', icon: 'chat' },
      { title: '1-Click Convert', desc: 'Auto-issue WA-STU ID', icon: 'user-plus' },
    ],
  },
];

export interface JourneyStep {
  num: string;
  badge: string;
  title: string;
  description: string;
  image: string;
  alt: string;
  imageLeft: boolean;
}

export const JOURNEY_STEPS: JourneyStep[] = [
  {
    num: '01',
    badge: 'STEP 01 • THE PROBLEM',
    title: 'Running Everything Single-Handedly',
    description:
      'Without unified software, owners spend late nights chasing paper attendance, ₹ fee notes, and unlogged student enquiries across disconnected spreadsheets.',
    image: '/marketing/images/step_01_problem_clean.jpg',
    alt: 'The Problem: Running Everything Single-Handedly — coaching owner at desk with stacked attendance, fee notes, and enquiry binders',
    imageLeft: true,
  },
  {
    num: '02',
    badge: 'STEP 02 • PARTNER WITH US',
    title: 'Meet Our Team & Launch Your ERP & LMS',
    description:
      "Meet with the Shine Your Skill team, share your institute's exact requirements, finalize your deal, and launch your own branded ERP & LMS.",
    image: '/marketing/images/step_02_onboarding_launch.jpg',
    alt: 'Isometric meeting room showing institute owner partnering with Shine Your Skill team to launch their branded ERP & LMS',
    imageLeft: false,
  },
  {
    num: '03',
    badge: 'STEP 03 • COUNSELLOR PORTAL',
    title: 'Capture & Convert Every Lead',
    description:
      'Log walk-in, phone, and website enquiries, trigger instant WhatsApp follow-ups, and convert students into active batches in one click.',
    image: '/marketing/images/step_02_counsellor_clean.jpg',
    alt: 'Isometric Counsellor Portal room showing enquiry tracking, WhatsApp follow-ups, and enrolment conversion',
    imageLeft: true,
  },
  {
    num: '04',
    badge: 'STEP 04 • STUDENT PORTAL',
    title: 'Launch English, Maths & Science LMS',
    description:
      'Students immediately access video lectures, 120+ study PDFs, 200+ interactive games, XP rewards, and live class leaderboards.',
    image: '/marketing/images/step_04_student_portal.jpg',
    alt: 'Isometric Student Portal classroom showing video lectures, 120+ study PDFs, and 200+ interactive games',
    imageLeft: false,
  },
  {
    num: '05',
    badge: 'STEP 05 • TEACHER PORTAL',
    title: '1-Click Attendance & Class Control',
    description:
      'Faculty mark batch attendance in seconds, assign homework, and share progress while parents get instant WhatsApp/SMS updates.',
    image: '/marketing/images/step_05_teacher_portal.jpg',
    alt: 'Isometric Teacher Portal classroom showing 1-click attendance, homework, and parent WhatsApp updates',
    imageLeft: true,
  },
  {
    num: '06',
    badge: 'STEP 06 • PARENT PORTAL',
    title: 'Track Progress, Pay Fees & Download Certificates',
    description:
      'Parents view live child progress and teacher remarks, pay ₹ fees online via UPI/QR, and download 3, 6, and 12-month milestone certificates.',
    image: '/marketing/images/step_06_parent_portal.jpg',
    alt: 'Isometric Parent Portal living room showing child progress, teacher remarks, UPI fee payment, and certificate downloads',
    imageLeft: false,
  },
  {
    num: '07',
    badge: 'STEP 07 • ADMIN PORTAL',
    title: 'Automated ₹ Fees & Branch Control',
    description:
      'Track automated ₹ fee receipts, teacher payroll, branch expenses, exam rank cards, and live net profit from one centralized dashboard.',
    image: '/marketing/images/step_06_admin_portal.jpg',
    alt: 'Isometric Admin Portal office showing automated fee receipts, teacher payroll, and live net profit',
    imageLeft: true,
  },
];
