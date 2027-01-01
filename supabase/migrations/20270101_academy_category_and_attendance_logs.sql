-- Add academy_category column to public.academies ('english' vs 'general')
ALTER TABLE public.academies
  ADD COLUMN IF NOT EXISTS academy_category text NOT NULL DEFAULT 'english';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'academies_academy_category_check'
  ) THEN
    ALTER TABLE public.academies
      ADD CONSTRAINT academies_academy_category_check
      CHECK (academy_category IN ('english', 'general'));
  END IF;
END $$;

-- Genuine per-day student attendance logs (replaces fake starting percentages)
CREATE TABLE IF NOT EXISTS public.student_attendance_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  student_id text NOT NULL,
  student_code text,
  student_email text,
  attendance_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('present', 'absent', 'late')),
  marked_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (academy_id, student_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_student_attendance_logs_lookup
  ON public.student_attendance_logs (academy_id, student_id, attendance_date DESC);

CREATE INDEX IF NOT EXISTS idx_student_attendance_logs_code
  ON public.student_attendance_logs (academy_id, student_code, attendance_date DESC);

ALTER TABLE public.student_attendance_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "attendance_service_role_all" ON public.student_attendance_logs;
CREATE POLICY "attendance_service_role_all"
  ON public.student_attendance_logs
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
