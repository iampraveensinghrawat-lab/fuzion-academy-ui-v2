import crypto from 'node:crypto';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export type AcademyAccent = 'forest' | 'ocean' | 'teal' | 'ember';
export type AcademyCategory = 'english' | 'general';
export type AcademyCurrency = 'INR' | 'USD' | 'GBP' | 'EUR' | 'AED';
export type AcademyPlan = 'flagship' | 'starter' | 'pro' | 'whitelabel';
export type AcademyStatus = 'active' | 'paused' | 'trial';

export interface AcademyRecord {
  id: string;
  slug: string;
  customDomain: string | null;
  name: string;
  academyCategory?: AcademyCategory;
  tagline: string;
  founderName: string;
  ownerEmail: string;
  logoUrl: string | null;
  accentColor: AcademyAccent;
  primaryHex: string;
  secondaryHex?: string;
  textHex?: string;
  canEditBranding?: boolean;
  location: string;
  helpline: string;
  whatsappNumber: string;
  upiId: string | null;
  upiPayee: string | null;
  upiQrUrl: string | null;
  googleBusinessUrl: string | null;
  googleReviewUrl: string | null;
  currency: AcademyCurrency;
  timezone: string;
  plan: AcademyPlan;
  planId?: string | null;
  status: AcademyStatus;
  studentLimit: number;
  teacherLimit?: number;
  subscriptionEndsAt?: string | null;
  gracePeriodDays?: number;
  deletedAt?: string | null;
  gamesLibraryEnabled: boolean;
  whatsappAlertsEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PublicAcademyProfile = Omit<AcademyRecord, 'ownerEmail'>;

export interface CreateAcademyInput {
  slug: string;
  name: string;
  academyCategory?: AcademyCategory;
  tagline?: string;
  founderName?: string;
  ownerEmail: string;
  customDomain?: string | null;
  logoUrl?: string | null;
  accentColor?: AcademyAccent;
  primaryHex?: string;
  secondaryHex?: string;
  textHex?: string;
  canEditBranding?: boolean;
  location?: string;
  helpline?: string;
  whatsappNumber?: string;
  upiId?: string | null;
  upiPayee?: string | null;
  upiQrUrl?: string | null;
  googleBusinessUrl?: string | null;
  googleReviewUrl?: string | null;
  currency?: AcademyCurrency;
  timezone?: string;
  plan?: AcademyPlan;
  planId?: string | null;
  status?: AcademyStatus;
  studentLimit?: number;
  teacherLimit?: number;
  subscriptionEndsAt?: string | null;
  gracePeriodDays?: number;
  gamesLibraryEnabled?: boolean;
  whatsappAlertsEnabled?: boolean;
}

export interface UpdateAcademyInput {
  id: string;
  name?: string;
  academyCategory?: AcademyCategory;
  tagline?: string;
  founderName?: string;
  ownerEmail?: string;
  customDomain?: string | null;
  logoUrl?: string | null;
  accentColor?: AcademyAccent;
  primaryHex?: string;
  secondaryHex?: string;
  textHex?: string;
  canEditBranding?: boolean;
  location?: string;
  helpline?: string;
  whatsappNumber?: string;
  upiId?: string | null;
  upiPayee?: string | null;
  upiQrUrl?: string | null;
  googleBusinessUrl?: string | null;
  googleReviewUrl?: string | null;
  currency?: AcademyCurrency;
  timezone?: string;
  plan?: AcademyPlan;
  planId?: string | null;
  status?: AcademyStatus;
  studentLimit?: number;
  teacherLimit?: number;
  subscriptionEndsAt?: string | null;
  gracePeriodDays?: number;
  gamesLibraryEnabled?: boolean;
  whatsappAlertsEnabled?: boolean;
}

export const ACCENT_HEX_MAP: Record<AcademyAccent, string> = {
  forest: '#0F5132',
  ocean: '#1D4ED8',
  teal: '#0F766E',
  ember: '#9A3412',
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHex(raw: unknown): raw is string {
  return typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim());
}

export function normalizeHex(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function validateOptionalHttpsUrl(
  raw: unknown,
  fieldLabel: string
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: `${fieldLabel} must be a valid https:// URL.` };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: `${fieldLabel} must start with https://` };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: `${fieldLabel} must be a valid https:// URL.` };
  }
}

const RESERVED_SLUGS = new Set([
  'admin',
  'api',
  'auth',
  'c',
  'crm',
  'dashboard',
  'level-test',
  'login',
  'parent',
  'pricing',
  'student',
  'super-admin',
  'teacher',
  'www',
]);

const PRIVATE_STORAGE_PATH = 'system/fuzion-academies.json';
const VALID_ACCENTS = new Set<AcademyAccent>(['forest', 'ocean', 'teal', 'ember']);
const VALID_CURRENCIES = new Set<AcademyCurrency>(['INR', 'USD', 'GBP', 'EUR', 'AED']);
const VALID_PLANS = new Set<AcademyPlan>(['flagship', 'starter', 'pro', 'whitelabel']);
const VALID_STATUSES = new Set<AcademyStatus>(['active', 'paused', 'trial']);

function getSeedFuzionAcademy(): AcademyRecord {
  const now = new Date().toISOString();
  return {
    id: '00000000-0000-4000-8000-000000000001',
    slug: 'fuzion-academy',
    customDomain: null,
    name: ACADEMY_CONFIG.name,
    tagline: ACADEMY_CONFIG.tagline,
    founderName: ACADEMY_CONFIG.founder,
    ownerEmail: 'admin@fuzionacademy.local',
    logoUrl: '/logo/Icon.svg',
    accentColor: 'forest',
    primaryHex: ACCENT_HEX_MAP.forest,
    location: ACADEMY_CONFIG.location,
    helpline: ACADEMY_CONFIG.helpline,
    whatsappNumber:
      ACADEMY_CONFIG.helplineDigits.length === 10
        ? `91${ACADEMY_CONFIG.helplineDigits}`
        : ACADEMY_CONFIG.helplineDigits,
    upiId: (process.env.NEXT_PUBLIC_ACADEMY_UPI_ID || 'praveenthedaddy@ybl').trim(),
    upiPayee: ACADEMY_CONFIG.founder,
    upiQrUrl: '/upi-qr.jpg',
    googleBusinessUrl: ACADEMY_CONFIG.googleBusinessUrl,
    googleReviewUrl: ACADEMY_CONFIG.googleReviewUrl,
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    plan: 'flagship',
    status: 'active',
    studentLimit: 1000,
    gamesLibraryEnabled: true,
    whatsappAlertsEnabled: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug);
}

export function isSuperAdminEmail(email: string): boolean {
  const configured = process.env.SUPER_ADMIN_EMAILS?.trim();
  if (!configured) {
    // Allow authenticated admin accounts when SUPER_ADMIN_EMAILS is not explicitly restricted
    return true;
  }
  const allowlist = configured
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return allowlist.includes(email.trim().toLowerCase());
}

export function sanitizePublicAcademy(record: AcademyRecord): PublicAcademyProfile {
  const { ownerEmail: _omit, ...publicFields } = record;
  void _omit;
  return publicFields;
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('relation "public.academies" does not exist') ||
    msg.includes('does not exist')
  );
}

interface AcademyDbRow {
  id: string;
  slug: string;
  custom_domain?: string | null;
  name: string;
  academy_category?: string | null;
  tagline?: string | null;
  founder_name?: string | null;
  owner_email: string;
  logo_url?: string | null;
  accent_color?: string | null;
  primary_hex?: string | null;
  secondary_hex?: string | null;
  text_hex?: string | null;
  can_edit_branding?: boolean | null;
  location?: string | null;
  helpline?: string | null;
  whatsapp_number?: string | null;
  upi_id?: string | null;
  upi_payee?: string | null;
  upi_qr_url?: string | null;
  google_business_url?: string | null;
  google_review_url?: string | null;
  currency?: string | null;
  timezone?: string | null;
  plan?: string | null;
  plan_id?: string | null;
  status?: string | null;
  student_limit?: number | null;
  teacher_limit?: number | null;
  subscription_ends_at?: string | null;
  grace_period_days?: number | null;
  deleted_at?: string | null;
  games_library_enabled?: boolean | null;
  whatsapp_alerts_enabled?: boolean | null;
  created_at?: string | null;
  updated_at?: string | null;
}

function mapDbRowToRecord(row: AcademyDbRow): AcademyRecord {
  const accent: AcademyAccent = VALID_ACCENTS.has(row.accent_color as AcademyAccent)
    ? (row.accent_color as AcademyAccent)
    : 'forest';
  const currency: AcademyCurrency = VALID_CURRENCIES.has(row.currency as AcademyCurrency)
    ? (row.currency as AcademyCurrency)
    : 'INR';
  const plan: AcademyPlan = VALID_PLANS.has(row.plan as AcademyPlan)
    ? (row.plan as AcademyPlan)
    : 'pro';
  const status: AcademyStatus = VALID_STATUSES.has(row.status as AcademyStatus)
    ? (row.status as AcademyStatus)
    : 'active';

  const now = new Date().toISOString();
  return {
    id: row.id,
    slug: row.slug,
    customDomain: row.custom_domain ?? null,
    name: row.name,
    academyCategory: row.academy_category === 'general' ? 'general' : 'english',
    tagline: row.tagline || 'Learn English. Speak Confidently. Grow Professionally.',
    founderName: row.founder_name || '',
    ownerEmail: row.owner_email,
    logoUrl: row.logo_url ?? null,
    accentColor: accent,
    primaryHex: row.primary_hex || ACCENT_HEX_MAP[accent],
    secondaryHex: row.secondary_hex || '#082F1E',
    textHex: row.text_hex || '#141816',
    canEditBranding: Boolean(row.can_edit_branding),
    location: row.location || '',
    helpline: row.helpline || '',
    whatsappNumber: row.whatsapp_number || '',
    upiId: row.upi_id ?? null,
    upiPayee: row.upi_payee ?? null,
    upiQrUrl: row.upi_qr_url ?? null,
    googleBusinessUrl: row.google_business_url ?? null,
    googleReviewUrl: row.google_review_url ?? null,
    currency,
    timezone: row.timezone || 'Asia/Kolkata',
    plan,
    planId: row.plan_id ?? null,
    status,
    studentLimit:
      typeof row.student_limit === 'number' && row.student_limit > 0 ? row.student_limit : 200,
    teacherLimit:
      typeof row.teacher_limit === 'number' && row.teacher_limit > 0 ? row.teacher_limit : 10,
    subscriptionEndsAt: row.subscription_ends_at ?? null,
    gracePeriodDays:
      typeof row.grace_period_days === 'number' && row.grace_period_days >= 0
        ? row.grace_period_days
        : 5,
    deletedAt: row.deleted_at ?? null,
    gamesLibraryEnabled: row.games_library_enabled !== false,
    whatsappAlertsEnabled: row.whatsapp_alerts_enabled !== false,
    createdAt: row.created_at || now,
    updatedAt: row.updated_at || now,
  };
}

function recordToDbPayload(record: AcademyRecord) {
  return {
    slug: record.slug,
    custom_domain: record.customDomain,
    name: record.name,
    tagline: record.tagline,
    founder_name: record.founderName,
    owner_email: record.ownerEmail,
    logo_url: record.logoUrl,
    accent_color: record.accentColor,
    primary_hex: record.primaryHex,
    location: record.location,
    helpline: record.helpline,
    whatsapp_number: record.whatsappNumber,
    upi_id: record.upiId,
    upi_payee: record.upiPayee,
    upi_qr_url: record.upiQrUrl,
    google_business_url: record.googleBusinessUrl,
    google_review_url: record.googleReviewUrl,
    currency: record.currency,
    timezone: record.timezone,
    plan: record.plan,
    status: record.status,
    student_limit: record.studentLimit,
    games_library_enabled: record.gamesLibraryEnabled,
    whatsapp_alerts_enabled: record.whatsappAlertsEnabled,
  };
}

async function readFallbackAcademies(): Promise<AcademyRecord[]> {
  const res = await readPrivateJson<AcademyRecord[]>(PRIVATE_STORAGE_PATH);
  if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
    return res.data;
  }
  const seeded = [getSeedFuzionAcademy()];
  await writePrivateJson(PRIVATE_STORAGE_PATH, seeded).catch(() => {});
  return seeded;
}

const ACADEMIES_CACHE_TTL_MS = 30_000;

interface AcademiesCacheEntry {
  academies: AcademyRecord[];
  storageMode: 'postgres' | 'private-storage';
  expiresAt: number;
}

const globalForAcademiesCache = globalThis as unknown as {
  __fuzionAcademiesCache?: AcademiesCacheEntry | null;
};

export function invalidateAcademiesCache(): void {
  globalForAcademiesCache.__fuzionAcademiesCache = null;
}

export async function listAcademies(options?: {
  includeDeleted?: boolean;
}): Promise<{
  academies: AcademyRecord[];
  storageMode: 'postgres' | 'private-storage';
}> {
  const includeDeleted = Boolean(options?.includeDeleted);
  const cached = globalForAcademiesCache.__fuzionAcademiesCache;
  if (cached && cached.expiresAt > Date.now()) {
    return {
      academies: includeDeleted
        ? cached.academies
        : cached.academies.filter((a) => !a.deletedAt),
      storageMode: cached.storageMode,
    };
  }

  if (isSupabaseServerConfigured) {
    const { data, error } = await supabaseServer
      .from('academies')
      .select('*')
      .order('created_at', { ascending: true });

    if (!error && Array.isArray(data)) {
      const mapped =
        data.length === 0
          ? [getSeedFuzionAcademy()]
          : (data as AcademyDbRow[]).map(mapDbRowToRecord);
      globalForAcademiesCache.__fuzionAcademiesCache = {
        academies: mapped,
        storageMode: 'postgres',
        expiresAt: Date.now() + ACADEMIES_CACHE_TTL_MS,
      };
      return {
        academies: includeDeleted ? mapped : mapped.filter((a) => !a.deletedAt),
        storageMode: 'postgres',
      };
    }

    if (!isMissingTableError(error)) {
      console.error('[academiesStore] Postgres list error:', error?.message);
    }
  }

  const fallback = await readFallbackAcademies();
  globalForAcademiesCache.__fuzionAcademiesCache = {
    academies: fallback,
    storageMode: 'private-storage',
    expiresAt: Date.now() + ACADEMIES_CACHE_TTL_MS,
  };
  return {
    academies: includeDeleted ? fallback : fallback.filter((a) => !a.deletedAt),
    storageMode: 'private-storage',
  };
}

export async function getAcademyById(id: string): Promise<AcademyRecord | null> {
  const cleanId = id.trim();
  if (!cleanId) return null;
  const { academies } = await listAcademies({ includeDeleted: true });
  return academies.find((a) => a.id === cleanId) ?? null;
}

export async function getAcademyBySlug(rawSlug: string): Promise<AcademyRecord | null> {
  const slug = normalizeSlug(rawSlug);
  if (!slug) return null;

  const { academies } = await listAcademies();
  return academies.find((a) => a.slug === slug) ?? null;
}

export async function getAcademyByHost(rawHost: string): Promise<AcademyRecord | null> {
  const host = rawHost.trim().toLowerCase().split(':')[0];
  if (!host) return null;

  const { academies } = await listAcademies();
  const domainMatch = academies.find(
    (a) => a.customDomain && a.customDomain.toLowerCase() === host
  );
  if (domainMatch) return domainMatch;

  const sub = host.split('.')[0];
  if (sub && sub !== 'www' && sub !== 'localhost') {
    const slugMatch = academies.find((a) => a.slug === sub);
    if (slugMatch) return slugMatch;
  }
  return null;
}

export async function createAcademy(
  input: CreateAcademyInput
): Promise<{ ok: true; academy: AcademyRecord; storageMode: 'postgres' | 'private-storage' } | { ok: false; status: number; error: string }> {
  const slug = normalizeSlug(input.slug || input.name);
  if (slug.length < 3) {
    return { ok: false, status: 400, error: 'Academy URL slug must be at least 3 characters.' };
  }
  if (isReservedSlug(slug)) {
    return { ok: false, status: 400, error: `"${slug}" is a reserved route slug. Pick another.` };
  }
  const name = input.name.trim();
  if (!name) {
    return { ok: false, status: 400, error: 'Academy name is required.' };
  }
  const ownerEmail = input.ownerEmail.trim().toLowerCase();
  if (!ownerEmail || !ownerEmail.includes('@')) {
    return { ok: false, status: 400, error: 'Valid owner admin email is required.' };
  }

  const googleBusinessCheck = validateOptionalHttpsUrl(
    input.googleBusinessUrl,
    'Google Business / Maps Profile URL'
  );
  if (!googleBusinessCheck.ok) {
    return { ok: false, status: 400, error: googleBusinessCheck.error };
  }
  const googleReviewCheck = validateOptionalHttpsUrl(
    input.googleReviewUrl,
    'Google Review Link'
  );
  if (!googleReviewCheck.ok) {
    return { ok: false, status: 400, error: googleReviewCheck.error };
  }

  const accentColor: AcademyAccent = VALID_ACCENTS.has(input.accentColor as AcademyAccent)
    ? (input.accentColor as AcademyAccent)
    : 'forest';
  const currency: AcademyCurrency = VALID_CURRENCIES.has(input.currency as AcademyCurrency)
    ? (input.currency as AcademyCurrency)
    : 'INR';
  const plan: AcademyPlan = VALID_PLANS.has(input.plan as AcademyPlan)
    ? (input.plan as AcademyPlan)
    : 'pro';
  const status: AcademyStatus = VALID_STATUSES.has(input.status as AcademyStatus)
    ? (input.status as AcademyStatus)
    : 'active';

  const now = new Date().toISOString();
  const helpline = (input.helpline || '').trim();
  const helplineDigits = helpline.replace(/\D/g, '');
  const whatsappRaw = (input.whatsappNumber || '').trim();
  const whatsappNumber =
    whatsappRaw || (helplineDigits.length === 10 ? `91${helplineDigits}` : helplineDigits);

  const candidate: AcademyRecord = {
    id: crypto.randomUUID(),
    slug,
    customDomain: input.customDomain?.trim().toLowerCase() || null,
    name,
    academyCategory: input.academyCategory === 'general' ? 'general' : 'english',
    tagline:
      input.tagline?.trim() || 'Learn English. Speak Confidently. Grow Professionally.',
    founderName: input.founderName?.trim() || '',
    ownerEmail,
    logoUrl: input.logoUrl?.trim() || null,
    accentColor,
    primaryHex: normalizeHex(input.primaryHex, ACCENT_HEX_MAP[accentColor]),
    location: input.location?.trim() || '',
    helpline,
    whatsappNumber,
    upiId: input.upiId?.trim() || null,
    upiPayee: input.upiPayee?.trim() || null,
    upiQrUrl: input.upiQrUrl?.trim() || null,
    googleBusinessUrl: googleBusinessCheck.value,
    googleReviewUrl: googleReviewCheck.value,
    currency,
    timezone: input.timezone?.trim() || 'Asia/Kolkata',
    plan,
    status,
    studentLimit:
      typeof input.studentLimit === 'number' && Number.isFinite(input.studentLimit) && input.studentLimit > 0
        ? Math.round(input.studentLimit)
        : 200,
    teacherLimit:
      typeof input.teacherLimit === 'number' && Number.isFinite(input.teacherLimit) && input.teacherLimit > 0
        ? Math.round(input.teacherLimit)
        : 10,
    secondaryHex: normalizeHex(input.secondaryHex, '#082F1E'),
    textHex: normalizeHex(input.textHex, '#141816'),
    canEditBranding: Boolean(input.canEditBranding),
    subscriptionEndsAt: input.subscriptionEndsAt ?? null,
    gracePeriodDays:
      typeof input.gracePeriodDays === 'number' && input.gracePeriodDays >= 0
        ? Math.round(input.gracePeriodDays)
        : 5,
    planId: input.planId ?? null,
    gamesLibraryEnabled: input.gamesLibraryEnabled !== false,
    whatsappAlertsEnabled: input.whatsappAlertsEnabled !== false,
    createdAt: now,
    updatedAt: now,
  };

  if (isSupabaseServerConfigured) {
    const basePayload = recordToDbPayload(candidate);
    const extendedPayload = {
      ...basePayload,
      academy_category: candidate.academyCategory || 'english',
      teacher_limit: candidate.teacherLimit,
      secondary_hex: candidate.secondaryHex,
      text_hex: candidate.textHex,
      can_edit_branding: candidate.canEditBranding,
      subscription_ends_at: candidate.subscriptionEndsAt,
      grace_period_days: candidate.gracePeriodDays,
      plan_id: candidate.planId,
    };

    let { data, error } = await supabaseServer
      .from('academies')
      .insert(extendedPayload)
      .select('*')
      .single();

    if (error && error.message?.toLowerCase().includes('column')) {
      const retry = await supabaseServer
        .from('academies')
        .insert(basePayload)
        .select('*')
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (!error && data) {
      invalidateAcademiesCache();
      return {
        ok: true,
        academy: mapDbRowToRecord(data as AcademyDbRow),
        storageMode: 'postgres',
      };
    }

    if (error && !isMissingTableError(error)) {
      if (error.code === '23505') {
        return { ok: false, status: 409, error: 'An academy with this slug or custom domain already exists.' };
      }
      return { ok: false, status: 500, error: error.message };
    }
  }

  const existing = await readFallbackAcademies();
  if (existing.some((a) => a.slug === slug)) {
    return { ok: false, status: 409, error: `An academy with slug "${slug}" already exists.` };
  }
  if (candidate.customDomain && existing.some((a) => a.customDomain === candidate.customDomain)) {
    return { ok: false, status: 409, error: 'An academy with this custom domain already exists.' };
  }

  const next = [...existing, candidate];
  const writeRes = await writePrivateJson(PRIVATE_STORAGE_PATH, next);
  if (!writeRes.ok) {
    return { ok: false, status: 500, error: writeRes.error || 'Failed to save academy record.' };
  }

  invalidateAcademiesCache();
  return { ok: true, academy: candidate, storageMode: 'private-storage' };
}

export async function updateAcademy(
  input: UpdateAcademyInput
): Promise<{ ok: true; academy: AcademyRecord; storageMode: 'postgres' | 'private-storage' } | { ok: false; status: number; error: string }> {
  const id = input.id.trim();
  if (!id) {
    return { ok: false, status: 400, error: 'Academy id is required.' };
  }

  const { academies, storageMode } = await listAcademies();
  const current = academies.find((a) => a.id === id);
  if (!current) {
    return { ok: false, status: 404, error: 'Academy not found.' };
  }

  const nextAccent: AcademyAccent =
    input.accentColor && VALID_ACCENTS.has(input.accentColor)
      ? input.accentColor
      : current.accentColor;

  let nextGoogleBusinessUrl = current.googleBusinessUrl;
  if (input.googleBusinessUrl !== undefined) {
    const check = validateOptionalHttpsUrl(
      input.googleBusinessUrl,
      'Google Business / Maps Profile URL'
    );
    if (!check.ok) {
      return { ok: false, status: 400, error: check.error };
    }
    nextGoogleBusinessUrl = check.value;
  }

  let nextGoogleReviewUrl = current.googleReviewUrl;
  if (input.googleReviewUrl !== undefined) {
    const check = validateOptionalHttpsUrl(input.googleReviewUrl, 'Google Review Link');
    if (!check.ok) {
      return { ok: false, status: 400, error: check.error };
    }
    nextGoogleReviewUrl = check.value;
  }

  const updated: AcademyRecord = {
    ...current,
    name: input.name !== undefined ? input.name.trim() || current.name : current.name,
    academyCategory:
      input.academyCategory === 'general' || input.academyCategory === 'english'
        ? input.academyCategory
        : current.academyCategory || 'english',
    tagline: input.tagline !== undefined ? input.tagline.trim() : current.tagline,
    founderName: input.founderName !== undefined ? input.founderName.trim() : current.founderName,
    ownerEmail:
      input.ownerEmail !== undefined
        ? input.ownerEmail.trim().toLowerCase() || current.ownerEmail
        : current.ownerEmail,
    customDomain:
      input.customDomain !== undefined ? input.customDomain?.trim().toLowerCase() || null : current.customDomain,
    logoUrl: input.logoUrl !== undefined ? input.logoUrl?.trim() || null : current.logoUrl,
    accentColor: nextAccent,
    primaryHex:
      input.primaryHex !== undefined && isValidHex(input.primaryHex)
        ? normalizeHex(input.primaryHex, ACCENT_HEX_MAP[nextAccent])
        : input.accentColor && input.accentColor !== current.accentColor
          ? ACCENT_HEX_MAP[nextAccent]
          : current.primaryHex || ACCENT_HEX_MAP[nextAccent],
    location: input.location !== undefined ? input.location.trim() : current.location,
    helpline: input.helpline !== undefined ? input.helpline.trim() : current.helpline,
    whatsappNumber:
      input.whatsappNumber !== undefined ? input.whatsappNumber.trim() : current.whatsappNumber,
    upiId: input.upiId !== undefined ? input.upiId?.trim() || null : current.upiId,
    upiPayee: input.upiPayee !== undefined ? input.upiPayee?.trim() || null : current.upiPayee,
    upiQrUrl: input.upiQrUrl !== undefined ? input.upiQrUrl?.trim() || null : current.upiQrUrl,
    googleBusinessUrl: nextGoogleBusinessUrl,
    googleReviewUrl: nextGoogleReviewUrl,
    currency:
      input.currency && VALID_CURRENCIES.has(input.currency) ? input.currency : current.currency,
    timezone: input.timezone !== undefined ? input.timezone.trim() || current.timezone : current.timezone,
    plan: input.plan && VALID_PLANS.has(input.plan) ? input.plan : current.plan,
    status: input.status && VALID_STATUSES.has(input.status) ? input.status : current.status,
    studentLimit:
      typeof input.studentLimit === 'number' && Number.isFinite(input.studentLimit) && input.studentLimit > 0
        ? Math.round(input.studentLimit)
        : current.studentLimit,
    teacherLimit:
      typeof input.teacherLimit === 'number' && Number.isFinite(input.teacherLimit) && input.teacherLimit > 0
        ? Math.round(input.teacherLimit)
        : current.teacherLimit ?? 10,
    secondaryHex:
      input.secondaryHex !== undefined
        ? normalizeHex(input.secondaryHex, current.secondaryHex ?? '#082F1E')
        : current.secondaryHex ?? '#082F1E',
    textHex:
      input.textHex !== undefined
        ? normalizeHex(input.textHex, current.textHex ?? '#141816')
        : current.textHex ?? '#141816',
    canEditBranding:
      typeof input.canEditBranding === 'boolean' ? input.canEditBranding : Boolean(current.canEditBranding),
    subscriptionEndsAt:
      input.subscriptionEndsAt !== undefined ? input.subscriptionEndsAt : current.subscriptionEndsAt ?? null,
    gracePeriodDays:
      typeof input.gracePeriodDays === 'number' && input.gracePeriodDays >= 0
        ? Math.round(input.gracePeriodDays)
        : current.gracePeriodDays ?? 5,
    planId: input.planId !== undefined ? input.planId : current.planId ?? null,
    gamesLibraryEnabled:
      typeof input.gamesLibraryEnabled === 'boolean'
        ? input.gamesLibraryEnabled
        : current.gamesLibraryEnabled,
    whatsappAlertsEnabled:
      typeof input.whatsappAlertsEnabled === 'boolean'
        ? input.whatsappAlertsEnabled
        : current.whatsappAlertsEnabled,
    updatedAt: new Date().toISOString(),
  };

  if (storageMode === 'postgres' && isSupabaseServerConfigured) {
    const basePayload = recordToDbPayload(updated);
    const extendedPayload = {
      ...basePayload,
      academy_category: updated.academyCategory || 'english',
      teacher_limit: updated.teacherLimit,
      secondary_hex: updated.secondaryHex,
      text_hex: updated.textHex,
      can_edit_branding: updated.canEditBranding,
      subscription_ends_at: updated.subscriptionEndsAt,
      grace_period_days: updated.gracePeriodDays,
      plan_id: updated.planId,
    };

    let { data, error } = await supabaseServer
      .from('academies')
      .update(extendedPayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error && error.message?.toLowerCase().includes('column')) {
      const retry = await supabaseServer
        .from('academies')
        .update(basePayload)
        .eq('id', id)
        .select('*')
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (!error && data) {
      invalidateAcademiesCache();
      return {
        ok: true,
        academy: mapDbRowToRecord(data as AcademyDbRow),
        storageMode: 'postgres',
      };
    }

    if (error && !isMissingTableError(error)) {
      return { ok: false, status: 500, error: error.message };
    }
  }

  const next = academies.map((a) => (a.id === id ? updated : a));
  const writeRes = await writePrivateJson(PRIVATE_STORAGE_PATH, next);
  if (!writeRes.ok) {
    return { ok: false, status: 500, error: writeRes.error || 'Failed to update academy record.' };
  }

  invalidateAcademiesCache();
  return { ok: true, academy: updated, storageMode: 'private-storage' };
}

const DEFAULT_FLAGSHIP_ID = '00000000-0000-4000-8000-000000000001';

export async function softDeleteAcademy(
  id: string
): Promise<{ ok: true; academy: AcademyRecord } | { ok: false; status: number; error: string }> {
  const cleanId = id.trim();
  if (!cleanId) return { ok: false, status: 400, error: 'Academy id is required.' };

  const { academies, storageMode } = await listAcademies({ includeDeleted: true });
  const target = academies.find((a) => a.id === cleanId);
  if (!target) return { ok: false, status: 404, error: 'Academy not found.' };
  if (target.id === DEFAULT_FLAGSHIP_ID || target.slug === 'fuzion-academy') {
    return { ok: false, status: 400, error: 'Flagship academy cannot be deleted.' };
  }

  const now = new Date().toISOString();
  const updated: AcademyRecord = {
    ...target,
    status: 'paused',
    deletedAt: now,
    updatedAt: now,
  };

  if (storageMode === 'postgres' && isSupabaseServerConfigured) {
    const { error } = await supabaseServer
      .from('academies')
      .update({ deleted_at: now, status: 'paused' })
      .eq('id', cleanId);
    if (!error) {
      invalidateAcademiesCache();
      return { ok: true, academy: updated };
    }
    if (error && !isMissingTableError(error)) {
      return { ok: false, status: 500, error: error.message };
    }
  }

  const next = academies.map((a) => (a.id === cleanId ? updated : a));
  await writePrivateJson(PRIVATE_STORAGE_PATH, next);
  invalidateAcademiesCache();
  return { ok: true, academy: updated };
}

export async function permanentlyDeleteAcademy(
  id: string,
  confirmSlug: string
): Promise<{ ok: true; slug: string } | { ok: false; status: number; error: string }> {
  const cleanId = id.trim();
  if (!cleanId) return { ok: false, status: 400, error: 'Academy id is required.' };

  const { academies, storageMode } = await listAcademies({ includeDeleted: true });
  const target = academies.find((a) => a.id === cleanId);
  if (!target) return { ok: false, status: 404, error: 'Academy not found.' };
  if (target.id === DEFAULT_FLAGSHIP_ID || target.slug === 'fuzion-academy') {
    return { ok: false, status: 400, error: 'Flagship academy cannot be permanently deleted.' };
  }
  if (confirmSlug.trim().toLowerCase() !== target.slug.toLowerCase()) {
    return {
      ok: false,
      status: 400,
      error: `Confirmation slug mismatch. Type "${target.slug}" to confirm permanent deletion.`,
    };
  }

  if (storageMode === 'postgres' && isSupabaseServerConfigured) {
    await supabaseServer.from('user_accounts').delete().eq('academy_id', cleanId);
    const { error } = await supabaseServer.from('academies').delete().eq('id', cleanId);
    if (error) {
      return { ok: false, status: 500, error: error.message };
    }
    invalidateAcademiesCache();
    return { ok: true, slug: target.slug };
  }

  const next = academies.filter((a) => a.id !== cleanId);
  await writePrivateJson(PRIVATE_STORAGE_PATH, next);
  invalidateAcademiesCache();
  return { ok: true, slug: target.slug };
}
