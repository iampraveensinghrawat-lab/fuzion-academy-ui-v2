import { ACADEMY_CONFIG } from '@/lib/academyConfig';
import type { FeePaymentRecord } from '@/lib/store';

export interface TenantWhatsAppBrand {
  academyName?: string | null;
  academyLocation?: string | null;
  academyHelpline?: string | null;
}

export interface AbsentAlertInput extends TenantWhatsAppBrand {
  phone?: string | null;
  studentName: string;
  batch?: string | null;
  date?: string | null;
}

export interface WeeklyProgressReportInput extends TenantWhatsAppBrand {
  phone?: string | null;
  studentName: string;
  batch?: string | null;
  attendancePct?: number | null;
  gamesPlayed?: number | null;
  quizAvgPct?: number | null;
  xp?: number | null;
  level?: number | null;
}

export interface FeeReminderInput extends TenantWhatsAppBrand {
  phone?: string | null;
  studentName: string;
  batch?: string | null;
  feeStatus?: 'Paid' | 'Unpaid' | 'Partial' | string | null;
  pendingAmount?: number | string | null;
  dueDate?: string | null;
}

/**
 * Normalize an Indian phone number into a 12-digit WhatsApp format (`91XXXXXXXXXX`).
 * Returns `null` if the input is missing, empty, or not a valid 10-digit Indian mobile number.
 */
export function normalizeIndianPhone(rawPhone?: string | null): string | null {
  if (!rawPhone || typeof rawPhone !== 'string') return null;

  const digits = rawPhone.replace(/\D/g, '');
  let national = digits;

  if (national.length === 14 && national.startsWith('0091')) {
    national = national.slice(4);
  } else if (national.length === 13 && national.startsWith('091')) {
    national = national.slice(3);
  } else if (national.length === 12 && national.startsWith('91')) {
    national = national.slice(2);
  } else if (national.length === 11 && national.startsWith('0')) {
    national = national.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(national)) {
    return null;
  }

  return `91${national}`;
}

/**
 * Build a zero-cost `wa.me` deep link for an Indian mobile number.
 * Returns `null` if the phone number is missing or invalid.
 */
export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  const normalized = normalizeIndianPhone(phone);
  if (!normalized) return null;
  const trimmedMessage = message.trim();
  if (!trimmedMessage) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(trimmedMessage)}`;
}

/**
 * Compute total unpaid rupee amount from a student's fee history entries.
 * Returns `null` if no unpaid entries have a positive numeric amount.
 */
export function getPendingFeeAmount(feeHistory?: FeePaymentRecord[] | null): number | null {
  if (!Array.isArray(feeHistory) || feeHistory.length === 0) return null;
  const total = feeHistory
    .filter((item) => item.status !== 'Paid')
    .reduce((sum, item) => {
      const numeric = Number(String(item.amount || '').replace(/[^\d.]/g, ''));
      return sum + (Number.isFinite(numeric) && numeric > 0 ? numeric : 0);
    }, 0);
  return total > 0 ? Math.round(total) : null;
}

function formatRupeeAmount(amount?: number | string | null): string | null {
  if (amount === null || amount === undefined || amount === '') return null;
  if (typeof amount === 'number') {
    if (!Number.isFinite(amount) || amount <= 0) return null;
    return `₹${Math.round(amount).toLocaleString('en-IN')}`;
  }
  const cleaned = amount.trim();
  if (!cleaned) return null;
  const numeric = Number(cleaned.replace(/[^\d.]/g, ''));
  if (Number.isFinite(numeric) && numeric > 0) {
    return `₹${Math.round(numeric).toLocaleString('en-IN')}`;
  }
  return cleaned;
}

function formatDateLabel(date?: string | null): string {
  const trimmed = date?.trim();
  if (trimmed) return trimmed;
  return new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function resolveAcademyName(brand?: TenantWhatsAppBrand): string {
  return brand?.academyName?.trim() || ACADEMY_CONFIG.name;
}

function getAcademyFooter(brand?: TenantWhatsAppBrand): string {
  const name = resolveAcademyName(brand);
  const location =
    brand?.academyLocation !== undefined
      ? brand.academyLocation?.trim() || ''
      : ACADEMY_CONFIG.location;
  const helpline =
    brand?.academyHelpline !== undefined
      ? brand.academyHelpline?.trim() || ''
      : ACADEMY_CONFIG.helpline;

  const lines = [`Regards,`, `*${name}*`];
  if (location) lines.push(location);
  if (helpline) lines.push(`Helpline: ${helpline}`);
  return lines.join('\n');
}

export function deriveLevelFromXp(xp?: number | null): number {
  const safeXp = Math.max(0, Math.round(Number(xp) || 0));
  return Math.max(1, Math.floor(safeXp / 500) + 1);
}

/**
 * 1. Absent Alert message & WhatsApp URL.
 */
export function buildAbsentAlertMessage(input: Omit<AbsentAlertInput, 'phone'>): string {
  const name = input.studentName.trim() || 'Student';
  const batch = input.batch?.trim() || 'General Batch';
  const dateText = formatDateLabel(input.date);

  return [
    `Hello Parent,`,
    ``,
    `This is an attendance update from *${resolveAcademyName(input)}*.`,
    `*${name}* (${batch}) was marked *absent* on *${dateText}*.`,
    ``,
    `Kindly let us know if everything is alright or share when ${name} will rejoin class.`,
    ``,
    getAcademyFooter(input),
  ].join('\n');
}

export function createAbsentAlertWhatsAppUrl(input: AbsentAlertInput): string | null {
  return buildWhatsAppUrl(input.phone, buildAbsentAlertMessage(input));
}

/**
 * 2. Weekly Progress Report message & WhatsApp URL.
 */
export function buildWeeklyProgressMessage(input: Omit<WeeklyProgressReportInput, 'phone'>): string {
  const name = input.studentName.trim() || 'Student';
  const batch = input.batch?.trim() || 'General Batch';
  const attendance = Math.min(100, Math.max(0, Math.round(Number(input.attendancePct) || 0)));
  const games = Math.max(0, Math.round(Number(input.gamesPlayed) || 0));
  const quizAvg = Math.min(100, Math.max(0, Math.round(Number(input.quizAvgPct) || 0)));
  const xp = Math.max(0, Math.round(Number(input.xp) || 0));
  const level =
    typeof input.level === 'number' && Number.isFinite(input.level) && input.level > 0
      ? Math.round(input.level)
      : deriveLevelFromXp(xp);

  return [
    `Hello Parent,`,
    ``,
    `Here is the *Weekly Progress Report* for *${name}* (${batch}) at *${resolveAcademyName(input)}*:`,
    ``,
    `• Attendance: *${attendance}%*`,
    `• Practice Games Played: *${games}*`,
    `• Quiz Average: *${quizAvg}%*`,
    `• XP & Level: *${xp.toLocaleString('en-IN')} XP* (Level ${level})`,
    ``,
    `Thank you for supporting consistent English practice at home!`,
    ``,
    getAcademyFooter(input),
  ].join('\n');
}

export function createWeeklyProgressWhatsAppUrl(input: WeeklyProgressReportInput): string | null {
  return buildWhatsAppUrl(input.phone, buildWeeklyProgressMessage(input));
}

/**
 * 3. Fee Reminder message & WhatsApp URL.
 */
export function buildFeeReminderMessage(input: Omit<FeeReminderInput, 'phone'>): string {
  const name = input.studentName.trim() || 'Student';
  const batch = input.batch?.trim() || 'General Batch';
  const status = input.feeStatus?.trim() || 'Pending';
  const amountLabel = formatRupeeAmount(input.pendingAmount);
  const dueDateText = input.dueDate?.trim() || 'at the earliest convenience';

  const feeLine = amountLabel
    ? `• Pending Amount: *${amountLabel}* (${status})`
    : `• Fee Status: *${status}*`;

  return [
    `Hello Parent,`,
    ``,
    `Gentle fee reminder from *${resolveAcademyName(input)}* for *${name}* (${batch}).`,
    ``,
    feeLine,
    `• Due Date: *${dueDateText}*`,
    ``,
    `Please share the payment confirmation once completed. Kindly ignore if already paid.`,
    ``,
    getAcademyFooter(input),
  ].join('\n');
}

export function createFeeReminderWhatsAppUrl(input: FeeReminderInput): string | null {
  return buildWhatsAppUrl(input.phone, buildFeeReminderMessage(input));
}
