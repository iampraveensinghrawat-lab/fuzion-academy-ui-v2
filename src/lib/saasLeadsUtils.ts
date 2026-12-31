export type SaasLeadStage =
  | 'new'
  | 'contacted'
  | 'demo_scheduled'
  | 'proposal_sent'
  | 'negotiation'
  | 'won'
  | 'lost';

export type SaasLeadTemperature = 'hot' | 'warm' | 'cold';

export type SaasLeadActivityType =
  | 'call'
  | 'whatsapp'
  | 'demo'
  | 'note'
  | 'stage_change'
  | 'system';

export type FollowUpBucket = 'overdue' | 'today' | 'upcoming' | 'none';

export type LeadWhatsAppTemplateKey =
  | 'intro'
  | 'demo_reminder'
  | 'proposal'
  | 'followup_nudge'
  | 'onboarding_upi';

export interface SaasLeadRecord {
  id: string;
  ownerName: string;
  coachingName: string;
  phone: string;
  email: string | null;
  city: string | null;
  niche: string | null;
  estimatedStudents: number | null;
  estimatedTeachers: number | null;
  studentSizeLabel: string | null;
  source: string;
  stage: SaasLeadStage;
  temperature: SaasLeadTemperature;
  targetPlan: string;
  expectedMrrInr: number;
  nextFollowupAt: string | null;
  demoScheduledAt: string | null;
  lostReason: string | null;
  notes: string | null;
  convertedAcademyId: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaasLeadActivityRecord {
  id: string;
  leadId: string;
  type: SaasLeadActivityType;
  summary: string;
  actorEmail: string | null;
  createdAt: string;
}

export interface SaasLeadsSummary {
  totalActive: number;
  overdueCount: number;
  dueTodayCount: number;
  demosScheduledCount: number;
  pipelineMrrInr: number;
  wonThisMonthCount: number;
  conversionRatePct: number;
}

export interface SaasLeadsApiResponse {
  leads: SaasLeadRecord[];
  summary: SaasLeadsSummary;
}

export interface SaasLeadStageMeta {
  value: SaasLeadStage;
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
}

export interface SaasLeadTemperatureMeta {
  value: SaasLeadTemperature;
  label: string;
  badgeClass: string;
  dotClass: string;
}

export const SAAS_LEAD_STAGES: readonly SaasLeadStageMeta[] = [
  {
    value: 'new',
    label: 'New Lead',
    shortLabel: 'New',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-700',
    dotClass: 'bg-slate-500',
  },
  {
    value: 'contacted',
    label: 'Contacted',
    shortLabel: 'Contacted',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
    dotClass: 'bg-sky-500',
  },
  {
    value: 'demo_scheduled',
    label: 'Demo Scheduled',
    shortLabel: 'Demo',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
    dotClass: 'bg-amber-500',
  },
  {
    value: 'proposal_sent',
    label: 'Proposal Sent',
    shortLabel: 'Proposal',
    badgeClass:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/60',
    dotClass: 'bg-teal-500',
  },
  {
    value: 'negotiation',
    label: 'Trial / Negotiation',
    shortLabel: 'Negotiation',
    badgeClass:
      'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800/60',
    dotClass: 'bg-cyan-500',
  },
  {
    value: 'won',
    label: 'Won',
    shortLabel: 'Won',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
    dotClass: 'bg-emerald-500',
  },
  {
    value: 'lost',
    label: 'Lost',
    shortLabel: 'Lost',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
    dotClass: 'bg-rose-500',
  },
] as const;

export const SAAS_LEAD_TEMPERATURES: readonly SaasLeadTemperatureMeta[] = [
  {
    value: 'hot',
    label: 'Hot',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
    dotClass: 'bg-rose-500',
  },
  {
    value: 'warm',
    label: 'Warm',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
    dotClass: 'bg-amber-500',
  },
  {
    value: 'cold',
    label: 'Cold',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
    dotClass: 'bg-sky-500',
  },
] as const;

export const SAAS_LEAD_NICHES: readonly string[] = [
  'Spoken English & IELTS',
  'IELTS / PTE / TOEFL',
  'K-12 Tuition',
  'JEE / NEET / Competitive',
  'Computer & Coding Classes',
  'Foreign Languages',
  'Personality Development',
  'Multi-Subject Institute',
  'Other',
] as const;

export const SAAS_LEAD_SOURCES: readonly string[] = [
  'Website Demo',
  'WhatsApp Inbound',
  'Instagram DM',
  'Cold Call',
  'Referral',
  'Walk-in / Event',
  'Other',
] as const;

export const SAAS_LEAD_LOST_REASONS: readonly string[] = [
  'Price / Budget',
  'Not Ready Right Now',
  'Chose Competitor',
  'No Response',
  'Missing Feature',
  'Already Built Custom',
  'Other',
] as const;

export const SAAS_PLAN_MRR_MAP: Readonly<Record<string, number>> = {
  starter: 1499,
  pro: 2999,
  whitelabel: 5999,
  flagship: 0,
} as const;

const SAAS_PLAN_LABELS: Readonly<Record<string, string>> = {
  starter: 'Starter',
  pro: 'Pro Plan',
  whitelabel: 'White-Label',
  flagship: 'Flagship',
};

const VALID_STAGE_SET = new Set<string>(SAAS_LEAD_STAGES.map((s) => s.value));
const VALID_TEMP_SET = new Set<string>(SAAS_LEAD_TEMPERATURES.map((t) => t.value));
const VALID_ACTIVITY_TYPES = new Set<string>([
  'call',
  'whatsapp',
  'demo',
  'note',
  'stage_change',
  'system',
]);

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isValidLeadStage(value: unknown): value is SaasLeadStage {
  return typeof value === 'string' && VALID_STAGE_SET.has(value);
}

export function isValidLeadTemperature(value: unknown): value is SaasLeadTemperature {
  return typeof value === 'string' && VALID_TEMP_SET.has(value);
}

export function isValidLeadActivityType(value: unknown): value is SaasLeadActivityType {
  return typeof value === 'string' && VALID_ACTIVITY_TYPES.has(value);
}

export function getStageLabel(stage: SaasLeadStage): string {
  return SAAS_LEAD_STAGES.find((s) => s.value === stage)?.label ?? stage;
}

export function getPlanDisplayName(planCode?: string | null): string {
  const key = (planCode || 'pro').trim().toLowerCase();
  return SAAS_PLAN_LABELS[key] || planCode?.trim() || 'Pro Plan';
}

export function estimatePlanFromStudentSize(studentSizeLabel?: string | null): {
  targetPlan: 'starter' | 'pro' | 'whitelabel';
  expectedMrrInr: number;
} {
  const raw = (studentSizeLabel || '').toLowerCase();
  if (
    raw.includes('300+') ||
    raw.includes('300–500') ||
    raw.includes('300-500') ||
    raw.includes('500+') ||
    raw.includes('multi-branch')
  ) {
    return { targetPlan: 'whitelabel', expectedMrrInr: SAAS_PLAN_MRR_MAP.whitelabel };
  }
  if (raw.includes('100–300') || raw.includes('100-300') || raw.includes('200')) {
    return { targetPlan: 'pro', expectedMrrInr: SAAS_PLAN_MRR_MAP.pro };
  }
  return { targetPlan: 'starter', expectedMrrInr: SAAS_PLAN_MRR_MAP.starter };
}

export function formatMrrInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function normalizeLeadPhoneDigits(raw: string): string {
  if (typeof raw !== 'string') return '';
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  // Drop leading 00 international exit prefix if present
  if (digits.startsWith('00') && digits.length > 10) {
    digits = digits.slice(2);
  }
  // Drop single leading trunk 0 for 11-digit Indian numbers (e.g. 09876543210)
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  // Auto-prefix India country code 91 for standard 10-digit numbers
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  return digits;
}

export function isValidLeadPhone(raw: string): boolean {
  const digits = normalizeLeadPhoneDigits(raw);
  if (digits.length < 10 || digits.length > 15) return false;
  // Reject obvious dummy repeated digits like 9999999999 -> 919999999999
  const localPart = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  if (/^(\d)\1+$/.test(localPart)) return false;
  return true;
}

const IST_DAY_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const IST_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const IST_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

export function getIstDateKey(date: Date): string {
  return IST_DAY_FORMATTER.format(date);
}

export function getIstMonthKey(date: Date): string {
  return IST_DAY_FORMATTER.format(date).slice(0, 7);
}

function dayKeyDiff(targetKey: string, baseKey: string): number {
  const [ty, tm, td] = targetKey.split('-').map(Number);
  const [by, bm, bd] = baseKey.split('-').map(Number);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  return Math.round((targetUtc - baseUtc) / (24 * 60 * 60 * 1000));
}

export function getFollowUpBucket(
  nextFollowupAt?: string | null,
  stage?: SaasLeadStage,
  now: Date = new Date()
): FollowUpBucket {
  if (stage === 'won' || stage === 'lost') return 'none';
  if (!nextFollowupAt) return 'none';
  const target = new Date(nextFollowupAt);
  if (Number.isNaN(target.getTime())) return 'none';

  const targetDay = getIstDateKey(target);
  const todayDay = getIstDateKey(now);

  if (targetDay < todayDay) return 'overdue';
  if (targetDay === todayDay) return 'today';
  return 'upcoming';
}

export function formatFollowUpRelative(
  iso?: string | null,
  now: Date = new Date()
): string {
  if (!iso) return 'No follow-up';
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return 'No follow-up';

  const targetDay = getIstDateKey(target);
  const todayDay = getIstDateKey(now);
  const diffDays = dayKeyDiff(targetDay, todayDay);
  const timeStr = IST_TIME_FORMATTER.format(target);

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return overdueDays === 1 ? 'Overdue 1d' : `Overdue ${overdueDays}d`;
  }
  if (diffDays === 0) {
    return `Today, ${timeStr}`;
  }
  if (diffDays === 1) {
    return `Tomorrow, ${timeStr}`;
  }
  if (diffDays <= 7) {
    return `In ${diffDays}d, ${timeStr}`;
  }
  return IST_DATE_TIME_FORMATTER.format(target);
}

export interface LeadWhatsAppTemplateMeta {
  key: LeadWhatsAppTemplateKey;
  label: string;
  shortDesc: string;
}

export const LEAD_WHATSAPP_TEMPLATES: readonly LeadWhatsAppTemplateMeta[] = [
  {
    key: 'intro',
    label: 'Intro & Demo Offer',
    shortDesc: 'Warm first touch introducing Shine Your Skill',
  },
  {
    key: 'demo_reminder',
    label: 'Demo Reminder',
    shortDesc: 'Confirm upcoming live walkthrough slot',
  },
  {
    key: 'proposal',
    label: 'Plan & Pricing',
    shortDesc: 'Share recommended plan and monthly fee summary',
  },
  {
    key: 'followup_nudge',
    label: 'Follow-Up Nudge',
    shortDesc: 'Polite check-in for pending decision',
  },
  {
    key: 'onboarding_upi',
    label: 'Onboarding & UPI',
    shortDesc: 'Welcome message with setup checklist & UPI step',
  },
] as const;

export function buildLeadWhatsAppUrl(
  lead: Pick<
    SaasLeadRecord,
    'ownerName' | 'coachingName' | 'phone' | 'targetPlan' | 'expectedMrrInr' | 'demoScheduledAt' | 'city'
  >,
  templateKey: LeadWhatsAppTemplateKey
): string {
  const digits = normalizeLeadPhoneDigits(lead.phone);
  const ownerName = lead.ownerName?.trim() || 'there';
  const coachingName = lead.coachingName?.trim() || 'your institute';
  const targetPlan = getPlanDisplayName(lead.targetPlan);
  const mrr = formatMrrInr(
    Number.isFinite(lead.expectedMrrInr) && lead.expectedMrrInr > 0
      ? lead.expectedMrrInr
      : SAAS_PLAN_MRR_MAP[(lead.targetPlan || 'pro').toLowerCase()] ?? 2999
  );

  let demoSlot = '';
  if (lead.demoScheduledAt) {
    const parsedDemo = new Date(lead.demoScheduledAt);
    if (!Number.isNaN(parsedDemo.getTime())) {
      demoSlot = ` scheduled for ${IST_DATE_TIME_FORMATTER.format(parsedDemo)} IST`;
    }
  }

  let message = '';
  switch (templateKey) {
    case 'intro':
      message = `Hi ${ownerName}, this is from Shine Your Skill. We help coaching institutes like ${coachingName} run students, teachers, attendance, direct 0% UPI fees, and admissions from one branded portal. Would you like a quick 15-minute live demo this week?`;
      break;
    case 'demo_reminder':
      message = `Hi ${ownerName}, just a quick reminder about our live Shine Your Skill walkthrough for ${coachingName}${demoSlot}. We will cover your branded portal setup, batch workflows, and the ${targetPlan} plan. Please reply if you need to reschedule!`;
      break;
    case 'proposal':
      message = `Hi ${ownerName}, thanks for exploring Shine Your Skill for ${coachingName}. Based on your institute needs, we recommend our ${targetPlan} plan (${mrr}/month) with your own branding and direct 0% fee collection. Happy to walk through any questions or help you get started right away.`;
      break;
    case 'followup_nudge':
      message = `Hi ${ownerName}, checking in regarding the Shine Your Skill portal for ${coachingName}. Did you get a chance to review the ${targetPlan} plan details? Let me know if a quick 5-minute call would help answer anything.`;
      break;
    case 'onboarding_upi':
      message = `Welcome aboard ${ownerName}! We are excited to launch ${coachingName} on Shine Your Skill (${targetPlan} plan, ${mrr}/month). Once your onboarding UPI payment is confirmed, please share the screenshot along with your institute logo and preferred subdomain so we can activate your portal today.`;
      break;
  }

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
