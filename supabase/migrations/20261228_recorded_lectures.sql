-- Multi-Tenant Recorded Video Lectures Library (YouTube Unlisted & Google Drive only)
-- Includes Super Admin feature flag gating (recorded_lectures_enabled) and strict academy_id RLS.

-- 1. Add Super Admin toggle to academy_feature_flags
ALTER TABLE IF EXISTS public.academy_feature_flags
  ADD COLUMN IF NOT EXISTS recorded_lectures_enabled boolean NOT NULL DEFAULT false;

UPDATE public.academy_feature_flags aff
SET recorded_lectures_enabled = true
FROM public.academies a
WHERE aff.academy_id = a.id
  AND a.plan IN ('flagship', 'pro', 'whitelabel');

-- 2. Helper: check if authenticated user is academy staff (admin, owner, or teacher)
CREATE OR REPLACE FUNCTION public.current_user_is_academy_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_accounts ua
    WHERE ua.id::text = (SELECT auth.uid())::text
      AND LOWER(COALESCE(ua.role::text, '')) IN ('admin', 'owner', 'teacher')
  );
$$;

-- 3. recorded_lectures table
CREATE TABLE IF NOT EXISTS public.recorded_lectures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  batch_id text NOT NULL,
  title text NOT NULL,
  description text,
  class_date date NOT NULL,
  provider text NOT NULL CHECK (provider IN ('youtube', 'gdrive')),
  raw_url text NOT NULL,
  video_id text NOT NULL,
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes > 0),
  notes_url text,
  is_published boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recorded_lectures_academy_batch_date
  ON public.recorded_lectures(academy_id, batch_id, class_date DESC);
CREATE INDEX IF NOT EXISTS idx_recorded_lectures_academy_pub_exp
  ON public.recorded_lectures(academy_id, is_published, expires_at);

-- 4. lecture_watch_logs table
CREATE TABLE IF NOT EXISTS public.lecture_watch_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  lecture_id uuid NOT NULL REFERENCES public.recorded_lectures(id) ON DELETE CASCADE,
  student_id text NOT NULL,
  watched boolean NOT NULL DEFAULT false,
  last_watched_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lecture_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_lecture_watch_logs_academy_lecture
  ON public.lecture_watch_logs(academy_id, lecture_id);
CREATE INDEX IF NOT EXISTS idx_lecture_watch_logs_academy_student
  ON public.lecture_watch_logs(academy_id, student_id);

-- 5. Enable Row-Level Security (RLS)
ALTER TABLE public.recorded_lectures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lecture_watch_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Staff full CRUD on recorded_lectures within their academy
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'recorded_lectures' AND policyname = 'staff_all_recorded_lectures'
  ) THEN
    CREATE POLICY staff_all_recorded_lectures ON public.recorded_lectures
      FOR ALL TO authenticated
      USING (
        academy_id = public.current_user_academy_id()
        AND public.current_user_is_academy_staff()
      )
      WITH CHECK (
        academy_id = public.current_user_academy_id()
        AND public.current_user_is_academy_staff()
      );
  END IF;

  -- Students SELECT only published, non-expired recordings for their academy & batch
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'recorded_lectures' AND policyname = 'student_select_recorded_lectures'
  ) THEN
    CREATE POLICY student_select_recorded_lectures ON public.recorded_lectures
      FOR SELECT TO authenticated
      USING (
        academy_id = public.current_user_academy_id()
        AND is_published = true
        AND (expires_at IS NULL OR expires_at > now())
        AND EXISTS (
          SELECT 1
          FROM public.student_profiles sp
          WHERE sp.id::text = (SELECT auth.uid())::text
            AND sp.academy_id = public.recorded_lectures.academy_id
            AND LOWER(COALESCE(sp.batch, '')) = LOWER(public.recorded_lectures.batch_id)
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'recorded_lectures' AND policyname = 'service_role_all_recorded_lectures'
  ) THEN
    CREATE POLICY service_role_all_recorded_lectures ON public.recorded_lectures
      FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;

  -- Staff SELECT on lecture_watch_logs within their academy
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'lecture_watch_logs' AND policyname = 'staff_select_lecture_watch_logs'
  ) THEN
    CREATE POLICY staff_select_lecture_watch_logs ON public.lecture_watch_logs
      FOR SELECT TO authenticated
      USING (
        academy_id = public.current_user_academy_id()
        AND public.current_user_is_academy_staff()
      );
  END IF;

  -- Students SELECT/INSERT/UPDATE own lecture_watch_logs within their academy
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'lecture_watch_logs' AND policyname = 'student_own_select_watch_logs'
  ) THEN
    CREATE POLICY student_own_select_watch_logs ON public.lecture_watch_logs
      FOR SELECT TO authenticated
      USING (
        academy_id = public.current_user_academy_id()
        AND student_id = (SELECT auth.uid())::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'lecture_watch_logs' AND policyname = 'student_own_insert_watch_logs'
  ) THEN
    CREATE POLICY student_own_insert_watch_logs ON public.lecture_watch_logs
      FOR INSERT TO authenticated
      WITH CHECK (
        academy_id = public.current_user_academy_id()
        AND student_id = (SELECT auth.uid())::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'lecture_watch_logs' AND policyname = 'student_own_update_watch_logs'
  ) THEN
    CREATE POLICY student_own_update_watch_logs ON public.lecture_watch_logs
      FOR UPDATE TO authenticated
      USING (
        academy_id = public.current_user_academy_id()
        AND student_id = (SELECT auth.uid())::text
      )
      WITH CHECK (
        academy_id = public.current_user_academy_id()
        AND student_id = (SELECT auth.uid())::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'lecture_watch_logs' AND policyname = 'service_role_all_lecture_watch_logs'
  ) THEN
    CREATE POLICY service_role_all_lecture_watch_logs ON public.lecture_watch_logs
      FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;
END $$;
