-- Additive migration: persist dynamic academy-prefixed teacher ID codes (e.g. WA-TCH_101)
-- Safe and idempotent: leaves existing student_code and teacher_profiles rows untouched.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'teacher_profiles'
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'teacher_profiles'
        AND column_name = 'teacher_code'
    ) THEN
      ALTER TABLE public.teacher_profiles
        ADD COLUMN teacher_code TEXT;
    END IF;

    CREATE INDEX IF NOT EXISTS idx_teacher_profiles_teacher_code
      ON public.teacher_profiles (teacher_code)
      WHERE teacher_code IS NOT NULL;
  END IF;
END $$;
