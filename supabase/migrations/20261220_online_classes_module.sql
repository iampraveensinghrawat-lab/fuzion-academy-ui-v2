-- ============================================================================
-- Fuzion Academy: Online Classes Module Schema & RLS Migration (2026-12-20)
-- Tables:
--   1. public.teacher_integrations   (OAuth 2.0 encrypted tokens & sync metadata)
--   2. public.online_meetings        (Google Meet / Zoom classes; host_url encrypted & isolated)
--   3. public.meeting_participants   (Targeted student & batch sharing assignments)
--
-- Security Model:
--   * teacher_id / student_id use TEXT so both UUID user_accounts IDs and
--     legacy synced IDs (e.g. 'usr-student-rahul') work without cast errors.
--   * OAuth access_token_enc, refresh_token_enc, and host_url are AES-256-GCM
--     encrypted at rest by the Next.js server before insertion.
--   * Strict RLS is enabled on all 3 tables. PUBLIC and anon have NO access.
--   * authenticated role has column-level SELECT on online_meetings that
--     explicitly OMITS host_url so students can never read host/start links
--     even if querying PostgREST directly.
--   * App API routes run with service_role after HMAC fa_session verification.
-- ============================================================================

-- 0. Updated-at trigger helper (idempotent)
CREATE OR REPLACE FUNCTION public.set_online_classes_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 1. Teacher OAuth Integrations (Google Calendar / Zoom)
CREATE TABLE IF NOT EXISTS public.teacher_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id TEXT NOT NULL,
  teacher_email TEXT NOT NULL,
  teacher_name TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL CHECK (provider IN ('google_meet', 'zoom')),
  provider_account_id TEXT,
  provider_email TEXT,
  access_token_enc TEXT NOT NULL,
  refresh_token_enc TEXT,
  token_expires_at TIMESTAMPTZ,
  scopes TEXT,
  webhook_channel_id TEXT,
  webhook_resource_id TEXT,
  webhook_expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'expired', 'disconnected')),
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (teacher_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_teacher_integrations_teacher_id
  ON public.teacher_integrations (teacher_id);

CREATE INDEX IF NOT EXISTS idx_teacher_integrations_provider_account
  ON public.teacher_integrations (provider, provider_account_id);

CREATE INDEX IF NOT EXISTS idx_teacher_integrations_webhook_channel
  ON public.teacher_integrations (webhook_channel_id);

DROP TRIGGER IF EXISTS trg_teacher_integrations_updated_at ON public.teacher_integrations;
CREATE TRIGGER trg_teacher_integrations_updated_at
  BEFORE UPDATE ON public.teacher_integrations
  FOR EACH ROW EXECUTE FUNCTION public.set_online_classes_updated_at();

-- 2. Online Meetings (Synced & Manual Google Meet / Zoom Classes)
CREATE TABLE IF NOT EXISTS public.online_meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id TEXT NOT NULL,
  teacher_email TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('google_meet', 'zoom')),
  external_meeting_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0 AND duration_minutes <= 1440),
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  join_url TEXT NOT NULL,
  host_url TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'ended', 'cancelled')),
  source TEXT NOT NULL DEFAULT 'oauth_sync' CHECK (source IN ('oauth_sync', 'manual', 'webhook')),
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (teacher_id, provider, external_meeting_id)
);

CREATE INDEX IF NOT EXISTS idx_online_meetings_teacher_start
  ON public.online_meetings (teacher_id, start_time);

CREATE INDEX IF NOT EXISTS idx_online_meetings_start_time
  ON public.online_meetings (start_time);

CREATE INDEX IF NOT EXISTS idx_online_meetings_provider_ext
  ON public.online_meetings (provider, external_meeting_id);

DROP TRIGGER IF EXISTS trg_online_meetings_updated_at ON public.online_meetings;
CREATE TRIGGER trg_online_meetings_updated_at
  BEFORE UPDATE ON public.online_meetings
  FOR EACH ROW EXECUTE FUNCTION public.set_online_classes_updated_at();

-- 3. Meeting Participants (Targeted Batch & Individual Student Sharing)
CREATE TABLE IF NOT EXISTS public.meeting_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES public.online_meetings(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('student', 'batch')),
  student_id TEXT,
  student_email TEXT,
  student_code TEXT,
  student_name TEXT,
  batch_name TEXT,
  assigned_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (target_type = 'student' AND (student_id IS NOT NULL OR student_email IS NOT NULL OR student_code IS NOT NULL))
    OR (target_type = 'batch' AND batch_name IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_meeting_participants_meeting_id
  ON public.meeting_participants (meeting_id);

CREATE INDEX IF NOT EXISTS idx_meeting_participants_student_id
  ON public.meeting_participants (student_id);

CREATE INDEX IF NOT EXISTS idx_meeting_participants_student_email_lower
  ON public.meeting_participants (lower(student_email));

CREATE INDEX IF NOT EXISTS idx_meeting_participants_batch_name_lower
  ON public.meeting_participants (lower(batch_name));

-- ============================================================================
-- Row Level Security (RLS) & Strict Column-Level Privileges
-- ============================================================================

ALTER TABLE public.teacher_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_participants ENABLE ROW LEVEL SECURITY;

-- Block PUBLIC and anon completely on all 3 tables
REVOKE ALL ON public.teacher_integrations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.online_meetings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.meeting_participants FROM PUBLIC, anon, authenticated;

-- Full server access for service_role
GRANT ALL ON public.teacher_integrations TO service_role;
GRANT ALL ON public.online_meetings TO service_role;
GRANT ALL ON public.meeting_participants TO service_role;

-- Authenticated column-level grants: host_url is explicitly OMITTED from SELECT
GRANT SELECT (
  id, teacher_id, teacher_email, teacher_name, provider, external_meeting_id,
  title, description, start_time, end_time, duration_minutes, timezone,
  join_url, status, source, synced_at, created_at, updated_at
) ON public.online_meetings TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.online_meetings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meeting_participants TO authenticated;

-- NOTE: teacher_integrations stays strictly service_role only so encrypted tokens
-- are never readable by any browser client role (not even teachers directly).

-- Service role policies
DROP POLICY IF EXISTS "Service role full access teacher_integrations" ON public.teacher_integrations;
CREATE POLICY "Service role full access teacher_integrations"
  ON public.teacher_integrations FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access online_meetings" ON public.online_meetings;
CREATE POLICY "Service role full access online_meetings"
  ON public.online_meetings FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access meeting_participants" ON public.meeting_participants;
CREATE POLICY "Service role full access meeting_participants"
  ON public.meeting_participants FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Authenticated policies on public.online_meetings (using scalar subquery auth.uid())
DROP POLICY IF EXISTS "Teachers manage own online_meetings" ON public.online_meetings;
CREATE POLICY "Teachers manage own online_meetings"
  ON public.online_meetings FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid())::text)
  WITH CHECK (teacher_id = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "Admins view all online_meetings" ON public.online_meetings;
CREATE POLICY "Admins view all online_meetings"
  ON public.online_meetings FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_accounts ua
      WHERE ua.id = (SELECT auth.uid()) AND ua.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Students view shared online_meetings" ON public.online_meetings;
CREATE POLICY "Students view shared online_meetings"
  ON public.online_meetings FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.meeting_participants mp
      JOIN public.user_accounts ua ON ua.id = (SELECT auth.uid())
      LEFT JOIN public.student_profiles sp ON sp.id = ua.id
      WHERE mp.meeting_id = online_meetings.id
        AND (
          (mp.target_type = 'student' AND (
            mp.student_id = ua.id::text
            OR (mp.student_email IS NOT NULL AND lower(mp.student_email) = lower(ua.email))
            OR (mp.student_code IS NOT NULL AND sp.student_code IS NOT NULL AND lower(mp.student_code) = lower(sp.student_code))
          ))
          OR (mp.target_type = 'batch' AND sp.batch IS NOT NULL AND lower(mp.batch_name) = lower(sp.batch))
        )
    )
  );

-- Authenticated policies on public.meeting_participants
DROP POLICY IF EXISTS "Teachers manage participants of own meetings" ON public.meeting_participants;
CREATE POLICY "Teachers manage participants of own meetings"
  ON public.meeting_participants FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.online_meetings om
      WHERE om.id = meeting_participants.meeting_id
        AND om.teacher_id = (SELECT auth.uid())::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.online_meetings om
      WHERE om.id = meeting_participants.meeting_id
        AND om.teacher_id = (SELECT auth.uid())::text
    )
  );

DROP POLICY IF EXISTS "Admins view all meeting_participants" ON public.meeting_participants;
CREATE POLICY "Admins view all meeting_participants"
  ON public.meeting_participants FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_accounts ua
      WHERE ua.id = (SELECT auth.uid()) AND ua.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Students view own meeting_participants" ON public.meeting_participants;
CREATE POLICY "Students view own meeting_participants"
  ON public.meeting_participants FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_accounts ua
      LEFT JOIN public.student_profiles sp ON sp.id = ua.id
      WHERE ua.id = (SELECT auth.uid())
        AND (
          (meeting_participants.target_type = 'student' AND (
            meeting_participants.student_id = ua.id::text
            OR (meeting_participants.student_email IS NOT NULL AND lower(meeting_participants.student_email) = lower(ua.email))
            OR (meeting_participants.student_code IS NOT NULL AND sp.student_code IS NOT NULL AND lower(meeting_participants.student_code) = lower(sp.student_code))
          ))
          OR (meeting_participants.target_type = 'batch' AND sp.batch IS NOT NULL AND lower(meeting_participants.batch_name) = lower(sp.batch))
        )
    )
  );
