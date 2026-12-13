-- ============================================================================
-- Fuzion Academy: Phase 1 Security Hardening Migration (2026-12-13)
-- 1. Provisions a dedicated private Storage bucket `fuzion-private-state`
--    (public = false) for internal system JSON registries.
-- 2. Prevents `profiles` self-privilege escalation by scoping authenticated
--    UPDATE strictly to safe non-privileged columns (full_name, avatar_url, phone).
-- 3. Drops any leftover legacy "Public insert/update/delete ..." policies on
--    students and user_accounts.
-- 4. Hardens RLS on speaking_assessments and certificates.
-- 5. Removes PII/account tables (students, user_accounts) from supabase_realtime.
-- ============================================================================

-- 1. Private storage bucket for system state (never public)
INSERT INTO storage.buckets (id, name, public)
VALUES ('fuzion-private-state', 'fuzion-private-state', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- 2. Lock down public.profiles UPDATE to non-privileged columns only
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
    REVOKE UPDATE ON public.profiles FROM anon, authenticated;

    -- Grant column-restricted updates only if those columns exist
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'full_name') THEN
      GRANT UPDATE (full_name) ON public.profiles TO authenticated;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'avatar_url') THEN
      GRANT UPDATE (avatar_url) ON public.profiles TO authenticated;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'phone') THEN
      GRANT UPDATE (phone) ON public.profiles TO authenticated;
    END IF;

    CREATE POLICY "Users can update own safe profile fields"
      ON public.profiles
      FOR UPDATE
      TO authenticated
      USING (auth.uid() = id)
      WITH CHECK (auth.uid() = id);
  END IF;
END $$;

-- 3. Drop legacy public write policies on students & user_accounts
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'students') THEN
    DROP POLICY IF EXISTS "Public read students" ON public.students;
    DROP POLICY IF EXISTS "Public insert students" ON public.students;
    DROP POLICY IF EXISTS "Public update students" ON public.students;
    DROP POLICY IF EXISTS "Public delete students" ON public.students;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_accounts') THEN
    DROP POLICY IF EXISTS "Public read user_accounts" ON public.user_accounts;
    DROP POLICY IF EXISTS "Public insert user_accounts" ON public.user_accounts;
    DROP POLICY IF EXISTS "Public update user_accounts" ON public.user_accounts;
    DROP POLICY IF EXISTS "Public delete user_accounts" ON public.user_accounts;
    -- Never expose password_hash over PostgREST to authenticated JWTs
    DROP POLICY IF EXISTS "Users view own user_account" ON public.user_accounts;
  END IF;
END $$;

-- 4. Enable & lock down RLS on speaking_assessments and certificates
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'speaking_assessments') THEN
    ALTER TABLE public.speaking_assessments ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Public read speaking_assessments" ON public.speaking_assessments;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'speaking_assessments' AND policyname = 'Service role full access speaking_assessments') THEN
      CREATE POLICY "Service role full access speaking_assessments"
        ON public.speaking_assessments FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'certificates') THEN
    ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Public read certificates" ON public.certificates;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'certificates' AND policyname = 'Service role full access certificates') THEN
      CREATE POLICY "Service role full access certificates"
        ON public.certificates FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 5. Remove PII/account tables from unauthenticated supabase_realtime broadcast publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'students') THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.students;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'user_accounts') THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.user_accounts;
  END IF;
END $$;
