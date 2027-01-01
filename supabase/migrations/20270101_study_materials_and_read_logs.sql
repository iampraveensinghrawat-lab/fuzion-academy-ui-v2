-- Study Materials: shared PDF library flag, batch targeting, watermark protection, and read logs

ALTER TABLE public.academy_feature_flags
  ADD COLUMN IF NOT EXISTS shared_pdf_library_enabled boolean NOT NULL DEFAULT true;

ALTER TABLE public.study_materials
  ADD COLUMN IF NOT EXISTS target_batch text NOT NULL DEFAULT 'All Batches';

ALTER TABLE public.study_materials
  ADD COLUMN IF NOT EXISTS watermark_enabled boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.material_read_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  material_id text NOT NULL,
  student_id text NOT NULL,
  student_code text,
  student_name text,
  student_email text,
  open_count integer NOT NULL DEFAULT 1,
  last_opened_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (academy_id, material_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_material_read_logs_academy_material
  ON public.material_read_logs (academy_id, material_id);

ALTER TABLE public.material_read_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "material_read_logs_service_role_all" ON public.material_read_logs;
CREATE POLICY "material_read_logs_service_role_all"
  ON public.material_read_logs
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
