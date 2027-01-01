-- Safe idempotent migration: add html_game_uploader_enabled flag.
-- Defaults to false so existing Games-OFF centers stay OFF until explicitly enabled.
ALTER TABLE public.academy_feature_flags
  ADD COLUMN IF NOT EXISTS html_game_uploader_enabled boolean NOT NULL DEFAULT false;
