-- SaaS v2 Control Panel — Additive Migration (Phase 1)
-- Safe & idempotent: preserves public.academies and all existing tenant data with zero downtime.

-- 1. Custom Subscription Plans
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  monthly_price_inr INTEGER NOT NULL DEFAULT 0 CHECK (monthly_price_inr >= 0),
  yearly_price_inr INTEGER NOT NULL DEFAULT 0 CHECK (yearly_price_inr >= 0),
  max_students INTEGER NOT NULL DEFAULT 200 CHECK (max_students > 0),
  max_teachers INTEGER NOT NULL DEFAULT 10 CHECK (max_teachers > 0),
  default_features JSONB NOT NULL DEFAULT '{
    "portal_access_enabled": true,
    "ai_speaking_coach_enabled": true,
    "games_library_enabled": true,
    "parent_portal_enabled": true,
    "online_classes_enabled": true,
    "admissions_test_enabled": true,
    "whatsapp_alerts_enabled": true,
    "ai_crm_enabled": true
  }'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_plans_active ON public.subscription_plans (is_active, sort_order);

-- Seed 4 default plans matching existing academies.plan enum values
INSERT INTO public.subscription_plans (code, name, monthly_price_inr, yearly_price_inr, max_students, max_teachers, default_features, sort_order)
VALUES
  (
    'flagship',
    'Flagship',
    0,
    0,
    1000,
    50,
    '{"portal_access_enabled":true,"ai_speaking_coach_enabled":true,"games_library_enabled":true,"parent_portal_enabled":true,"online_classes_enabled":true,"admissions_test_enabled":true,"whatsapp_alerts_enabled":true,"ai_crm_enabled":true}'::jsonb,
    1
  ),
  (
    'starter',
    'Starter',
    1499,
    14990,
    100,
    5,
    '{"portal_access_enabled":true,"ai_speaking_coach_enabled":false,"games_library_enabled":false,"parent_portal_enabled":true,"online_classes_enabled":true,"admissions_test_enabled":true,"whatsapp_alerts_enabled":true,"ai_crm_enabled":false}'::jsonb,
    2
  ),
  (
    'pro',
    'Pro Plan',
    2999,
    29990,
    300,
    15,
    '{"portal_access_enabled":true,"ai_speaking_coach_enabled":true,"games_library_enabled":true,"parent_portal_enabled":true,"online_classes_enabled":true,"admissions_test_enabled":true,"whatsapp_alerts_enabled":true,"ai_crm_enabled":true}'::jsonb,
    3
  ),
  (
    'whitelabel',
    'White-Label',
    5999,
    59990,
    1000,
    40,
    '{"portal_access_enabled":true,"ai_speaking_coach_enabled":true,"games_library_enabled":true,"parent_portal_enabled":true,"online_classes_enabled":true,"admissions_test_enabled":true,"whatsapp_alerts_enabled":true,"ai_crm_enabled":true}'::jsonb,
    4
  )
ON CONFLICT (code) DO NOTHING;

-- 2. Additive extensions to existing public.academies
ALTER TABLE public.academies
  ADD COLUMN IF NOT EXISTS plan_id UUID REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS teacher_limit INTEGER NOT NULL DEFAULT 10 CHECK (teacher_limit > 0),
  ADD COLUMN IF NOT EXISTS secondary_hex TEXT NOT NULL DEFAULT '#082F1E',
  ADD COLUMN IF NOT EXISTS text_hex TEXT NOT NULL DEFAULT '#141816',
  ADD COLUMN IF NOT EXISTS can_edit_branding BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS subscription_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS grace_period_days INTEGER NOT NULL DEFAULT 5 CHECK (grace_period_days >= 0),
  ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_academies_deleted_at ON public.academies (deleted_at);
CREATE INDEX IF NOT EXISTS idx_academies_plan_id ON public.academies (plan_id);

-- Backfill plan_id from subscription_plans matching existing academies.plan code
UPDATE public.academies a
SET plan_id = sp.id
FROM public.subscription_plans sp
WHERE a.plan_id IS NULL AND a.plan = sp.code;

-- 3. Granular Master Feature Flags (1:1 with academies)
CREATE TABLE IF NOT EXISTS public.academy_feature_flags (
  academy_id UUID PRIMARY KEY REFERENCES public.academies(id) ON DELETE CASCADE,
  portal_access_enabled BOOLEAN NOT NULL DEFAULT true,
  ai_speaking_coach_enabled BOOLEAN NOT NULL DEFAULT true,
  games_library_enabled BOOLEAN NOT NULL DEFAULT true,
  parent_portal_enabled BOOLEAN NOT NULL DEFAULT true,
  online_classes_enabled BOOLEAN NOT NULL DEFAULT true,
  admissions_test_enabled BOOLEAN NOT NULL DEFAULT true,
  whatsapp_alerts_enabled BOOLEAN NOT NULL DEFAULT true,
  ai_crm_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Backfill feature flags for all existing academies
INSERT INTO public.academy_feature_flags (academy_id, games_library_enabled, whatsapp_alerts_enabled)
SELECT id, games_library_enabled, whatsapp_alerts_enabled
FROM public.academies
ON CONFLICT (academy_id) DO NOTHING;

-- 4. Platform Billing & Global Broadcast Settings (Singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  platform_name TEXT NOT NULL DEFAULT 'Fuzion SaaS',
  billing_upi_id TEXT,
  billing_upi_payee TEXT,
  billing_upi_qr_url TEXT,
  support_whatsapp TEXT,
  broadcast_active BOOLEAN NOT NULL DEFAULT false,
  broadcast_message TEXT,
  broadcast_tone TEXT NOT NULL DEFAULT 'info' CHECK (broadcast_tone IN ('info', 'success', 'warning')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_settings (
  id,
  platform_name,
  billing_upi_id,
  billing_upi_payee,
  billing_upi_qr_url,
  support_whatsapp
)
VALUES (
  1,
  'Fuzion SaaS',
  'praveenthedaddy@ybl',
  'Praveen Singh Rawat',
  '/upi-qr.jpg',
  '919582774387'
)
ON CONFLICT (id) DO NOTHING;

-- 5. SaaS Subscription Payment Ledger
CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id UUID NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  amount_inr INTEGER NOT NULL CHECK (amount_inr >= 0),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'quarterly', 'yearly', 'custom')),
  upi_reference TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  period_end TIMESTAMPTZ NOT NULL,
  recorded_by TEXT NOT NULL,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_sub_payments_academy ON public.subscription_payments (academy_id, paid_at DESC);

-- 6. Immutable Super Admin Audit Log
CREATE TABLE IF NOT EXISTS public.super_admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_email TEXT NOT NULL,
  academy_id UUID REFERENCES public.academies(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sa_audit_created ON public.super_admin_audit_logs (created_at DESC);

-- Updated-at trigger helper reuse
CREATE OR REPLACE FUNCTION public.set_saas_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_subscription_plans_updated_at ON public.subscription_plans;
CREATE TRIGGER trg_subscription_plans_updated_at
  BEFORE UPDATE ON public.subscription_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_saas_updated_at();

DROP TRIGGER IF EXISTS trg_academy_feature_flags_updated_at ON public.academy_feature_flags;
CREATE TRIGGER trg_academy_feature_flags_updated_at
  BEFORE UPDATE ON public.academy_feature_flags
  FOR EACH ROW EXECUTE FUNCTION public.set_saas_updated_at();

DROP TRIGGER IF EXISTS trg_platform_settings_updated_at ON public.platform_settings;
CREATE TRIGGER trg_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_saas_updated_at();

-- Strict Row Level Security on all 5 new tables (service_role only; zero anon/authenticated exposure)
DO $$
DECLARE
  v_table TEXT;
  v_tables TEXT[] := ARRAY[
    'subscription_plans',
    'academy_feature_flags',
    'platform_settings',
    'subscription_payments',
    'super_admin_audit_logs'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', v_table);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_table || '_service_role_all', v_table);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
      v_table || '_service_role_all',
      v_table
    );
  END LOOP;
END $$;
