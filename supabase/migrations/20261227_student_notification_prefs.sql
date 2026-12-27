-- Additive, idempotent migration: Student notification preferences table
-- Persists per-user notification toggles scoped by academy_id with RLS enabled.

CREATE TABLE IF NOT EXISTS public.user_notification_preferences (
  user_id UUID PRIMARY KEY,
  academy_id UUID NOT NULL,
  daily_practice_reminders BOOLEAN NOT NULL DEFAULT true,
  homework_quiz_alerts BOOLEAN NOT NULL DEFAULT true,
  live_class_reminders BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_notification_preferences_academy_id
  ON public.user_notification_preferences (academy_id);

ALTER TABLE public.user_notification_preferences ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_notification_preferences'
      AND policyname = 'user_notification_preferences_own_select'
  ) THEN
    CREATE POLICY user_notification_preferences_own_select
      ON public.user_notification_preferences
      FOR SELECT
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_notification_preferences'
      AND policyname = 'user_notification_preferences_own_insert'
  ) THEN
    CREATE POLICY user_notification_preferences_own_insert
      ON public.user_notification_preferences
      FOR INSERT
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_notification_preferences'
      AND policyname = 'user_notification_preferences_own_update'
  ) THEN
    CREATE POLICY user_notification_preferences_own_update
      ON public.user_notification_preferences
      FOR UPDATE
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
