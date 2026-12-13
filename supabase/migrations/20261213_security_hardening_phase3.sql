-- ============================================================================
-- Fuzion Academy: Phase 3 Security Hardening Migration (2026-12-13)
-- 1. Persists `session_version` on `public.user_accounts` for cross-instance
--    session revocation when passwords change or accounts are disabled/deleted.
-- 2. Adds `public.revoked_sessions` (jti blocklist) so logout works across
--    every serverless isolate and Edge middleware instance.
-- 3. Adds `public.rate_limit_buckets` + atomic `public.check_rate_limit()` RPC
--    for shared multi-instance rate limiting & AI speaking quotas.
-- ============================================================================

-- 1. Persistent session_version on user_accounts
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'user_accounts'
  ) THEN
    ALTER TABLE public.user_accounts
      ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1;
  END IF;
END $$;

-- 2. Revoked JWT/session JTI blocklist
CREATE TABLE IF NOT EXISTS public.revoked_sessions (
  jti TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_revoked_sessions_expires_at
  ON public.revoked_sessions (expires_at);

ALTER TABLE public.revoked_sessions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'revoked_sessions'
      AND policyname = 'Service role full access revoked_sessions'
  ) THEN
    CREATE POLICY "Service role full access revoked_sessions"
      ON public.revoked_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

REVOKE ALL ON public.revoked_sessions FROM PUBLIC, anon, authenticated;

-- 3. Shared serverless rate-limit buckets + atomic RPC
CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 1,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_expires_at
  ON public.rate_limit_buckets (expires_at);

ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'rate_limit_buckets'
      AND policyname = 'Service role full access rate_limit_buckets'
  ) THEN
    CREATE POLICY "Service role full access rate_limit_buckets"
      ON public.rate_limit_buckets FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

REVOKE ALL ON public.rate_limit_buckets FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket_key TEXT,
  p_max_hits INTEGER,
  p_window_seconds INTEGER
)
RETURNS TABLE(allowed BOOLEAN, current_hits INTEGER, retry_after_seconds INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_hits INTEGER;
  v_expires TIMESTAMPTZ;
BEGIN
  IF p_bucket_key IS NULL OR length(trim(p_bucket_key)) = 0 THEN
    RETURN QUERY SELECT true, 0, 0;
    RETURN;
  END IF;

  INSERT INTO public.rate_limit_buckets (bucket_key, hits, window_start, expires_at)
  VALUES (
    p_bucket_key,
    1,
    v_now,
    v_now + make_interval(secs => GREATEST(1, p_window_seconds))
  )
  ON CONFLICT (bucket_key) DO UPDATE
  SET
    hits = CASE
      WHEN rate_limit_buckets.expires_at <= v_now THEN 1
      ELSE rate_limit_buckets.hits + 1
    END,
    window_start = CASE
      WHEN rate_limit_buckets.expires_at <= v_now THEN v_now
      ELSE rate_limit_buckets.window_start
    END,
    expires_at = CASE
      WHEN rate_limit_buckets.expires_at <= v_now
        THEN v_now + make_interval(secs => GREATEST(1, p_window_seconds))
      ELSE rate_limit_buckets.expires_at
    END
  RETURNING hits, expires_at INTO v_hits, v_expires;

  IF v_hits > p_max_hits THEN
    RETURN QUERY SELECT
      false,
      v_hits,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_expires - v_now)))::INTEGER);
  ELSE
    RETURN QUERY SELECT true, v_hits, 0;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;
