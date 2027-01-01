ALTER TABLE public.academy_feature_flags
  ADD COLUMN IF NOT EXISTS pdf_uploader_enabled boolean NOT NULL DEFAULT true;
