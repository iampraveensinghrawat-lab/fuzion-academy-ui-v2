-- ============================================================================
-- Fuzion Academy: Students Table, Unique Email Constraint, Cleanup & Realtime
-- ============================================================================

-- 1. Ensure students table exists with status column
CREATE TABLE IF NOT EXISTS public.students (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  mobile TEXT,
  batch TEXT DEFAULT 'B1-Evening',
  cefr_level TEXT DEFAULT 'B1 Intermediate',
  xp INTEGER DEFAULT 200,
  attendance_rate INTEGER DEFAULT 100,
  status TEXT DEFAULT 'Active',
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Active';

-- 2. Cleanup existing duplicate rows (keeps 1 valid record per normalized email & name)
DELETE FROM public.students a
USING public.students b
WHERE a.ctid > b.ctid
  AND (
    LOWER(TRIM(a.email)) = LOWER(TRIM(b.email))
    OR (
      LOWER(TRIM(a.name)) IN ('rahul sharma', 'priya singh')
      AND LOWER(TRIM(a.name)) = LOWER(TRIM(b.name))
    )
  );

-- 3. Enforce strict 1 Email = 1 User unique constraint (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS students_email_unique_idx
  ON public.students (LOWER(email));

-- 4. Enable Row Level Security & policies (all access restricted to service_role)
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read students" ON public.students;
DROP POLICY IF EXISTS "Public insert students" ON public.students;
DROP POLICY IF EXISTS "Public update students" ON public.students;
DROP POLICY IF EXISTS "Public delete students" ON public.students;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'students' AND policyname = 'Service role read students') THEN
    CREATE POLICY "Service role read students" ON public.students FOR SELECT TO service_role USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'students' AND policyname = 'Service role insert students') THEN
    CREATE POLICY "Service role insert students" ON public.students FOR INSERT TO service_role WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'students' AND policyname = 'Service role update students') THEN
    CREATE POLICY "Service role update students" ON public.students FOR UPDATE TO service_role USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'students' AND policyname = 'Service role delete students') THEN
    CREATE POLICY "Service role delete students" ON public.students FOR DELETE TO service_role USING (true);
  END IF;
END $$;

-- 5. Enable Supabase Realtime for live cross-device updates & deletions
ALTER PUBLICATION supabase_realtime ADD TABLE public.students;

-- 6. Central user_accounts table for Admin Portal (all roles: student, teacher, parent, admin)
CREATE TABLE IF NOT EXISTS public.user_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  mobile TEXT,
  role TEXT DEFAULT 'student',
  status TEXT DEFAULT 'active',
  student_code TEXT,
  batch TEXT,
  cefr_level TEXT,
  qualification TEXT,
  experience_years TEXT,
  specialisation TEXT,
  invitation_code_used TEXT,
  created_date TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS user_accounts_email_unique_idx
  ON public.user_accounts (LOWER(email));

ALTER TABLE public.user_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read user_accounts" ON public.user_accounts;
DROP POLICY IF EXISTS "Public insert user_accounts" ON public.user_accounts;
DROP POLICY IF EXISTS "Public update user_accounts" ON public.user_accounts;
DROP POLICY IF EXISTS "Public delete user_accounts" ON public.user_accounts;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'user_accounts' AND policyname = 'Service role read user_accounts') THEN
    CREATE POLICY "Service role read user_accounts" ON public.user_accounts FOR SELECT TO service_role USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'user_accounts' AND policyname = 'Service role insert user_accounts') THEN
    CREATE POLICY "Service role insert user_accounts" ON public.user_accounts FOR INSERT TO service_role WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'user_accounts' AND policyname = 'Service role update user_accounts') THEN
    CREATE POLICY "Service role update user_accounts" ON public.user_accounts FOR UPDATE TO service_role USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'user_accounts' AND policyname = 'Service role delete user_accounts') THEN
    CREATE POLICY "Service role delete user_accounts" ON public.user_accounts FOR DELETE TO service_role USING (true);
  END IF;
END $$;

ALTER PUBLICATION supabase_realtime ADD TABLE public.user_accounts;
