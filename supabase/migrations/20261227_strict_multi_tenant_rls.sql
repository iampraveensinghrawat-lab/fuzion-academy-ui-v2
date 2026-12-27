-- ============================================================================
-- Fuzion Academy: Strict Multi-Tenant Row Level Security (RLS) Migration
-- Date: 2026-12-27
--
-- Purpose:
--   1. Ensures `academy_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001'`
--      and B-tree indexes exist on every tenant-scoped table in `public`.
--   2. Backfills `student_profiles`, `teacher_profiles`, and `parent_profiles`
--      `academy_id` from `public.user_accounts.academy_id` via `id` before
--      applying the default tenant UUID to any remaining NULL rows.
--   3. Defines `public.current_user_academy_id()` (SECURITY DEFINER, STABLE,
--      SET search_path = public) to resolve the caller's tenant safely without
--      RLS recursion.
--   4. Enables RLS, removes legacy permissive/unscoped policies for non-
--      service_role roles, and installs strict tenant-isolation policies
--      (SELECT, INSERT, UPDATE, DELETE) for `authenticated` while preserving
--      full `service_role` access for Next.js server routes.
--
-- Idempotent & safe to re-run without errors.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Ensure `public.user_accounts.academy_id` exists, is backfilled, NOT NULL,
--    defaulted to Tenant #1, and indexed before defining the RLS helper.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_default_academy_id CONSTANT UUID := '00000000-0000-4000-8000-000000000001';
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_accounts'
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'user_accounts'
        AND column_name = 'academy_id'
    ) THEN
      EXECUTE 'ALTER TABLE public.user_accounts ADD COLUMN academy_id UUID';
    END IF;

    EXECUTE format(
      'UPDATE public.user_accounts SET academy_id = %L::uuid WHERE academy_id IS NULL',
      v_default_academy_id
    );

    EXECUTE format(
      'ALTER TABLE public.user_accounts ALTER COLUMN academy_id SET DEFAULT %L::uuid',
      v_default_academy_id
    );

    EXECUTE 'ALTER TABLE public.user_accounts ALTER COLUMN academy_id SET NOT NULL';

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_user_accounts_academy_id ON public.user_accounts (academy_id)';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Tenant resolution helper: public.current_user_academy_id()
--    Uses SECURITY DEFINER + SET search_path = public so RLS policies on
--    user_accounts and child tables can call it without recursive RLS loops.
--    Returns NULL when auth.uid() is NULL or has no matching user_accounts row,
--    causing `academy_id = public.current_user_academy_id()` to deny access.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_academy_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ua.academy_id
  FROM public.user_accounts ua
  WHERE ua.id::text = (SELECT auth.uid())::text
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_user_academy_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_academy_id() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Backfill `academy_id` on profile tables from `public.user_accounts` via id
--    (Add column WITHOUT default first so existing multi-tenant rows inherit
--     their true academy_id from user_accounts rather than Tenant #1.)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_default_academy_id CONSTANT UUID := '00000000-0000-4000-8000-000000000001';
  v_profile_table TEXT;
  v_profile_tables TEXT[] := ARRAY[
    'student_profiles',
    'teacher_profiles',
    'parent_profiles'
  ];
  v_has_user_accounts BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_accounts'
  ) INTO v_has_user_accounts;

  FOREACH v_profile_table IN ARRAY v_profile_tables LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = v_profile_table
    ) THEN
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = v_profile_table
          AND column_name = 'academy_id'
      ) THEN
        EXECUTE format(
          'ALTER TABLE public.%I ADD COLUMN academy_id UUID',
          v_profile_table
        );
      END IF;

      -- Sync academy_id from parent user_accounts row via id
      IF v_has_user_accounts THEN
        EXECUTE format(
          'UPDATE public.%I p
           SET academy_id = ua.academy_id
           FROM public.user_accounts ua
           WHERE p.id::text = ua.id::text
             AND ua.academy_id IS NOT NULL
             AND p.academy_id IS DISTINCT FROM ua.academy_id',
          v_profile_table
        );
      END IF;

      -- Fallback for any orphaned rows without a matching user_accounts record
      EXECUTE format(
        'UPDATE public.%I SET academy_id = %L::uuid WHERE academy_id IS NULL',
        v_profile_table,
        v_default_academy_id
      );

      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN academy_id SET DEFAULT %L::uuid',
        v_profile_table,
        v_default_academy_id
      );

      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN academy_id SET NOT NULL',
        v_profile_table
      );

      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS %I ON public.%I (academy_id)',
        'idx_' || v_profile_table || '_academy_id',
        v_profile_table
      );
    END IF;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 4. Ensure `academy_id` (NOT NULL, defaulted, indexed) on all remaining
--    core and conditional tenant-scoped tables in `public`.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_default_academy_id CONSTANT UUID := '00000000-0000-4000-8000-000000000001';
  v_table TEXT;
  v_tables TEXT[] := ARRAY[
    -- Core tenant tables
    'batches',
    'online_meetings',
    'teacher_invitations',
    'user_notification_preferences',
    -- Conditional tenant tables
    'students',
    'teachers',
    'leaderboard',
    'xp_logs',
    'quizzes',
    'notifications',
    'study_materials',
    'attendance',
    'enquiries'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = v_table
    ) THEN
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = v_table
          AND column_name = 'academy_id'
      ) THEN
        EXECUTE format(
          'ALTER TABLE public.%I ADD COLUMN academy_id UUID',
          v_table
        );
      END IF;

      -- If user_notification_preferences has NULL academy_id, backfill via user_id
      IF v_table = 'user_notification_preferences' AND EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'user_accounts'
      ) THEN
        EXECUTE '
          UPDATE public.user_notification_preferences unp
          SET academy_id = ua.academy_id
          FROM public.user_accounts ua
          WHERE unp.user_id::text = ua.id::text
            AND ua.academy_id IS NOT NULL
            AND unp.academy_id IS NULL
        ';
      END IF;

      EXECUTE format(
        'UPDATE public.%I SET academy_id = %L::uuid WHERE academy_id IS NULL',
        v_table,
        v_default_academy_id
      );

      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN academy_id SET DEFAULT %L::uuid',
        v_table,
        v_default_academy_id
      );

      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN academy_id SET NOT NULL',
        v_table
      );

      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS %I ON public.%I (academy_id)',
        'idx_' || v_table || '_academy_id',
        v_table
      );
    END IF;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 5. Enable strict tenant-isolation RLS across all 17 tenant-scoped tables.
--    - Drops any non-service_role policies (eliminating legacy USING (true)
--      or unscoped cross-tenant policies).
--    - Preserves full `service_role` access for Next.js API routes.
--    - Restricts `authenticated` SELECT / INSERT / UPDATE / DELETE strictly
--      to rows matching `academy_id = (SELECT public.current_user_academy_id())`.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_table TEXT;
  v_policy RECORD;
  v_all_tenant_tables TEXT[] := ARRAY[
    -- Core tenant tables
    'user_accounts',
    'student_profiles',
    'teacher_profiles',
    'parent_profiles',
    'batches',
    'online_meetings',
    'teacher_invitations',
    'user_notification_preferences',
    -- Conditional tenant tables
    'students',
    'teachers',
    'leaderboard',
    'xp_logs',
    'quizzes',
    'notifications',
    'study_materials',
    'attendance',
    'enquiries'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_all_tenant_tables LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = v_table
    ) THEN
      -- Enable RLS
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);

      -- Remove any existing non-service_role policies so permissive legacy
      -- policies (e.g. USING (true)) cannot bypass tenant isolation
      FOR v_policy IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = v_table
          AND NOT (roles = ARRAY['service_role']::name[])
      LOOP
        EXECUTE format(
          'DROP POLICY IF EXISTS %I ON public.%I',
          v_policy.policyname,
          v_table
        );
      END LOOP;

      -- 1) Preserve full server access for service_role
      EXECUTE format(
        'DROP POLICY IF EXISTS %I ON public.%I',
        v_table || '_service_role_all',
        v_table
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
        v_table || '_service_role_all',
        v_table
      );

      -- 2) Strict tenant-scoped SELECT for authenticated users
      EXECUTE format(
        'DROP POLICY IF EXISTS %I ON public.%I',
        v_table || '_tenant_select',
        v_table
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (academy_id = (SELECT public.current_user_academy_id()))',
        v_table || '_tenant_select',
        v_table
      );

      -- 3) Strict tenant-scoped INSERT for authenticated users
      EXECUTE format(
        'DROP POLICY IF EXISTS %I ON public.%I',
        v_table || '_tenant_insert',
        v_table
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (academy_id = (SELECT public.current_user_academy_id()))',
        v_table || '_tenant_insert',
        v_table
      );

      -- 4) Strict tenant-scoped UPDATE for authenticated users
      EXECUTE format(
        'DROP POLICY IF EXISTS %I ON public.%I',
        v_table || '_tenant_update',
        v_table
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (academy_id = (SELECT public.current_user_academy_id())) WITH CHECK (academy_id = (SELECT public.current_user_academy_id()))',
        v_table || '_tenant_update',
        v_table
      );

      -- 5) Strict tenant-scoped DELETE for authenticated users
      EXECUTE format(
        'DROP POLICY IF EXISTS %I ON public.%I',
        v_table || '_tenant_delete',
        v_table
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (academy_id = (SELECT public.current_user_academy_id()))',
        v_table || '_tenant_delete',
        v_table
      );
    END IF;
  END LOOP;
END $$;
