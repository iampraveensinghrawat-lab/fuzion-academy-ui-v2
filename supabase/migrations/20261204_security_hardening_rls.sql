-- ============================================================================
-- Fuzion Academy: Security Hardening RLS Migration
-- Tightens overly permissive SELECT USING (true) policies on students,
-- user_accounts, and profiles, and enables RLS with restrictive policies on
-- all application and authentication tables.
-- ============================================================================

-- 1. public.students: remove public SELECT USING (true), restrict to service_role
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'students') THEN
    ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Public read students" ON public.students;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'students' AND policyname = 'Service role read students') THEN
      CREATE POLICY "Service role read students" ON public.students FOR SELECT TO service_role USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'students' AND policyname = 'Service role insert students') THEN
      CREATE POLICY "Service role insert students" ON public.students FOR INSERT TO service_role WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'students' AND policyname = 'Service role update students') THEN
      CREATE POLICY "Service role update students" ON public.students FOR UPDATE TO service_role USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'students' AND policyname = 'Service role delete students') THEN
      CREATE POLICY "Service role delete students" ON public.students FOR DELETE TO service_role USING (true);
    END IF;
  END IF;
END $$;

-- 2. public.user_accounts: remove public SELECT USING (true), restrict to service_role (and own user if authenticated)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_accounts') THEN
    ALTER TABLE public.user_accounts ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Public read user_accounts" ON public.user_accounts;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_accounts' AND policyname = 'Service role read user_accounts') THEN
      CREATE POLICY "Service role read user_accounts" ON public.user_accounts FOR SELECT TO service_role USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_accounts' AND policyname = 'Users view own user_account') THEN
      CREATE POLICY "Users view own user_account" ON public.user_accounts FOR SELECT TO authenticated USING (auth.uid()::text = id::text);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_accounts' AND policyname = 'Service role insert user_accounts') THEN
      CREATE POLICY "Service role insert user_accounts" ON public.user_accounts FOR INSERT TO service_role WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_accounts' AND policyname = 'Service role update user_accounts') THEN
      CREATE POLICY "Service role update user_accounts" ON public.user_accounts FOR UPDATE TO service_role USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_accounts' AND policyname = 'Service role delete user_accounts') THEN
      CREATE POLICY "Service role delete user_accounts" ON public.user_accounts FOR DELETE TO service_role USING (true);
    END IF;
  END IF;
END $$;

-- 3. public.profiles: remove public SELECT USING (true), restrict to auth.uid() = id and service_role
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Users view own profile') THEN
      CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Users can update own profile') THEN
      CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Service role full access profiles') THEN
      CREATE POLICY "Service role full access profiles" ON public.profiles FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 4. public.batches
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'batches') THEN
    ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'batches' AND policyname = 'Authenticated users view batches') THEN
      CREATE POLICY "Authenticated users view batches" ON public.batches FOR SELECT TO authenticated USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'batches' AND policyname = 'Service role full access batches') THEN
      CREATE POLICY "Service role full access batches" ON public.batches FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 5. public.games
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'games') THEN
    ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'games' AND policyname = 'Authenticated users view published games') THEN
      CREATE POLICY "Authenticated users view published games" ON public.games FOR SELECT TO authenticated USING (is_published = true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'games' AND policyname = 'Service role full access games') THEN
      CREATE POLICY "Service role full access games" ON public.games FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 6. public.game_attempts
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'game_attempts') THEN
    ALTER TABLE public.game_attempts ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'game_attempts' AND policyname = 'Users view own game attempts') THEN
      CREATE POLICY "Users view own game attempts" ON public.game_attempts FOR SELECT USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'game_attempts' AND policyname = 'Users insert own game attempts') THEN
      CREATE POLICY "Users insert own game attempts" ON public.game_attempts FOR INSERT WITH CHECK (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'game_attempts' AND policyname = 'Service role full access game attempts') THEN
      CREATE POLICY "Service role full access game attempts" ON public.game_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 7. public.study_materials
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'study_materials') THEN
    ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'study_materials' AND policyname = 'Authenticated users view study materials') THEN
      CREATE POLICY "Authenticated users view study materials" ON public.study_materials FOR SELECT TO authenticated USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'study_materials' AND policyname = 'Service role full access study materials') THEN
      CREATE POLICY "Service role full access study materials" ON public.study_materials FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 8. public.quizzes
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'quizzes') THEN
    ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'quizzes' AND policyname = 'Authenticated users view quizzes') THEN
      CREATE POLICY "Authenticated users view quizzes" ON public.quizzes FOR SELECT TO authenticated USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'quizzes' AND policyname = 'Service role full access quizzes') THEN
      CREATE POLICY "Service role full access quizzes" ON public.quizzes FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 9. public.quiz_attempts
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'quiz_attempts') THEN
    ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'quiz_attempts' AND policyname = 'Users view own quiz attempts') THEN
      CREATE POLICY "Users view own quiz attempts" ON public.quiz_attempts FOR SELECT USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'quiz_attempts' AND policyname = 'Users insert own quiz attempts') THEN
      CREATE POLICY "Users insert own quiz attempts" ON public.quiz_attempts FOR INSERT WITH CHECK (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'quiz_attempts' AND policyname = 'Service role full access quiz attempts') THEN
      CREATE POLICY "Service role full access quiz attempts" ON public.quiz_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 10. public.assignments
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'assignments') THEN
    ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'assignments' AND policyname = 'Authenticated users view assignments') THEN
      CREATE POLICY "Authenticated users view assignments" ON public.assignments FOR SELECT TO authenticated USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'assignments' AND policyname = 'Service role full access assignments') THEN
      CREATE POLICY "Service role full access assignments" ON public.assignments FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 11. public.attendance
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'attendance') THEN
    ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'attendance' AND policyname = 'Users view own attendance') THEN
      CREATE POLICY "Users view own attendance" ON public.attendance FOR SELECT USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'attendance' AND policyname = 'Service role full access attendance') THEN
      CREATE POLICY "Service role full access attendance" ON public.attendance FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 12. public.student_profiles
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'student_profiles') THEN
    ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'student_profiles' AND policyname = 'Students view own student_profile') THEN
      CREATE POLICY "Students view own student_profile" ON public.student_profiles FOR SELECT USING (auth.uid() = id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'student_profiles' AND policyname = 'Service role full access student_profiles') THEN
      CREATE POLICY "Service role full access student_profiles" ON public.student_profiles FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 13. public.teacher_profiles
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'teacher_profiles') THEN
    ALTER TABLE public.teacher_profiles ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'teacher_profiles' AND policyname = 'Teachers view own teacher_profile') THEN
      CREATE POLICY "Teachers view own teacher_profile" ON public.teacher_profiles FOR SELECT USING (auth.uid() = id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'teacher_profiles' AND policyname = 'Service role full access teacher_profiles') THEN
      CREATE POLICY "Service role full access teacher_profiles" ON public.teacher_profiles FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 14. public.parent_profiles
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'parent_profiles') THEN
    ALTER TABLE public.parent_profiles ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'parent_profiles' AND policyname = 'Parents view own parent_profile') THEN
      CREATE POLICY "Parents view own parent_profile" ON public.parent_profiles FOR SELECT USING (auth.uid() = id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'parent_profiles' AND policyname = 'Service role full access parent_profiles') THEN
      CREATE POLICY "Service role full access parent_profiles" ON public.parent_profiles FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 15. public.parent_student_links
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'parent_student_links') THEN
    ALTER TABLE public.parent_student_links ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'parent_student_links' AND policyname = 'Users view own parent_student_links') THEN
      CREATE POLICY "Users view own parent_student_links" ON public.parent_student_links FOR SELECT USING (auth.uid() = parent_id OR auth.uid() = student_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'parent_student_links' AND policyname = 'Service role full access parent_student_links') THEN
      CREATE POLICY "Service role full access parent_student_links" ON public.parent_student_links FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

-- 16. Sensitive auth/audit tables: service_role only
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'teacher_invitations') THEN
    ALTER TABLE public.teacher_invitations ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'teacher_invitations' AND policyname = 'Service role full access teacher_invitations') THEN
      CREATE POLICY "Service role full access teacher_invitations" ON public.teacher_invitations FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'password_reset_tokens') THEN
    ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'password_reset_tokens' AND policyname = 'Service role full access password_reset_tokens') THEN
      CREATE POLICY "Service role full access password_reset_tokens" ON public.password_reset_tokens FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'auth_audit_logs') THEN
    ALTER TABLE public.auth_audit_logs ENABLE ROW LEVEL SECURITY;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'auth_audit_logs' AND policyname = 'Service role full access auth_audit_logs') THEN
      CREATE POLICY "Service role full access auth_audit_logs" ON public.auth_audit_logs FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;
