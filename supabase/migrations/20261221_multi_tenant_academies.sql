-- Multi-Tenant White-Label Academies Schema (Phase 1)
-- Safe, idempotent migration: keeps Fuzion Academy as Tenant #1 with zero downtime.

CREATE TABLE IF NOT EXISTS public.academies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  custom_domain TEXT UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT 'Learn English. Speak Confidently. Grow Professionally.',
  founder_name TEXT NOT NULL DEFAULT '',
  owner_email TEXT NOT NULL,
  logo_url TEXT,
  accent_color TEXT NOT NULL DEFAULT 'forest'
    CHECK (accent_color IN ('forest', 'ocean', 'teal', 'ember')),
  primary_hex TEXT NOT NULL DEFAULT '#0F5132',
  location TEXT NOT NULL DEFAULT '',
  helpline TEXT NOT NULL DEFAULT '',
  whatsapp_number TEXT NOT NULL DEFAULT '',
  upi_id TEXT,
  upi_payee TEXT,
  upi_qr_url TEXT,
  google_business_url TEXT,
  google_review_url TEXT,
  currency TEXT NOT NULL DEFAULT 'INR'
    CHECK (currency IN ('INR', 'USD', 'GBP', 'EUR', 'AED')),
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  plan TEXT NOT NULL DEFAULT 'pro'
    CHECK (plan IN ('flagship', 'starter', 'pro', 'whitelabel')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'trial')),
  student_limit INTEGER NOT NULL DEFAULT 200 CHECK (student_limit > 0),
  games_library_enabled BOOLEAN NOT NULL DEFAULT true,
  whatsapp_alerts_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_academies_status ON public.academies (status);
CREATE INDEX IF NOT EXISTS idx_academies_plan ON public.academies (plan);

-- Seed Tenant #1: Fuzion Academy (default owner of all existing rows)
INSERT INTO public.academies (
  id,
  slug,
  name,
  tagline,
  founder_name,
  owner_email,
  logo_url,
  accent_color,
  primary_hex,
  location,
  helpline,
  whatsapp_number,
  upi_id,
  upi_payee,
  upi_qr_url,
  google_business_url,
  google_review_url,
  currency,
  timezone,
  plan,
  status,
  student_limit,
  games_library_enabled,
  whatsapp_alerts_enabled
)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  'fuzion-academy',
  'Fuzion Academy',
  'Learn English. Speak Confidently. Grow Professionally.',
  'Praveen Singh Rawat',
  'admin@fuzionacademy.local',
  '/logo/Icon.svg',
  'forest',
  '#0F5132',
  'Sector-11, Pratap Vihar, Ghaziabad',
  '9582774387',
  '919582774387',
  'praveenthedaddy@ybl',
  'Praveen Singh Rawat',
  '/upi-qr.jpg',
  'https://share.google/iYf9SRsUXTZf9IVwD',
  'https://g.page/r/CWYDz1b1WszHEBM/review',
  'INR',
  'Asia/Kolkata',
  'flagship',
  'active',
  1000,
  true,
  true
)
ON CONFLICT (slug) DO NOTHING;

-- Safely add academy_id FK + B-tree index + backfill on existing LMS tables
DO $$
DECLARE
  v_fuzion_id UUID;
  v_table TEXT;
  v_tables TEXT[] := ARRAY[
    'user_accounts',
    'students',
    'batches',
    'enquiries',
    'online_meetings',
    'teacher_invitations',
    'homework',
    'notifications'
  ];
BEGIN
  SELECT id INTO v_fuzion_id
  FROM public.academies
  WHERE slug = 'fuzion-academy'
  LIMIT 1;

  IF v_fuzion_id IS NULL THEN
    RAISE EXCEPTION 'Seeded fuzion-academy row not found';
  END IF;

  FOREACH v_table IN ARRAY v_tables LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = v_table
    ) THEN
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = v_table
          AND column_name = 'academy_id'
      ) THEN
        EXECUTE format(
          'ALTER TABLE public.%I ADD COLUMN academy_id UUID REFERENCES public.academies(id) ON DELETE RESTRICT',
          v_table
        );
      END IF;

      EXECUTE format(
        'UPDATE public.%I SET academy_id = %L WHERE academy_id IS NULL',
        v_table,
        v_fuzion_id
      );

      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS %I ON public.%I (academy_id)',
        'idx_' || v_table || '_academy_id',
        v_table
      );
    END IF;
  END LOOP;
END $$;

-- Automatically update updated_at on row updates
CREATE OR REPLACE FUNCTION public.set_academies_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_academies_updated_at ON public.academies;
CREATE TRIGGER trg_academies_updated_at
  BEFORE UPDATE ON public.academies
  FOR EACH ROW
  EXECUTE FUNCTION public.set_academies_updated_at();

-- Strict Row Level Security: service_role manages writes; public sees nothing directly
ALTER TABLE public.academies ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.academies FROM anon, authenticated;

DROP POLICY IF EXISTS "academies_service_role_all" ON public.academies;
CREATE POLICY "academies_service_role_all"
  ON public.academies
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
