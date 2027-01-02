import crypto from 'node:crypto';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';

export interface PlanFeatureDefaults {
  portal_access_enabled: boolean;
  ai_speaking_coach_enabled: boolean;
  games_library_enabled: boolean;
  parent_portal_enabled: boolean;
  online_classes_enabled: boolean;
  admissions_test_enabled: boolean;
  whatsapp_alerts_enabled: boolean;
  ai_crm_enabled: boolean;
  fee_collection_enabled: boolean;
  recorded_lectures_enabled: boolean;
  shared_pdf_library_enabled: boolean;
  pdf_uploader_enabled: boolean;
  html_game_uploader_enabled: boolean;
  activity_planner_enabled: boolean;
}

export interface SubscriptionPlanRecord {
  id: string;
  code: string;
  name: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  maxStudents: number;
  maxTeachers: number;
  defaultFeatures: PlanFeatureDefaults;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformSettingsRecord {
  platformName: string;
  billingUpiId: string | null;
  billingUpiPayee: string | null;
  billingUpiQrUrl: string | null;
  supportWhatsapp: string | null;
  broadcastActive: boolean;
  broadcastMessage: string | null;
  broadcastTone: 'info' | 'success' | 'warning';
  updatedAt: string;
}

export type PaymentBillingCycle = 'monthly' | 'quarterly' | 'yearly' | 'custom';

export interface SubscriptionPaymentRecord {
  id: string;
  academyId: string;
  planId: string | null;
  amountInr: number;
  billingCycle: PaymentBillingCycle;
  upiReference: string | null;
  paidAt: string;
  periodStart: string;
  periodEnd: string;
  recordedBy: string;
  notes: string | null;
}

export interface SuperAdminAuditLogRecord {
  id: string;
  actorEmail: string;
  academyId: string | null;
  action: string;
  details: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

export const DEFAULT_FEATURES: PlanFeatureDefaults = {
  portal_access_enabled: true,
  ai_speaking_coach_enabled: true,
  games_library_enabled: true,
  parent_portal_enabled: true,
  online_classes_enabled: true,
  admissions_test_enabled: true,
  whatsapp_alerts_enabled: true,
  ai_crm_enabled: true,
  fee_collection_enabled: true,
  recorded_lectures_enabled: true,
  shared_pdf_library_enabled: true,
  pdf_uploader_enabled: true,
  html_game_uploader_enabled: false,
  activity_planner_enabled: true,
};

const PLANS_JSON_PATH = 'system/saas-plans.json';
const SETTINGS_JSON_PATH = 'system/saas-platform-settings.json';
const PAYMENTS_JSON_PATH = 'system/saas-payments.json';
const AUDIT_JSON_PATH = 'system/saas-audit-logs.json';
const FEATURE_FLAGS_JSON_PATH = 'system/saas-feature-flags.json';

function isMissingRelation(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42703' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function getSeedPlans(): SubscriptionPlanRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: '10000000-0000-4000-8000-000000000001',
      code: 'flagship',
      name: 'Flagship',
      monthlyPriceInr: 0,
      yearlyPriceInr: 0,
      maxStudents: 1000,
      maxTeachers: 50,
      defaultFeatures: { ...DEFAULT_FEATURES },
      isActive: true,
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000002',
      code: 'starter',
      name: 'Starter',
      monthlyPriceInr: 1499,
      yearlyPriceInr: 14990,
      maxStudents: 100,
      maxTeachers: 5,
      defaultFeatures: {
        ...DEFAULT_FEATURES,
        ai_speaking_coach_enabled: false,
        games_library_enabled: false,
        ai_crm_enabled: false,
        fee_collection_enabled: false,
        recorded_lectures_enabled: false,
        activity_planner_enabled: false,
      },
      isActive: true,
      sortOrder: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000003',
      code: 'pro',
      name: 'Pro Plan',
      monthlyPriceInr: 2999,
      yearlyPriceInr: 29990,
      maxStudents: 300,
      maxTeachers: 15,
      defaultFeatures: { ...DEFAULT_FEATURES },
      isActive: true,
      sortOrder: 3,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000004',
      code: 'whitelabel',
      name: 'White-Label',
      monthlyPriceInr: 5999,
      yearlyPriceInr: 59990,
      maxStudents: 1000,
      maxTeachers: 40,
      defaultFeatures: { ...DEFAULT_FEATURES },
      isActive: true,
      sortOrder: 4,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function getDefaultPlatformSettings(): PlatformSettingsRecord {
  return {
    platformName: 'Shine Your Skill',
    billingUpiId: (process.env.NEXT_PUBLIC_ACADEMY_UPI_ID || 'praveenthedaddy@ybl').trim(),
    billingUpiPayee: 'Praveen Singh Rawat',
    billingUpiQrUrl: '/upi-qr.jpg',
    supportWhatsapp: '919582774387',
    broadcastActive: false,
    broadcastMessage: null,
    broadcastTone: 'info',
    updatedAt: new Date().toISOString(),
  };
}

function mapPlanRow(row: Record<string, unknown>): SubscriptionPlanRecord {
  const now = new Date().toISOString();
  const rawFeatures = (row.default_features && typeof row.default_features === 'object'
    ? row.default_features
    : {}) as Partial<PlanFeatureDefaults>;
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    monthlyPriceInr: Number(row.monthly_price_inr ?? 0),
    yearlyPriceInr: Number(row.yearly_price_inr ?? 0),
    maxStudents: Number(row.max_students ?? 200),
    maxTeachers: Number(row.max_teachers ?? 10),
    defaultFeatures: {
      ...DEFAULT_FEATURES,
      ...rawFeatures,
    },
    isActive: row.is_active !== false,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at || now),
    updatedAt: String(row.updated_at || now),
  };
}

export async function listSubscriptionPlans(): Promise<{
  plans: SubscriptionPlanRecord[];
  storageMode: 'postgres' | 'private-storage';
}> {
  if (isSupabaseServerConfigured) {
    const { data, error } = await supabaseServer
      .from('subscription_plans')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (!error && Array.isArray(data)) {
      if (data.length === 0) {
        return { plans: getSeedPlans(), storageMode: 'postgres' };
      }
      return {
        plans: (data as Record<string, unknown>[]).map(mapPlanRow),
        storageMode: 'postgres',
      };
    }
    if (!isMissingRelation(error)) {
      console.error('[saasPlatformStore] list plans error:', error?.message);
    }
  }

  const res = await readPrivateJson<SubscriptionPlanRecord[]>(PLANS_JSON_PATH);
  if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
    return { plans: res.data, storageMode: 'private-storage' };
  }
  const seeded = getSeedPlans();
  await writePrivateJson(PLANS_JSON_PATH, seeded).catch(() => {});
  return { plans: seeded, storageMode: 'private-storage' };
}

export async function createSubscriptionPlan(input: {
  code: string;
  name: string;
  monthlyPriceInr: number;
  yearlyPriceInr?: number;
  maxStudents: number;
  maxTeachers: number;
  defaultFeatures?: Partial<PlanFeatureDefaults>;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<{ ok: true; plan: SubscriptionPlanRecord } | { ok: false; status: number; error: string }> {
  const code = input.code
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const name = input.name.trim();
  if (code.length < 2) {
    return { ok: false, status: 400, error: 'Plan code must be at least 2 characters.' };
  }
  if (!name) {
    return { ok: false, status: 400, error: 'Plan name is required.' };
  }

  const monthlyPriceInr = Math.max(0, Math.round(Number(input.monthlyPriceInr) || 0));
  const yearlyPriceInr = Math.max(
    0,
    Math.round(Number(input.yearlyPriceInr ?? monthlyPriceInr * 10) || 0)
  );
  const maxStudents = Math.max(10, Math.round(Number(input.maxStudents) || 200));
  const maxTeachers = Math.max(1, Math.round(Number(input.maxTeachers) || 10));
  const defaultFeatures: PlanFeatureDefaults = {
    ...DEFAULT_FEATURES,
    ...(input.defaultFeatures || {}),
  };
  const now = new Date().toISOString();

  const candidate: SubscriptionPlanRecord = {
    id: crypto.randomUUID(),
    code,
    name,
    monthlyPriceInr,
    yearlyPriceInr,
    maxStudents,
    maxTeachers,
    defaultFeatures,
    isActive: input.isActive !== false,
    sortOrder: Math.round(Number(input.sortOrder ?? 10) || 10),
    createdAt: now,
    updatedAt: now,
  };

  if (isSupabaseServerConfigured) {
    const { data, error } = await supabaseServer
      .from('subscription_plans')
      .insert({
        code: candidate.code,
        name: candidate.name,
        monthly_price_inr: candidate.monthlyPriceInr,
        yearly_price_inr: candidate.yearlyPriceInr,
        max_students: candidate.maxStudents,
        max_teachers: candidate.maxTeachers,
        default_features: candidate.defaultFeatures,
        is_active: candidate.isActive,
        sort_order: candidate.sortOrder,
      })
      .select('*')
      .single();

    if (!error && data) {
      return { ok: true, plan: mapPlanRow(data as Record<string, unknown>) };
    }
    if (error && !isMissingRelation(error)) {
      if (error.code === '23505') {
        return { ok: false, status: 409, error: `A plan with code "${code}" already exists.` };
      }
      return { ok: false, status: 500, error: error.message };
    }
  }

  const { plans } = await listSubscriptionPlans();
  if (plans.some((p) => p.code === code)) {
    return { ok: false, status: 409, error: `A plan with code "${code}" already exists.` };
  }
  const next = [...plans, candidate];
  await writePrivateJson(PLANS_JSON_PATH, next);
  return { ok: true, plan: candidate };
}

export async function updateSubscriptionPlan(input: {
  id: string;
  name?: string;
  monthlyPriceInr?: number;
  yearlyPriceInr?: number;
  maxStudents?: number;
  maxTeachers?: number;
  defaultFeatures?: Partial<PlanFeatureDefaults>;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<{ ok: true; plan: SubscriptionPlanRecord } | { ok: false; status: number; error: string }> {
  const { plans, storageMode } = await listSubscriptionPlans();
  const current = plans.find((p) => p.id === input.id);
  if (!current) {
    return { ok: false, status: 404, error: 'Subscription plan not found.' };
  }

  const updated: SubscriptionPlanRecord = {
    ...current,
    name: input.name !== undefined ? input.name.trim() || current.name : current.name,
    monthlyPriceInr:
      input.monthlyPriceInr !== undefined
        ? Math.max(0, Math.round(Number(input.monthlyPriceInr) || 0))
        : current.monthlyPriceInr,
    yearlyPriceInr:
      input.yearlyPriceInr !== undefined
        ? Math.max(0, Math.round(Number(input.yearlyPriceInr) || 0))
        : current.yearlyPriceInr,
    maxStudents:
      input.maxStudents !== undefined
        ? Math.max(10, Math.round(Number(input.maxStudents) || current.maxStudents))
        : current.maxStudents,
    maxTeachers:
      input.maxTeachers !== undefined
        ? Math.max(1, Math.round(Number(input.maxTeachers) || current.maxTeachers))
        : current.maxTeachers,
    defaultFeatures: input.defaultFeatures
      ? { ...current.defaultFeatures, ...input.defaultFeatures }
      : current.defaultFeatures,
    isActive: typeof input.isActive === 'boolean' ? input.isActive : current.isActive,
    sortOrder:
      input.sortOrder !== undefined ? Math.round(Number(input.sortOrder) || 0) : current.sortOrder,
    updatedAt: new Date().toISOString(),
  };

  if (storageMode === 'postgres' && isSupabaseServerConfigured) {
    const { data, error } = await supabaseServer
      .from('subscription_plans')
      .update({
        name: updated.name,
        monthly_price_inr: updated.monthlyPriceInr,
        yearly_price_inr: updated.yearlyPriceInr,
        max_students: updated.maxStudents,
        max_teachers: updated.maxTeachers,
        default_features: updated.defaultFeatures,
        is_active: updated.isActive,
        sort_order: updated.sortOrder,
      })
      .eq('id', updated.id)
      .select('*')
      .single();

    if (!error && data) {
      return { ok: true, plan: mapPlanRow(data as Record<string, unknown>) };
    }
    if (error && !isMissingRelation(error)) {
      return { ok: false, status: 500, error: error.message };
    }
  }

  const next = plans.map((p) => (p.id === updated.id ? updated : p));
  await writePrivateJson(PLANS_JSON_PATH, next);
  return { ok: true, plan: updated };
}

export async function deleteSubscriptionPlan(
  id: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { plans, storageMode } = await listSubscriptionPlans();
  const target = plans.find((p) => p.id === id);
  if (!target) {
    return { ok: false, status: 404, error: 'Subscription plan not found.' };
  }
  if (target.code === 'flagship') {
    return { ok: false, status: 400, error: 'The Flagship owner plan cannot be deleted.' };
  }

  if (storageMode === 'postgres' && isSupabaseServerConfigured) {
    const { error } = await supabaseServer
      .from('subscription_plans')
      .delete()
      .eq('id', id);
    if (!error) return { ok: true };
    if (!isMissingRelation(error)) {
      return { ok: false, status: 500, error: error.message };
    }
  }

  const next = plans.filter((p) => p.id !== id);
  await writePrivateJson(PLANS_JSON_PATH, next);
  return { ok: true };
}

export async function getPlatformSettings(): Promise<PlatformSettingsRecord> {
  if (isSupabaseServerConfigured) {
    const { data, error } = await supabaseServer
      .from('platform_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (!error && data) {
      const tone = data.broadcast_tone;
      return {
        platformName: String(data.platform_name || 'Shine Your Skill'),
        billingUpiId: data.billing_upi_id ?? null,
        billingUpiPayee: data.billing_upi_payee ?? null,
        billingUpiQrUrl: data.billing_upi_qr_url ?? null,
        supportWhatsapp: data.support_whatsapp ?? null,
        broadcastActive: Boolean(data.broadcast_active),
        broadcastMessage: data.broadcast_message ?? null,
        broadcastTone: tone === 'success' || tone === 'warning' ? tone : 'info',
        updatedAt: String(data.updated_at || new Date().toISOString()),
      };
    }
  }

  const res = await readPrivateJson<PlatformSettingsRecord>(SETTINGS_JSON_PATH);
  if (res.ok && res.data) {
    return { ...getDefaultPlatformSettings(), ...res.data };
  }
  return getDefaultPlatformSettings();
}

export async function updatePlatformSettings(
  patch: Partial<Omit<PlatformSettingsRecord, 'updatedAt'>>
): Promise<PlatformSettingsRecord> {
  const current = await getPlatformSettings();
  const next: PlatformSettingsRecord = {
    ...current,
    platformName:
      patch.platformName !== undefined
        ? patch.platformName.trim() || 'Shine Your Skill'
        : current.platformName,
    billingUpiId:
      patch.billingUpiId !== undefined
        ? patch.billingUpiId?.trim() || null
        : current.billingUpiId,
    billingUpiPayee:
      patch.billingUpiPayee !== undefined
        ? patch.billingUpiPayee?.trim() || null
        : current.billingUpiPayee,
    billingUpiQrUrl:
      patch.billingUpiQrUrl !== undefined
        ? patch.billingUpiQrUrl?.trim() || null
        : current.billingUpiQrUrl,
    supportWhatsapp:
      patch.supportWhatsapp !== undefined
        ? patch.supportWhatsapp?.trim() || null
        : current.supportWhatsapp,
    broadcastActive:
      typeof patch.broadcastActive === 'boolean'
        ? patch.broadcastActive
        : current.broadcastActive,
    broadcastMessage:
      patch.broadcastMessage !== undefined
        ? patch.broadcastMessage?.trim() || null
        : current.broadcastMessage,
    broadcastTone:
      patch.broadcastTone === 'success' ||
      patch.broadcastTone === 'warning' ||
      patch.broadcastTone === 'info'
        ? patch.broadcastTone
        : current.broadcastTone,
    updatedAt: new Date().toISOString(),
  };

  if (isSupabaseServerConfigured) {
    const { error } = await supabaseServer.from('platform_settings').upsert({
      id: 1,
      platform_name: next.platformName,
      billing_upi_id: next.billingUpiId,
      billing_upi_payee: next.billingUpiPayee,
      billing_upi_qr_url: next.billingUpiQrUrl,
      support_whatsapp: next.supportWhatsapp,
      broadcast_active: next.broadcastActive,
      broadcast_message: next.broadcastMessage,
      broadcast_tone: next.broadcastTone,
    });
    if (!error) return next;
    if (!isMissingRelation(error)) {
      console.error('[saasPlatformStore] update platform settings error:', error.message);
    }
  }

  await writePrivateJson(SETTINGS_JSON_PATH, next).catch(() => {});
  return next;
}

export async function listSubscriptionPayments(
  academyId?: string
): Promise<SubscriptionPaymentRecord[]> {
  if (isSupabaseServerConfigured) {
    let query = supabaseServer
      .from('subscription_payments')
      .select('*')
      .order('paid_at', { ascending: false })
      .limit(100);
    if (academyId) {
      query = query.eq('academy_id', academyId);
    }
    const { data, error } = await query;
    if (!error && Array.isArray(data)) {
      return data.map((row: Record<string, unknown>) => ({
        id: String(row.id),
        academyId: String(row.academy_id),
        planId: row.plan_id ? String(row.plan_id) : null,
        amountInr: Number(row.amount_inr ?? 0),
        billingCycle: (['monthly', 'quarterly', 'yearly', 'custom'].includes(
          String(row.billing_cycle)
        )
          ? String(row.billing_cycle)
          : 'monthly') as PaymentBillingCycle,
        upiReference: row.upi_reference ? String(row.upi_reference) : null,
        paidAt: String(row.paid_at),
        periodStart: String(row.period_start),
        periodEnd: String(row.period_end),
        recordedBy: String(row.recorded_by),
        notes: row.notes ? String(row.notes) : null,
      }));
    }
  }

  const res = await readPrivateJson<SubscriptionPaymentRecord[]>(PAYMENTS_JSON_PATH);
  if (res.ok && Array.isArray(res.data)) {
    return academyId ? res.data.filter((p) => p.academyId === academyId) : res.data;
  }
  return [];
}

export async function recordSubscriptionPayment(input: {
  academyId: string;
  planId?: string | null;
  amountInr: number;
  billingCycle: PaymentBillingCycle;
  daysToExtend?: number;
  upiReference?: string | null;
  notes?: string | null;
  recordedBy: string;
}): Promise<{ ok: true; payment: SubscriptionPaymentRecord; periodEnd: string } | { ok: false; status: number; error: string }> {
  const days =
    typeof input.daysToExtend === 'number' && input.daysToExtend > 0
      ? Math.round(input.daysToExtend)
      : input.billingCycle === 'yearly'
        ? 365
        : input.billingCycle === 'quarterly'
          ? 90
          : 30;

  let baseDate = new Date();
  if (isSupabaseServerConfigured) {
    const { data: acad } = await supabaseServer
      .from('academies')
      .select('subscription_ends_at')
      .eq('id', input.academyId)
      .maybeSingle();
    if (acad?.subscription_ends_at) {
      const existingEnd = new Date(String(acad.subscription_ends_at));
      if (!Number.isNaN(existingEnd.getTime()) && existingEnd.getTime() > baseDate.getTime()) {
        baseDate = existingEnd;
      }
    }
  }

  const periodStart = new Date();
  const periodEndDate = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);
  const periodStartIso = periodStart.toISOString();
  const periodEndIso = periodEndDate.toISOString();

  const payment: SubscriptionPaymentRecord = {
    id: crypto.randomUUID(),
    academyId: input.academyId,
    planId: input.planId ?? null,
    amountInr: Math.max(0, Math.round(Number(input.amountInr) || 0)),
    billingCycle: input.billingCycle,
    upiReference: input.upiReference?.trim() || null,
    paidAt: periodStartIso,
    periodStart: periodStartIso,
    periodEnd: periodEndIso,
    recordedBy: input.recordedBy,
    notes: input.notes?.trim() || null,
  };

  if (isSupabaseServerConfigured) {
    const { error } = await supabaseServer.from('subscription_payments').insert({
      id: payment.id,
      academy_id: payment.academyId,
      plan_id: payment.planId,
      amount_inr: payment.amountInr,
      billing_cycle: payment.billingCycle,
      upi_reference: payment.upiReference,
      paid_at: payment.paidAt,
      period_start: payment.periodStart,
      period_end: payment.periodEnd,
      recorded_by: payment.recordedBy,
      notes: payment.notes,
    });

    if (!error) {
      await supabaseServer
        .from('academies')
        .update({
          subscription_ends_at: periodEndIso,
          status: 'active',
        })
        .eq('id', input.academyId);

      await writeSuperAdminAuditLog({
        actorEmail: input.recordedBy,
        academyId: input.academyId,
        action: 'RECORD_PAYMENT',
        details: {
          amountInr: payment.amountInr,
          billingCycle: payment.billingCycle,
          daysExtended: days,
          upiReference: payment.upiReference,
          periodEnd: periodEndIso,
        },
      });

      return { ok: true, payment, periodEnd: periodEndIso };
    }

    if (!isMissingRelation(error)) {
      return { ok: false, status: 500, error: error.message };
    }
  }

  const existing = await listSubscriptionPayments();
  await writePrivateJson(PAYMENTS_JSON_PATH, [payment, ...existing].slice(0, 500)).catch(() => {});
  return { ok: true, payment, periodEnd: periodEndIso };
}

export async function writeSuperAdminAuditLog(input: {
  actorEmail: string;
  academyId?: string | null;
  action: string;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  const entry: SuperAdminAuditLogRecord = {
    id: crypto.randomUUID(),
    actorEmail: input.actorEmail,
    academyId: input.academyId ?? null,
    action: input.action,
    details: input.details ?? {},
    ipAddress: input.ipAddress ?? null,
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseServerConfigured) {
    const { error } = await supabaseServer.from('super_admin_audit_logs').insert({
      id: entry.id,
      actor_email: entry.actorEmail,
      academy_id: entry.academyId,
      action: entry.action,
      details: entry.details,
      ip_address: entry.ipAddress,
    });
    if (!error) return;
  }

  const res = await readPrivateJson<SuperAdminAuditLogRecord[]>(AUDIT_JSON_PATH);
  const existing = res.ok && Array.isArray(res.data) ? res.data : [];
  await writePrivateJson(AUDIT_JSON_PATH, [entry, ...existing].slice(0, 500)).catch(() => {});
}

export async function listSuperAdminAuditLogs(
  limit = 100
): Promise<SuperAdminAuditLogRecord[]> {
  if (isSupabaseServerConfigured) {
    const { data, error } = await supabaseServer
      .from('super_admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (!error && Array.isArray(data)) {
      return data.map((row: Record<string, unknown>) => ({
        id: String(row.id),
        actorEmail: String(row.actor_email),
        academyId: row.academy_id ? String(row.academy_id) : null,
        action: String(row.action),
        details: (row.details && typeof row.details === 'object'
          ? row.details
          : {}) as Record<string, unknown>,
        ipAddress: row.ip_address ? String(row.ip_address) : null,
        createdAt: String(row.created_at),
      }));
    }
  }
  const res = await readPrivateJson<SuperAdminAuditLogRecord[]>(AUDIT_JSON_PATH);
  return res.ok && Array.isArray(res.data) ? res.data.slice(0, limit) : [];
}

function mapFeatureFlagsRow(row: Record<string, unknown>): PlanFeatureDefaults {
  return {
    portal_access_enabled: row.portal_access_enabled !== false,
    ai_speaking_coach_enabled: row.ai_speaking_coach_enabled !== false,
    games_library_enabled: row.games_library_enabled !== false,
    parent_portal_enabled: row.parent_portal_enabled !== false,
    online_classes_enabled: row.online_classes_enabled !== false,
    admissions_test_enabled: row.admissions_test_enabled !== false,
    whatsapp_alerts_enabled: row.whatsapp_alerts_enabled !== false,
    ai_crm_enabled: row.ai_crm_enabled !== false,
    fee_collection_enabled: row.fee_collection_enabled !== false,
    recorded_lectures_enabled: row.recorded_lectures_enabled === true,
    shared_pdf_library_enabled: row.shared_pdf_library_enabled !== false,
    pdf_uploader_enabled: row.pdf_uploader_enabled !== false,
    html_game_uploader_enabled: row.html_game_uploader_enabled === true,
    activity_planner_enabled: row.activity_planner_enabled !== false,
  };
}

const FEATURE_FLAGS_CACHE_TTL_MS = 30_000;

const globalForFeatureFlagsCache = globalThis as unknown as {
  __fuzionFeatureFlagsCache?: Map<string, { value: PlanFeatureDefaults; expiresAt: number }>;
  __fuzionFeatureFlagsJsonCache?: {
    data: Record<string, Partial<PlanFeatureDefaults>> | null;
    expiresAt: number;
  } | null;
};

function getFeatureFlagsCache(): Map<string, { value: PlanFeatureDefaults; expiresAt: number }> {
  if (!globalForFeatureFlagsCache.__fuzionFeatureFlagsCache) {
    globalForFeatureFlagsCache.__fuzionFeatureFlagsCache = new Map();
  }
  return globalForFeatureFlagsCache.__fuzionFeatureFlagsCache;
}

function invalidateFeatureFlagsCache(academyId?: string): void {
  if (academyId) {
    getFeatureFlagsCache().delete(academyId);
  } else {
    getFeatureFlagsCache().clear();
  }
  globalForFeatureFlagsCache.__fuzionFeatureFlagsJsonCache = null;
}

async function readFeatureFlagsJsonCached(): Promise<Record<string, Partial<PlanFeatureDefaults>> | null> {
  const cached = globalForFeatureFlagsCache.__fuzionFeatureFlagsJsonCache;
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  const res = await readPrivateJson<Record<string, Partial<PlanFeatureDefaults>>>(
    FEATURE_FLAGS_JSON_PATH
  );
  const data = res.ok && res.data && typeof res.data === 'object' ? res.data : null;
  globalForFeatureFlagsCache.__fuzionFeatureFlagsJsonCache = {
    data,
    expiresAt: Date.now() + FEATURE_FLAGS_CACHE_TTL_MS,
  };
  return data;
}

export async function getAcademyFeatureFlags(
  academyId: string
): Promise<PlanFeatureDefaults> {
  const cleanId = academyId.trim();
  if (!cleanId) return { ...DEFAULT_FEATURES };

  const cache = getFeatureFlagsCache();
  const cached = cache.get(cleanId);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.value };
  }

  if (isSupabaseServerConfigured) {
    const { data, error } = await supabaseServer
      .from('academy_feature_flags')
      .select('*')
      .eq('academy_id', cleanId)
      .maybeSingle();

    if (!error && data) {
      const row = data as Record<string, unknown>;
      const mapped = mapFeatureFlagsRow(row);
      const missingSharedPdf = !('shared_pdf_library_enabled' in row);
      const missingPdfUploader = !('pdf_uploader_enabled' in row);
      const missingHtmlGameUploader = !('html_game_uploader_enabled' in row);
      const missingActivityPlanner = !('activity_planner_enabled' in row);
      if (
        missingSharedPdf ||
        missingPdfUploader ||
        missingHtmlGameUploader ||
        missingActivityPlanner
      ) {
        const jsonMap = await readFeatureFlagsJsonCached();
        const fallback = jsonMap ? jsonMap[cleanId] : undefined;
        if (missingSharedPdf && typeof fallback?.shared_pdf_library_enabled === 'boolean') {
          mapped.shared_pdf_library_enabled = fallback.shared_pdf_library_enabled;
        }
        if (missingPdfUploader && typeof fallback?.pdf_uploader_enabled === 'boolean') {
          mapped.pdf_uploader_enabled = fallback.pdf_uploader_enabled;
        }
        if (
          missingHtmlGameUploader &&
          typeof fallback?.html_game_uploader_enabled === 'boolean'
        ) {
          mapped.html_game_uploader_enabled = fallback.html_game_uploader_enabled;
        }
        if (missingActivityPlanner && typeof fallback?.activity_planner_enabled === 'boolean') {
          mapped.activity_planner_enabled = fallback.activity_planner_enabled;
        }
      }
      cache.set(cleanId, { value: mapped, expiresAt: Date.now() + FEATURE_FLAGS_CACHE_TTL_MS });
      return { ...mapped };
    }

    if (!error && !data) {
      const { data: acad } = await supabaseServer
        .from('academies')
        .select('plan, games_library_enabled, whatsapp_alerts_enabled')
        .eq('id', cleanId)
        .maybeSingle();
      if (acad) {
        const derived: PlanFeatureDefaults = {
          ...DEFAULT_FEATURES,
          games_library_enabled: acad.games_library_enabled !== false,
          whatsapp_alerts_enabled: acad.whatsapp_alerts_enabled !== false,
          recorded_lectures_enabled: acad.plan !== 'starter',
        };
        cache.set(cleanId, { value: derived, expiresAt: Date.now() + FEATURE_FLAGS_CACHE_TTL_MS });
        return { ...derived };
      }
    }

    if (error && !isMissingRelation(error)) {
      console.error('[saasPlatformStore] getAcademyFeatureFlags error:', error.message);
    }
  }

  const jsonMap = await readFeatureFlagsJsonCached();
  if (jsonMap && jsonMap[cleanId]) {
    const merged: PlanFeatureDefaults = { ...DEFAULT_FEATURES, ...jsonMap[cleanId] };
    cache.set(cleanId, { value: merged, expiresAt: Date.now() + FEATURE_FLAGS_CACHE_TTL_MS });
    return { ...merged };
  }
  const fallbackDefault = { ...DEFAULT_FEATURES };
  cache.set(cleanId, { value: fallbackDefault, expiresAt: Date.now() + FEATURE_FLAGS_CACHE_TTL_MS });
  return { ...fallbackDefault };
}

export async function upsertAcademyFeatureFlags(
  academyId: string,
  patch: Partial<PlanFeatureDefaults>
): Promise<PlanFeatureDefaults> {
  const cleanId = academyId.trim();
  const current = await getAcademyFeatureFlags(cleanId);
  const next: PlanFeatureDefaults = {
    portal_access_enabled:
      typeof patch.portal_access_enabled === 'boolean'
        ? patch.portal_access_enabled
        : current.portal_access_enabled,
    ai_speaking_coach_enabled:
      typeof patch.ai_speaking_coach_enabled === 'boolean'
        ? patch.ai_speaking_coach_enabled
        : current.ai_speaking_coach_enabled,
    games_library_enabled:
      typeof patch.games_library_enabled === 'boolean'
        ? patch.games_library_enabled
        : current.games_library_enabled,
    parent_portal_enabled:
      typeof patch.parent_portal_enabled === 'boolean'
        ? patch.parent_portal_enabled
        : current.parent_portal_enabled,
    online_classes_enabled:
      typeof patch.online_classes_enabled === 'boolean'
        ? patch.online_classes_enabled
        : current.online_classes_enabled,
    admissions_test_enabled:
      typeof patch.admissions_test_enabled === 'boolean'
        ? patch.admissions_test_enabled
        : current.admissions_test_enabled,
    whatsapp_alerts_enabled:
      typeof patch.whatsapp_alerts_enabled === 'boolean'
        ? patch.whatsapp_alerts_enabled
        : current.whatsapp_alerts_enabled,
    ai_crm_enabled:
      typeof patch.ai_crm_enabled === 'boolean'
        ? patch.ai_crm_enabled
        : current.ai_crm_enabled,
    fee_collection_enabled:
      typeof patch.fee_collection_enabled === 'boolean'
        ? patch.fee_collection_enabled
        : current.fee_collection_enabled,
    recorded_lectures_enabled:
      typeof patch.recorded_lectures_enabled === 'boolean'
        ? patch.recorded_lectures_enabled
        : current.recorded_lectures_enabled,
    shared_pdf_library_enabled:
      typeof patch.shared_pdf_library_enabled === 'boolean'
        ? patch.shared_pdf_library_enabled
        : current.shared_pdf_library_enabled,
    pdf_uploader_enabled:
      typeof patch.pdf_uploader_enabled === 'boolean'
        ? patch.pdf_uploader_enabled
        : current.pdf_uploader_enabled,
    html_game_uploader_enabled:
      typeof patch.html_game_uploader_enabled === 'boolean'
        ? patch.html_game_uploader_enabled
        : current.html_game_uploader_enabled,
    activity_planner_enabled:
      typeof patch.activity_planner_enabled === 'boolean'
        ? patch.activity_planner_enabled
        : current.activity_planner_enabled,
  };

  if (isSupabaseServerConfigured) {
    const optionalCols: Array<keyof PlanFeatureDefaults> = [
      'activity_planner_enabled',
      'html_game_uploader_enabled',
      'pdf_uploader_enabled',
      'shared_pdf_library_enabled',
    ];
    const isMissingOptionalColError = (
      err: { code?: string; message?: string } | null | undefined
    ) => {
      if (!err) return false;
      const code = (err.code || '').toUpperCase();
      const msg = (err.message || '').toLowerCase();
      return (
        code === '42703' ||
        code === 'PGRST204' ||
        optionalCols.some((col) => msg.includes(col))
      );
    };

    const payload: Record<string, unknown> = {
      academy_id: cleanId,
      ...next,
    };
    let lastError: { code?: string; message?: string } | null = null;
    let isMissingColumnError = false;

    for (let attempt = 0; attempt <= optionalCols.length; attempt++) {
      const { error } = await supabaseServer.from('academy_feature_flags').upsert(payload);
      lastError = error;
      if (!error) break;
      if (!isMissingOptionalColError(error)) break;

      isMissingColumnError = true;
      const msg = (error.message || '').toLowerCase();
      const remaining = optionalCols.filter((col) => col in payload);
      if (remaining.length === 0) break;

      const mentioned = remaining.filter((col) => msg.includes(col));
      const toOmit = mentioned.length > 0 ? mentioned : [remaining[0]];
      for (const col of toOmit) {
        delete payload[col];
      }
    }

    await supabaseServer
      .from('academies')
      .update({
        games_library_enabled: next.games_library_enabled,
        whatsapp_alerts_enabled: next.whatsapp_alerts_enabled,
      })
      .eq('id', cleanId);

    if (!lastError) {
      invalidateFeatureFlagsCache(cleanId);
      return next;
    }
    if (!isMissingColumnError && !isMissingRelation(lastError)) {
      console.error('[saasPlatformStore] upsertAcademyFeatureFlags error:', lastError.message);
    }
  }

  const res = await readPrivateJson<Record<string, PlanFeatureDefaults>>(
    FEATURE_FLAGS_JSON_PATH
  );
  const map = res.ok && res.data && typeof res.data === 'object' ? res.data : {};
  map[cleanId] = next;
  await writePrivateJson(FEATURE_FLAGS_JSON_PATH, map).catch(() => {});
  invalidateFeatureFlagsCache(cleanId);
  return next;
}
