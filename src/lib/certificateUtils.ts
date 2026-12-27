import { getAcademyCodePrefix } from '@/lib/academyUserIds';

export type CourseDurationMonths = 3 | 6 | 12;

export function normalizeCourseDurationMonths(raw: unknown): CourseDurationMonths {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
  if (n === 6) return 6;
  if (n === 12) return 12;
  return 3;
}

export function parseEnrollmentDate(
  enrolledAt?: string | null,
  createdDate?: string | null
): Date {
  for (const candidate of [enrolledAt, createdDate]) {
    if (typeof candidate !== 'string' || !candidate.trim()) continue;
    const parsed = new Date(candidate.trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

export function addMonthsToDate(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const originalDay = result.getDate();
  result.setMonth(result.getMonth() + months);
  // Clamp end-of-month overflow (e.g., Jan 31 + 1 month -> Feb 28/29)
  if (result.getDate() < originalDay) {
    result.setDate(0);
  }
  return result;
}

export interface CertificateEligibilityInput {
  enrolledAt?: string | null;
  createdDate?: string | null;
  courseDurationMonths?: number | null;
  certificateReleased?: boolean | null;
  certificateReleasedAt?: string | null;
  certificateReleasedBy?: string | null;
}

export interface CertificateEligibilityResult {
  durationMonths: CourseDurationMonths;
  enrollmentDate: Date;
  unlockDate: Date;
  unlockDateFormatted: string;
  isEligibleByDuration: boolean;
  isManuallyReleased: boolean;
  isDownloadUnlocked: boolean;
  issuedDateLabel: string;
}

export function computeCertificateEligibility(
  input: CertificateEligibilityInput,
  now: Date = new Date()
): CertificateEligibilityResult {
  const durationMonths = normalizeCourseDurationMonths(input.courseDurationMonths);
  const enrollmentDate = parseEnrollmentDate(input.enrolledAt, input.createdDate);
  const unlockDate = addMonthsToDate(enrollmentDate, durationMonths);

  const unlockDateFormatted = unlockDate.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const isEligibleByDuration = now.getTime() >= unlockDate.getTime();
  const isManuallyReleased = Boolean(input.certificateReleased);
  const isDownloadUnlocked = isManuallyReleased || isEligibleByDuration;

  let issuedDate = unlockDate;
  if (isManuallyReleased && input.certificateReleasedAt) {
    const parsedRelease = new Date(input.certificateReleasedAt);
    if (!Number.isNaN(parsedRelease.getTime())) {
      issuedDate = parsedRelease;
    }
  } else if (isManuallyReleased) {
    issuedDate = now;
  }

  const issuedDateLabel = issuedDate.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

  return {
    durationMonths,
    enrollmentDate,
    unlockDate,
    unlockDateFormatted,
    isEligibleByDuration,
    isManuallyReleased,
    isDownloadUnlocked,
    issuedDateLabel,
  };
}

export function buildCertificateId(options: {
  academyName?: string | null;
  studentCode?: string | null;
  studentId?: string | null;
  enrolledAt?: string | null;
  createdDate?: string | null;
}): string {
  const prefix = getAcademyCodePrefix(options.academyName);
  const enrolledDate = parseEnrollmentDate(options.enrolledAt, options.createdDate);
  const year = enrolledDate.getFullYear() || new Date().getFullYear();

  const codeDigitsMatch =
    typeof options.studentCode === 'string' ? /(\d{2,8})$/.exec(options.studentCode.trim()) : null;
  if (codeDigitsMatch) {
    return `${prefix}-CERT-${year}-${codeDigitsMatch[1]}`;
  }

  const seed = (options.studentId || options.studentCode || '101').trim();
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 900;
  }
  const suffix = String(100 + Math.abs(hash));
  return `${prefix}-CERT-${year}-${suffix}`;
}

export function buildAcademyPublicUrl(slug?: string | null): string {
  const clean =
    typeof slug === 'string'
      ? slug
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '')
      : '';
  if (!clean) return 'shineyourskill.com';
  return `${clean}.shineyourskill.com`;
}
