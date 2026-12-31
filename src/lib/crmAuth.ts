import crypto from 'node:crypto';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { hashPassword } from '@/lib/security/password';
import { getSessionFromRequest, isJtiRevokedInMemory } from '@/lib/security/session';

export const CRM_SESSION_COOKIE = 'fa_crm_session';

const COUNSELORS_STORAGE_PATH = 'system/fuzion-counselors.json';
const CACHE_TTL_MS = 10_000;
const DEFAULT_CRM_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export type EnquiryStatus =
  | 'New Enquiry'
  | 'Contacted'
  | 'Interested'
  | 'Counselling'
  | 'Enrolled';

export const ENQUIRY_STATUSES: EnquiryStatus[] = [
  'New Enquiry',
  'Contacted',
  'Interested',
  'Counselling',
  'Enrolled',
];

export const ALLOWED_CRM_COURSES = [
  'Spoken English',
  'Public Speaking',
  'Job Readiness',
  'IELTS Prep',
  'Soft Skills & Interview Prep',
] as const;

export type AllowedCrmCourse = (typeof ALLOWED_CRM_COURSES)[number];

export interface EnquiryRecord {
  id: string;
  academyId?: string;
  name: string;
  phone: string;
  email?: string;
  course: AllowedCrmCourse;
  background: string;
  source: string;
  status: EnquiryStatus;
  staff: string;
  followUp?: string;
  notes?: string;
  aiScore: number;
  aiLabel: 'Hot' | 'Warm' | 'Cold';
  createdAt: string;
}

export interface CrmSessionPayload {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'counselor';
  academyId?: string;
  jti: string;
  exp: number;
}

export interface CrmActor {
  authenticated: boolean;
  isAdmin: boolean;
  academyId: string;
  counselor: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    role: 'counselor' | 'admin' | 'teacher';
  } | null;
}

export interface CounselorRecord {
  id: string;
  academyId?: string;
  name: string;
  email: string;
  phone?: string;
  passwordHash: string;
  createdAt: string;
}

export type PublicCounselor = Omit<CounselorRecord, 'passwordHash'>;

const globalForCrm = globalThis as unknown as {
  __fuzionCounselors?: CounselorRecord[];
  __fuzionCounselorsAt?: number;
  __fuzionCounselorsLock?: Promise<void>;
  __fuzionDefaultCounselors?: CounselorRecord[];
  __fuzionCrmEphemeralSecret?: string;
};

function getCrmSecret(): string | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  if (!globalForCrm.__fuzionCrmEphemeralSecret) {
    globalForCrm.__fuzionCrmEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForCrm.__fuzionCrmEphemeralSecret;
}

export function signCrmSessionToken(
  payload: Omit<CrmSessionPayload, 'exp' | 'jti'> & { exp?: number },
  ttlMs: number = DEFAULT_CRM_TTL_MS
): string {
  const secret = getCrmSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET is required in production to sign CRM sessions');
  }
  const fullPayload: CrmSessionPayload = {
    id: payload.id,
    name: payload.name,
    email: payload.email.trim().toLowerCase(),
    ...(payload.phone ? { phone: payload.phone } : {}),
    ...(payload.academyId ? { academyId: payload.academyId } : {}),
    role: 'counselor',
    jti: crypto.randomBytes(12).toString('hex'),
    exp:
      typeof payload.exp === 'number' && Number.isFinite(payload.exp)
        ? payload.exp
        : Date.now() + ttlMs,
  };

  const encodedPayload = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

export function verifyCrmSessionToken(token?: string | null): CrmSessionPayload | null {
  if (!token || typeof token !== 'string') {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }

  const [encodedPayload, providedSig] = parts;
  const secret = getCrmSecret();
  if (!secret) {
    return null;
  }

  try {
    const expectedSigBuf = crypto
      .createHmac('sha256', secret)
      .update(encodedPayload)
      .digest();
    const providedSigBuf = Buffer.from(providedSig, 'base64url');

    if (
      providedSigBuf.length !== expectedSigBuf.length ||
      !crypto.timingSafeEqual(providedSigBuf, expectedSigBuf)
    ) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<CrmSessionPayload>;

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.id !== 'string' ||
      !parsed.id ||
      typeof parsed.name !== 'string' ||
      !parsed.name ||
      typeof parsed.email !== 'string' ||
      !parsed.email ||
      parsed.role !== 'counselor' ||
      typeof parsed.jti !== 'string' ||
      parsed.jti.length < 12 ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp <= Date.now() ||
      isJtiRevokedInMemory(parsed.jti)
    ) {
      return null;
    }

    return {
      id: parsed.id,
      name: parsed.name,
      email: parsed.email,
      ...(typeof parsed.phone === 'string' && parsed.phone ? { phone: parsed.phone } : {}),
      ...(typeof parsed.academyId === 'string' && parsed.academyId
        ? { academyId: parsed.academyId }
        : {}),
      role: 'counselor',
      jti: parsed.jti,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function extractCrmSessionCookieFromRequest(req: Request): string | null {
  return extractCookieValue(req, CRM_SESSION_COOKIE);
}

function extractCookieValue(req: Request, cookieName: string): string | null {
  const cookieHeader = req.headers.get('cookie');
  if (!cookieHeader) {
    return null;
  }

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex === -1) continue;

    const name = pair.slice(0, eqIndex).trim();
    if (name !== cookieName) continue;

    const rawValue = pair.slice(eqIndex + 1).trim();
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }

  return null;
}

export function getCrmActorFromRequest(req: Request): CrmActor {
  const rawCrmToken = extractCookieValue(req, CRM_SESSION_COOKIE);
  const crmPayload = verifyCrmSessionToken(rawCrmToken);

  if (crmPayload) {
    return {
      authenticated: true,
      isAdmin: false,
      academyId: crmPayload.academyId || '00000000-0000-4000-8000-000000000001',
      counselor: {
        id: crmPayload.id,
        name: crmPayload.name,
        email: crmPayload.email,
        ...(crmPayload.phone ? { phone: crmPayload.phone } : {}),
        role: 'counselor',
      },
    };
  }

  const appSession = getSessionFromRequest(req);
  if (appSession && appSession.role === 'admin') {
    return {
      authenticated: true,
      isAdmin: true,
      academyId: appSession.academyId || '00000000-0000-4000-8000-000000000001',
      counselor: {
        id: appSession.userId,
        name: 'Academy Admin',
        email: appSession.email,
        role: 'admin',
      },
    };
  }

  return {
    authenticated: false,
    isAdmin: false,
    academyId: '00000000-0000-4000-8000-000000000001',
    counselor: null,
  };
}

export async function verifyActiveCrmActor(req: Request): Promise<CrmActor> {
  const actor = getCrmActorFromRequest(req);
  if (!actor.authenticated || !actor.counselor) {
    return actor;
  }
  if (actor.counselor.role === 'counselor') {
    const counselors = await readCounselors(true).catch(() => null);
    if (!counselors) {
      return {
        authenticated: false,
        isAdmin: false,
        academyId: '00000000-0000-4000-8000-000000000001',
        counselor: null,
      };
    }
    const matched = counselors.find(
      (c) =>
        c.id === actor.counselor!.id &&
        c.email.trim().toLowerCase() === actor.counselor!.email.trim().toLowerCase()
    );
    if (!matched) {
      return {
        authenticated: false,
        isAdmin: false,
        academyId: '00000000-0000-4000-8000-000000000001',
        counselor: null,
      };
    }
    return {
      ...actor,
      academyId: matched.academyId || actor.academyId,
    };
  }
  return actor;
}

function getDefaultCounselors(): CounselorRecord[] {
  if (process.env.NODE_ENV === 'production') {
    return [];
  }
  if (!globalForCrm.__fuzionDefaultCounselors) {
    const defaultHash = hashPassword('Counselor@2026');
    globalForCrm.__fuzionDefaultCounselors = [
      {
        id: 'cns-default-1',
        name: 'Admissions Counselor',
        email: 'counselor@fuzion.com',
        phone: '+91 95827 74387',
        passwordHash: defaultHash,
        createdAt: 'Default',
      },
      {
        id: 'cns-default-2',
        name: 'Rahul Sharma',
        email: 'rahul.crm@fuzion.com',
        phone: '+91 98112 34011',
        passwordHash: defaultHash,
        createdAt: 'Default',
      },
      {
        id: 'cns-default-3',
        name: 'Priya Verma',
        email: 'priya.crm@fuzion.com',
        phone: '+91 98112 34022',
        passwordHash: defaultHash,
        createdAt: 'Default',
      },
    ];
  }
  return globalForCrm.__fuzionDefaultCounselors;
}

export function sanitizeCounselor(counselor: CounselorRecord): PublicCounselor {
  const { passwordHash: _omitted, ...safe } = counselor;
  void _omitted;
  return safe;
}

export async function withCounselorsLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForCrm.__fuzionCounselorsLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForCrm.__fuzionCounselorsLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export async function readCounselors(force = false): Promise<CounselorRecord[]> {
  if (
    !force &&
    Array.isArray(globalForCrm.__fuzionCounselors) &&
    Date.now() - (globalForCrm.__fuzionCounselorsAt ?? 0) < CACHE_TTL_MS
  ) {
    return globalForCrm.__fuzionCounselors;
  }

  const res = await readPrivateJson<{ counselors?: CounselorRecord[] }>(COUNSELORS_STORAGE_PATH);
  if (res.ok && Array.isArray(res.data?.counselors)) {
    globalForCrm.__fuzionCounselors = res.data.counselors;
    globalForCrm.__fuzionCounselorsAt = Date.now();
    return res.data.counselors;
  }

  if (!res.ok && res.notFound) {
    if (process.env.NODE_ENV === 'production') {
      globalForCrm.__fuzionCounselors = [];
      globalForCrm.__fuzionCounselorsAt = Date.now();
      return [];
    }
    const seeded = getDefaultCounselors();
    await writeCounselors(seeded);
    return seeded;
  }

  if (!force && Array.isArray(globalForCrm.__fuzionCounselors) && globalForCrm.__fuzionCounselors.length > 0) {
    return globalForCrm.__fuzionCounselors;
  }
  throw new Error((!res.ok && res.error) || 'Counselor directory is temporarily unavailable');
}

export async function writeCounselors(list: CounselorRecord[]): Promise<boolean> {
  const res = await writePrivateJson(COUNSELORS_STORAGE_PATH, { counselors: list });
  if (res.ok) {
    globalForCrm.__fuzionCounselors = list;
    globalForCrm.__fuzionCounselorsAt = Date.now();
    return true;
  }
  return false;
}

export function calculateEnquiryAiScore({
  background,
  source,
  status,
}: {
  background: string;
  source: string;
  status: EnquiryStatus;
}): { aiScore: number; aiLabel: 'Hot' | 'Warm' | 'Cold' } {
  let score = 45;

  switch (status) {
    case 'Enrolled':
      score = 95;
      break;
    case 'Counselling':
      score = 82;
      break;
    case 'Interested':
      score = 72;
      break;
    case 'Contacted':
      score = 55;
      break;
    case 'New Enquiry':
    default:
      score = 45;
      break;
  }

  const src = (source || '').trim().toLowerCase();
  if (src.includes('walk') || src.includes('referral')) {
    score += 20;
  } else if (src.includes('whatsapp')) {
    score += 16;
  } else if (src.includes('call') || src.includes('phone')) {
    score += 14;
  } else if (src.includes('website') || src.includes('web') || src.includes('landing')) {
    score += 12;
  } else if (
    src.includes('instagram') ||
    src.includes('facebook') ||
    src.includes('meta') ||
    src.includes('google')
  ) {
    score += 8;
  }

  const bg = (background || '').trim().toLowerCase();
  if (
    bg.includes('ielts') ||
    bg.includes('abroad') ||
    bg.includes('visa') ||
    bg.includes('interview') ||
    bg.includes('job') ||
    bg.includes('placement') ||
    bg.includes('urgent') ||
    bg.includes('working') ||
    bg.includes('professional') ||
    bg.includes('corporate')
  ) {
    score += 15;
  } else if (
    bg.includes('graduate') ||
    bg.includes('college') ||
    bg.includes('student') ||
    bg.includes('b.tech') ||
    bg.includes('mba') ||
    bg.includes('bba')
  ) {
    score += 10;
  } else if (bg.includes('homemaker') || bg.includes('beginner') || bg.includes('school')) {
    score += 6;
  } else if (bg.length >= 10) {
    score += 5;
  }

  const aiScore = Math.max(15, Math.min(99, score));
  const aiLabel: 'Hot' | 'Warm' | 'Cold' =
    aiScore >= 75 ? 'Hot' : aiScore >= 50 ? 'Warm' : 'Cold';

  return { aiScore, aiLabel };
}
